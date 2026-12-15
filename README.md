# stevecheney.dev

Personal portfolio and CV site, served at [stevecheney.dev](https://stevecheney.dev).

Plain static HTML and CSS with no build step. Everything that gets deployed lives in `public/`.

```
public/
├── index.html                 # main page
├── 404.html                   # served by Cloudflare Pages for unknown paths
├── styles.css
├── bio.js                     # DNA helix animation + sequence coloring
├── terminal.js                # interactive terminal that browses GitHub repos
├── pyrun.js                   # highlights translate.py block and simulates "Run"
├── favicon.svg
├── Steve-Cheney-Resume.pdf    # linked from the site; also at /resume and /cv
├── _headers                   # security and cache headers (Cloudflare Pages)
├── _redirects                 # /resume, /cv, /github shortcuts
├── robots.txt
└── sitemap.xml
```

## Local preview

```bash
python3 -m http.server 8000 --directory public
```

Then open http://localhost:8000. (`_headers` and `_redirects` only take effect on Cloudflare.)

- Automatically deploying to Cloudflare Pages
- Alternatively, deploy from the command line with Wrangler:

```bash
npx wrangler pages deploy public --project-name stevecheney-dev
```
