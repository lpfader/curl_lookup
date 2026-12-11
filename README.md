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

The server listens on `localhost` only. It will fetch any URL you give it, so don't expose it to the internet without adding protections.

## How it works

| File | What it does |
| --- | --- |
| `server.js` | Sends a `HEAD` request (falling back to `GET` if the site refuses `HEAD`), follows redirects one by one, and returns every hop |
| `public/index.html` | The whole UI: plain-English dictionaries for status codes and headers, plus the rendering |

## Ideas for contributions

- Explain more headers (add them to `EXPLAIN` in `index.html`)
- Detect more hosting providers / CDNs
- Compare two URLs side by side
- Show TLS certificate info (issuer, expiry)

## License

MIT
