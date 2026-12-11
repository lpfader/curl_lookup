# HeadsUp

**`curl -I`, explained in plain English.**

Type in a URL and HeadsUp fetches the response headers (like `curl -I`), then turns them into something you can actually read:

- **Verdict** – is the page up? What does the status code mean?
- **Redirect chain** – every hop, including HTTP → HTTPS upgrades
- **At a glance** – file type, size, compression, who hosts it (Cloudflare, Vercel, GitHub…), caching rules, when it last changed
- **Security score** – which important security headers are present or missing, and why they matter
- **Cookies** – what the site sets and how long each one lasts
- **Every header, explained** – each raw header with a one-line description
- **Raw output** – the original `curl -I`-style text

## Run it

Requires [Node.js](https://nodejs.org) 18 or newer. There are no dependencies to install.

```sh
git clone https://github.com/lpfader/curl_lookup.git
cd curl_lookup
node server.js
```

Then open <http://localhost:3000>.

You can also link straight to a result: `http://localhost:3000/?url=github.com`

Use a different port with `PORT=8080 node server.js` (or `$env:PORT=8080; node server.js` in PowerShell).

## Why does it need a server?

Browsers don't let a web page read another site's headers. This security rule is called CORS. So the small Node server (`server.js`) makes the request for the page, the same way `curl` would, and sends back the results as JSON.

## Deploy to Render

The repo includes a [`render.yaml`](render.yaml) Blueprint.

1. Sign in at [render.com](https://render.com) with GitHub.
2. Click **New → Blueprint** and pick this repo.
3. Click **Apply**. Render builds the app, gives you a `*.onrender.com` URL, and redeploys every time you push to `main`.

On the free plan the service goes to sleep when it's idle, so the first visit after a while can take about 30 seconds to load.

## Safety

The server fetches whatever URL it's given, so it protects itself:

- **Private addresses are blocked.** It refuses localhost, home and office networks (`10.x`, `192.168.x`…), cloud metadata addresses (`169.254.169.254`) and similar. The check runs on the address the domain actually resolves to, and runs again on every redirect.
- **The body is never downloaded.** Only the headers are read.
- **Rate limit.** 30 lookups per minute per visitor by default (set with the `RATE_LIMIT` environment variable).
- **Timeouts.** Each request gives up after 10 seconds, and it follows at most 10 redirects.

When run locally, the server only accepts connections from your own computer. On Render it listens publicly. Set `HOST` to override this.

## How it works

| File | What it does |
| --- | --- |
| `server.js` | Sends a `HEAD` request (falling back to `GET` if the site refuses `HEAD`), follows redirects one by one, blocks private addresses, and returns every hop |
| `public/index.html` | The whole UI: plain-English dictionaries for status codes and headers, plus the rendering |
| `render.yaml` | Deployment config for Render |

## Ideas for contributions

- Explain more headers (add them to `EXPLAIN` in `index.html`)
- Detect more hosting providers / CDNs
- Compare two URLs side by side
- Show TLS certificate info (issuer, expiry)

## License

MIT
