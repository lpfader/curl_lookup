// HeadsUp — a tiny server that does what `curl -I` does, then hands the
// result to the browser page. No dependencies: needs Node 18+ (built-in fetch).
//
// Why a server at all? Browsers block pages from reading another site's
// headers (CORS), so the request has to be made from here instead.

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT) || 3000;
const MAX_REDIRECTS = 10;
const TIMEOUT_MS = 10000;

function normalizeUrl(input) {
  let s = String(input || "").trim();
  if (!s) throw new Error("Enter a URL.");
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s; // like curl, assume a scheme
  const u = new URL(s);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Only http:// and https:// URLs are supported.");
  }
  return u.toString();
}

async function headOnce(url) {
  const started = Date.now();
  const opts = {
    redirect: "manual",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { "user-agent": "HeadsUp/1.0 (+curl -I explainer)" },
  };
  let res = await fetch(url, { ...opts, method: "HEAD" });
  let method = "HEAD";
  // Some servers refuse HEAD; fall back to GET and drop the body.
  if (res.status === 405 || res.status === 501) {
    res = await fetch(url, { ...opts, method: "GET" });
    method = "GET";
    res.body?.cancel().catch(() => {});
  }
  const headers = [];
  res.headers.forEach((value, name) => {
    if (name === "set-cookie") return; // handled below so each cookie stays separate
    headers.push([name, value]);
  });
  for (const c of res.headers.getSetCookie?.() || []) headers.push(["set-cookie", c]);
  return {
    url,
    method,
    status: res.status,
    statusText: res.statusText,
    timeMs: Date.now() - started,
    headers,
  };
}

async function inspect(rawUrl) {
  let url = normalizeUrl(rawUrl);
  const hops = [];
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const hop = await headOnce(url);
    hops.push(hop);
    const loc = hop.headers.find(([n]) => n === "location");
    if (hop.status >= 300 && hop.status < 400 && loc) {
      url = new URL(loc[1], url).toString();
      continue;
    }
    return { hops };
  }
  return { hops, error: `Stopped after ${MAX_REDIRECTS} redirects.` };
}

function sendJson(res, code, data) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host}`);

  if (reqUrl.pathname === "/api/inspect") {
    try {
      sendJson(res, 200, await inspect(reqUrl.searchParams.get("url")));
    } catch (err) {
      const msg =
        err.name === "TimeoutError"
          ? `The site didn't answer within ${TIMEOUT_MS / 1000} seconds.`
          : err.cause?.code === "ENOTFOUND"
          ? "That domain doesn't exist (DNS lookup failed)."
          : err.cause?.code === "ECONNREFUSED"
          ? "The server refused the connection."
          : err.cause?.message || err.message;
      sendJson(res, 400, { error: msg });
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

// Bound to localhost only: this server fetches any URL it's given,
// so it shouldn't be reachable from other machines.
server.listen(PORT, "127.0.0.1", () => {
  console.log(`HeadsUp running at http://localhost:${PORT}`);
});
