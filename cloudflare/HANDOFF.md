# Hand-off: cloudflare-domains branch

For any agent working on this repo. This branch gets the site ready for Cloudflare Pages, so several domains serve one build and each opens its own part of the site. Nothing is merged: main, site-beta and redesign are unchanged.

Started from redesign at `bdde010` (Dec 19, merge of PR #779).

| Commit | What it does |
| --- | --- |
| `877becf` | Host routing in `functions/_middleware.js`; the build copies `apps/` (without `mobile/` and `tests/`); `npm run build:cloudflare` |
| `05a31d5` | Share and search tags per domain, robots.txt and sitemap per domain, image and video clean-up |
| `5dabe49` | Giddy's own identity: `giddys/index.html`, Giddy's head and schema.org data on the shop and Blinko |

## Host map (`SITES` at the top of `functions/_middleware.js`)

| Domain | Serves | Canonical |
| --- | --- | --- |
| www.ofidcrypt.com | The normal site | Each page's own |
| ofidcrypt.com | 301 to www.ofidcrypt.com | |
| giddys.ca | `giddys/index.html` | https://giddys.ca/ |
| www.giddys.ca | 301 to giddys.ca | |
| blinko.giddys.ca | `apps/giddys-blinko/` as the site root | https://blinko.giddys.ca/ |
| shop.giddys.ca | `shop.html` at `/`, the rest of the site behind it | https://shop.giddys.ca/ |
| commerce.ofidcrypt.com | The OFiDCrypt home for now (no Commerce page yet) | https://www.ofidcrypt.com/ |

A `page` domain serves one page at `/` and passes every other path to the normal site, so shared files load. A `folder` domain looks in its folder first and falls back to the normal site. Listed domains get their own robots.txt and sitemap.xml. GitHub Pages never runs the middleware (`functions/` is not copied into `dist`). Adding a domain: one line in `SITES`, plus the domain under Custom domains on the Pages project.

## Head tags and structured data

- Giddy's is its own brand: giddys.ca, shop.giddys.ca and blinko.giddys.ca carry Giddy's titles, descriptions, `og:site_name` Giddy's and `twitter:site` @Giddys_CA. OFiDCrypt appears only as the parent organization in schema.org data.
- giddys.ca: Organization and WebSite in `giddys/index.html`.
- shop.giddys.ca: Store, Organization and an ItemList of the four Products with CAD prices, in the head of `shop.html`. `cloudflare/host-routing.test.mjs` fails if those prices drift from `stores/giddys/store.json`.
- blinko.giddys.ca: title, description, site name and a VideoGame block are written into the game's head by the middleware (`head` on its `SITES` line); the game's files are untouched.
- www.ofidcrypt.com: the home page has a real title, canonical and share tags.
- Search Console: verify each domain with a DNS TXT record in Cloudflare. For the HTML-tag method, put the code in `verify` on that domain's `SITES` line.

## Images, videos and removed files

168 unused images and videos removed, 41 large images converted to WebP (references updated in 17 pages and 2 stylesheets; share-image meta tags and icons left as they were), 3 videos re-encoded under Cloudflare's 25 MiB file limit. 476 MB smaller. Full list: `cloudflare/CLEANUP.md`. `apps/` and `game/` were not touched. Every file is still on main and site-beta.

## Working alongside the Privy checkout

This branch does not touch `wallet.html`, `assets/js/`, `liquidity/store/` or `stores/giddys/store.json`. Where checkout work is likely to meet it:

- `shop.html`: only the head changed (title, description, canonical, share tags, one JSON-LD script). Keep both sides' head lines; the body is unchanged.
- `package.json` / `package-lock.json`: this branch adds one script, `build:cloudflare`. New Privy dependencies fit beside it; regenerate the lock file with `npm install` after merging.
- `vite.config.js`: this branch adds two copy targets (`apps/**` with exclusions, and `giddys`). A Privy build input or alias goes elsewhere in the file.
- Prices in `stores/giddys/store.json`: if they change, update the JSON-LD prices in `shop.html` (the test catches a mismatch).
- Once checkout is on, the giddy-key-swaps server needs to accept requests from `https://shop.giddys.ca`.

Merging this branch into redesign first, then rebasing the checkout work on top, keeps conflicts to the files above.

## Checks

- `node cloudflare/host-routing.test.mjs` (37 checks).
- `npm run build:cloudflare`, then `npx wrangler pages dev dist` with each domain as the Host header: each served the right page with its own title, canonical and structured data.

## Cloudflare state

As last reported (not checked from this branch): the giddys.ca zone is added and pending, with DNS records copied in, including the Forward Email MX records. Nameservers not switched yet. No Pages project yet.

## Next steps

1. Switch giddys.ca's nameservers to Cloudflare's; add the ofidcrypt.com zone the same way.
2. Create the Pages project from this branch: build command `npm run build:cloudflare`, output `dist`, `NODE_VERSION` 22.
3. Add blinko.giddys.ca and shop.giddys.ca first and test them, then giddys.ca, www.giddys.ca and commerce.ofidcrypt.com.
4. Switch www.ofidcrypt.com and ofidcrypt.com last.
5. Verify each domain in Search Console with a DNS TXT record and submit its sitemap.
6. Build a Commerce page and point commerce.ofidcrypt.com at it.
