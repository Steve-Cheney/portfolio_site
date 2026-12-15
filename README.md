# stevecheney.dev

Personal portfolio and CV site for Steve Cheney, served at [stevecheney.dev](https://stevecheney.dev).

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

## Deploying to Cloudflare Pages

1. Push this repo to GitHub.
2. In the Cloudflare dashboard, go to **Workers & Pages → Create → Pages → Connect to Git** and select the repo.
3. Build settings:
   - **Framework preset:** None
   - **Build command:** *(leave empty)*
   - **Build output directory:** `public`
4. Deploy. Every push to the production branch redeploys automatically.
5. Under the project's **Custom domains** tab, add `stevecheney.dev` (and optionally `www.stevecheney.dev`). If the domain's DNS is on Cloudflare, the records are created for you.

Alternatively, deploy from the command line with Wrangler:

```bash
npx wrangler pages deploy public --project-name stevecheney-dev
```

## Cache busting

When you change `styles.css` or any `.js` file, bump the `?v=` number on their `<link>`/`<script>` tags in `index.html` (and `404.html`) so browsers fetch the new version.

## Updating the résumé

Replace `public/Steve-Cheney-Resume.pdf` with the new PDF (keep the filename) and update the matching sections in `public/index.html`.
