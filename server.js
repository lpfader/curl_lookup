// HeadsUp — a tiny server that does what `curl -I` does, then hands the
// result to the browser page. No dependencies: needs Node 18+.
//
// Why a server at all? Browsers block pages from reading another site's
// headers (CORS), so the request has to be made from here instead.

const http = require("node:http");
const https = require("node:https");
const dns = require("node:dns");
const net = require("node:net");
const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");
const { detect } = require("./detect");

const PORT = Number(process.env.PORT) || 3000;
// Locally, only accept connections from this computer. On Render (which sets
// RENDER=true) listen on all interfaces so the platform can route traffic in.
const HOST = process.env.HOST || (process.env.RENDER ? "0.0.0.0" : "127.0.0.1");
const MAX_REDIRECTS = 10;
const TIMEOUT_MS = 10000;
const MAX_BODY = 1024 * 1024; // read at most 1 MB of HTML for CMS detection
const USER_AGENT = "Mozilla/5.0 (compatible; HeadsUp/1.0; +https://github.com/lpfader/curl_lookup)";
const RATE_LIMIT = Number(process.env.RATE_LIMIT) || 30; // lookups per IP per minute

// ---------- block private / internal addresses (SSRF protection) ----------
// This server fetches whatever URL it's given. Without this, anyone could use
// it to reach machines that aren't on the public internet: your home router,
// cloud metadata endpoints (169.254.169.254), other services on the host…

const blocked = new net.BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
]) blocked.addSubnet(ip, bits, "ipv4");
for (const [ip, bits] of [
  // (No ::ffff:0:0/96 rule: Node's BlockList matches every IPv4 address
  // against it. IPv4-mapped IPv6 addresses are unwrapped in isBlockedIp.)
  ["::", 128], ["::1", 128], ["64:ff9b::", 96],
  ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["2001:db8::", 32],
]) blocked.addSubnet(ip, bits, "ipv6");

function isBlockedIp(ip) {
  const family = net.isIP(ip);
  if (!family) return true;
  if (family === 6) {
    // IPv4-mapped IPv6 (::ffff:127.0.0.1 or ::ffff:7f00:1): check the IPv4 inside.
    const m = ip.toLowerCase().match(/^(?:0{0,4}:){0,5}:?ffff:(.+)$/);
    if (m) {
      let v4 = m[1];
      const hex = v4.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
      if (hex) {
        const n = (parseInt(hex[1], 16) << 16 >>> 0) + parseInt(hex[2], 16);
        v4 = [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
      }
      return net.isIPv4(v4) ? blocked.check(v4, "ipv4") : true;
    }
  }
  return blocked.check(ip, family === 6 ? "ipv6" : "ipv4");
}

function blockedError() {
  const err = new Error("That address points to a private or internal network, which HeadsUp won't look up.");
  err.code = "EBLOCKED";
  return err;
}

// Used as the socket's DNS lookup, so the address that is checked is the
// exact address that gets connected to (no DNS-rebinding gap).
function safeLookup(hostname, options, callback) {
  dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err);
    if (!addresses.length || addresses.some((a) => isBlockedIp(a.address))) {
      return callback(blockedError());
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
}

// ---------- the actual lookup ----------

function normalizeUrl(input) {
  let s = String(input || "").trim();
  if (!s) throw new Error("Enter a URL.");
  if (s.length > 2048) throw new Error("That URL is too long.");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s; // like curl, assume a scheme
  let u;
  try { u = new URL(s); } catch { throw new Error("That doesn't look like a valid URL."); }
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  if (u.username || u.password) throw new Error("URLs with a username or password aren't supported.");
  // Literal IPs skip DNS, so check them here.
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) && isBlockedIp(host)) throw blockedError();
  return u.toString();
}

// Read up to MAX_BODY bytes of a response, decompressing if needed.
// A cut-off or broken body is fine: we only need enough to spot clues.
function readBody(res) {
  return new Promise((resolve) => {
    const enc = String(res.headers["content-encoding"] || "").toLowerCase().trim();
    // Flush options let a cut-off compressed body still yield what arrived.
    const sync = { finishFlush: zlib.constants.Z_SYNC_FLUSH };
    let stream = res;
    if (enc === "gzip" || enc === "x-gzip") stream = res.pipe(zlib.createGunzip(sync));
    else if (enc === "deflate") stream = res.pipe(zlib.createInflate(sync));
    else if (enc === "br") stream = res.pipe(zlib.createBrotliDecompress({ finishFlush: zlib.constants.BROTLI_OPERATION_FLUSH }));
    const chunks = [];
    let size = 0;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      res.destroy();
      resolve(Buffer.concat(chunks).subarray(0, MAX_BODY).toString("utf8"));
    };
    stream.on("data", (c) => { chunks.push(c); size += c.length; if (size >= MAX_BODY) finish(); });
    stream.on("end", finish);
    stream.on("close", finish);
    stream.on("error", finish);
    // If the connection drops mid-way, let the decompressor flush what it has.
    // (Don't finish on res "close": with compression, the decompressor may
    // still be working on the last bytes when the raw response closes.)
    const dropped = () => (stream === res ? finish() : stream.end());
    res.on("aborted", dropped);
    res.on("error", dropped);
  });
}

function request(url, method, { withBody = false } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const mod = u.protocol === "https:" ? https : http;
    const started = Date.now();
    const req = mod.request(u, {
      method,
      lookup: safeLookup,
      timeout: TIMEOUT_MS,
      headers: {
        "user-agent": USER_AGENT,
        accept: withBody ? "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" : "*/*",
        "accept-encoding": "gzip, deflate, br",
      },
    }, async (res) => {
      const headers = [];
      for (let i = 0; i < res.rawHeaders.length; i += 2) {
        headers.push([res.rawHeaders[i].toLowerCase(), res.rawHeaders[i + 1]]);
      }
      const hop = {
        url, method,
        status: res.statusCode,
        statusText: res.statusMessage || "",
        timeMs: Date.now() - started,
        headers,
      };
      const isHtml = /html/i.test(res.headers["content-type"] || "");
      if (withBody && isHtml) hop.body = await readBody(res);
      else res.destroy(); // headers are all we need
      resolve(hop);
    });
    req.on("timeout", () => {
      const err = new Error("timeout");
      err.code = "ETIMEDOUT";
      req.destroy(err);
    });
    req.on("error", reject);
    req.end();
  });
}

async function headOnce(url) {
  const hop = await request(url, "HEAD");
  // Some servers refuse HEAD; fall back to GET (body is discarded).
  if (hop.status === 405 || hop.status === 501) return request(url, "GET");
  return hop;
}

async function inspect(rawUrl) {
  let url = normalizeUrl(rawUrl);
  const hops = [];
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const hop = await headOnce(url);
    hops.push(hop);
    const loc = hop.headers.find(([n]) => n === "location");
    if (hop.status >= 300 && hop.status < 400 && loc) {
      try {
        url = normalizeUrl(new URL(loc[1], url).toString()); // redirects get checked too
      } catch (err) {
        return { hops, error: "Stopped following redirects: " + err.message };
      }
      continue;
    }
    return { hops, site: await siteInfo(hop) };
  }
  return { hops, error: `Stopped after ${MAX_REDIRECTS} redirects.` };
}

// Fetch the final page's HTML (GET) and work out what it's built with.
// If that fails, fall back to guessing from the headers alone.
async function siteInfo(lastHop) {
  let headers = lastHop.headers;
  let html = "";
  let note = null;
  try {
    const page = await request(lastHop.url, "GET", { withBody: true });
    if (page.body !== undefined) {
      html = page.body;
      headers = [...lastHop.headers, ...page.headers.filter(([n]) => n === "set-cookie")];
    } else {
      note = "The address isn't an HTML page, so only the headers were checked.";
    }
    if (page.status >= 400) note = `The page returned ${page.status} when HeadsUp asked for it, so results may be incomplete.`;
  } catch {
    note = "Couldn't download the page, so only the headers were checked.";
  }
  return { ...detect(headers, html), note };
}

function friendlyError(err) {
  switch (err.code) {
    case "ETIMEDOUT": return `The site didn't answer within ${TIMEOUT_MS / 1000} seconds.`;
    case "ENOTFOUND": case "EAI_AGAIN": return "That domain doesn't exist (DNS lookup failed).";
    case "ECONNREFUSED": return "The server refused the connection.";
    case "ECONNRESET": return "The server closed the connection unexpectedly.";
    case "CERT_HAS_EXPIRED": return "The site's HTTPS certificate has expired.";
    case "DEPTH_ZERO_SELF_SIGNED_CERT": case "SELF_SIGNED_CERT_IN_CHAIN": return "The site uses a self-signed HTTPS certificate.";
    case "ERR_TLS_CERT_ALTNAME_INVALID": return "The site's HTTPS certificate is for a different domain.";
    default: return err.message;
  }
}

// ---------- simple per-IP rate limit ----------

const hits = new Map();
function clientIp(req) {
  // Behind Render's proxy, the visitor's IP is the first X-Forwarded-For entry.
  const fwd = process.env.RENDER && req.headers["x-forwarded-for"];
  return (fwd ? fwd.split(",")[0] : req.socket.remoteAddress || "").trim();
}
function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > RATE_LIMIT;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, times] of hits) if (times.every((t) => now - t >= 60000)) hits.delete(ip);
}, 60000).unref();

// ---------- http server ----------

function sendJson(res, code, data) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(data));
}

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
  "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  const reqUrl = new URL(req.url, "http://localhost");

  if (reqUrl.pathname === "/healthz") {
    res.writeHead(200, { "content-type": "text/plain" });
    res.end("ok");
    return;
  }

  if (reqUrl.pathname === "/api/inspect") {
    if (rateLimited(clientIp(req))) {
      sendJson(res, 429, { error: "Too many lookups — please wait a minute and try again." });
      return;
    }
    try {
      sendJson(res, 200, await inspect(reqUrl.searchParams.get("url")));
    } catch (err) {
      sendJson(res, 400, { error: friendlyError(err) });
    }
    return;
  }

  if (reqUrl.pathname === "/" || reqUrl.pathname === "/index.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    fs.createReadStream(path.join(__dirname, "public", "index.html")).pipe(res);
    return;
  }

  res.writeHead(404, { "content-type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, HOST, () => {
  console.log(`HeadsUp running at http://${HOST === "0.0.0.0" ? "localhost" : HOST}:${PORT}`);
});
