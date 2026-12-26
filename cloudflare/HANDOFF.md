# Merge plan: cloudflare-domains, redesign and the work in other chats

For every chat and agent working on OFiDCrypt/ofidcrypt.github.io (the Blinko dev chat, the Privy checkout chat, the Trip Sheet and site agents). Read this before you push. Last updated Dec 21, 2026 (merge order: step 2 done, step 4 replaced).

## Two copies of the site exist now

| Copy | Builds from | Address | Status |
| --- | --- | --- | --- |
| GitHub Pages | `main` (live) and `site-beta` | www.ofidcrypt.com, giddysblinko.com/.ca | Unchanged. Still the live site. |
| Cloudflare Pages project `giddys-ofidcrypt` | `cloudflare-domains` | giddys-ofidcrypt.pages.dev | Test copy. Reported as set up from the main chat; not checked from this branch. |

`redesign` is where the new Liquidity site is built. It is **not** on Cloudflare yet. **Work pushed to `redesign` does not reach Cloudflare until `cloudflare-domains` is merged into it and the Pages production branch is switched** (step 3 below).

Step 2 is done: `cloudflare-domains` was merged into `redesign` on Dec 21, 2026 (94bd935, on Madden's "Merge only"). The merged tree matched `cloudflare-domains` 2d6402d file for file. The Pages production branch is still `cloudflare-domains`, so until the switch, keep copying each published change to `cloudflare-domains` as before.

## What cloudflare-domains changes

| Commit | Change |
| --- | --- |
| `877becf` | `functions/_middleware.js`: host routing (one site, many domains). Build copies `apps/` (without `mobile/` and `tests/`). New script `npm run build:cloudflare`. |
| `05a31d5` | Per-domain canonical, share tags, robots.txt and sitemap. 168 unused images and videos removed, 41 images converted to WebP, 3 videos re-encoded under Cloudflare's 25 MiB limit. List: `cloudflare/CLEANUP.md`. |
| `5dabe49` | Giddy's own identity: new `giddys/index.html`, Giddy's head tags and schema.org data on `shop.html` and (through the middleware) on Blinko. |
| `7e03574` and later | This file. |

Host map (`SITES` at the top of `functions/_middleware.js`):

| Domain | Serves |
| --- | --- |
| www.ofidcrypt.com | The normal site |
| ofidcrypt.com | 301 to www.ofidcrypt.com |
| giddys.ca | `giddys/index.html` |
| www.giddys.ca | 301 to giddys.ca |
| blinko.giddys.ca | `apps/giddys-blinko/` as the site root |
| shop.giddys.ca | `shop.html` at `/`, rest of the site behind it |
| commerce.ofidcrypt.com | OFiDCrypt home for now (no Commerce page yet) |

## Merge order

1. **Test** the Cloudflare copy at giddys-ofidcrypt.pages.dev, and blinko.giddys.ca / shop.giddys.ca once they're added as custom domains.
2. **Merge `cloudflare-domains` into `redesign`.** Done Dec 21, 2026 (94bd935). Two conflicts (wallet.html, liquidity/wallet/wallet.css), both taken from `cloudflare-domains`. Host routing, cash links and Blinko tests and `npm run build:cloudflare` passed.
3. **Switch the Pages production branch** of `giddys-ofidcrypt` from `cloudflare-domains` to `redesign`. From then on, every push to `redesign` deploys to giddys.ca and the other domains within a minute. Madden decides this separately, after the cash links admin page saves to `redesign` (PR #784) and both teams agree that unreleased work stays on side branches until his "Publish NNN".
4. **No merge into `main`.** `main` is the archive of the old site (the whole OFiDCrypt site as of Sep 18, 2026, with the Unity game) and is never merged into or overwritten (Madden, Dec 21, 2026). When ofidcrypt.com moves to Cloudflare, www.ofidcrypt.com is served from the Pages project like giddys.ca. A push to `main` also redeploys the old site on GitHub Pages over www.ofidcrypt.com, so nothing saves there.

Do the unpushed Privy checkout and Blinko builds **after** step 2: rebase or merge them onto the new `redesign`, then push.

## Rules until the merge is done

- **Where to push:** keep pushing to `redesign` as normal (it still works on GitHub). Push to `cloudflare-domains` only for Cloudflare or domain changes. Never push to `main` or `site-beta` for this work, and never force-push any shared branch.
- **Don't re-add removed media.** The files listed in `cloudflare/CLEANUP.md` were unused. If a new page needs one, take it from `main`, convert it to WebP, and keep it under 25 MiB.
- **Use the WebP paths.** 41 images are now `.webp` (same name, new extension). New references should point to the `.webp`. Any single file over 25 MiB fails the Cloudflare deploy (`trim-large-files.mjs` drops it and warns).
- **Keep the host map and head tags.** Don't remove or rewrite `functions/_middleware.js`, the `<head>` of `shop.html`, `giddys/index.html`, or the home page's canonical and share tags. Giddy's pages say Giddy's (site name, titles, descriptions); OFiDCrypt appears only as the parent organization in the schema.org data.
- **New domain or subdomain:** add one line to `SITES` and the domain on the Pages project. Nothing else.

## Files most likely to overlap

| File | This branch | Likely other work | How to merge |
| --- | --- | --- | --- |
| `shop.html` | Head only: title, description, canonical, share tags, one JSON-LD script | Privy checkout: body, scripts | Keep both. Head lines from here, body and script tags from the checkout. |
| `package.json` / `package-lock.json` | One script: `build:cloudflare` | Privy SDK dependencies | Keep both, then run `npm install` to regenerate the lock file. |
| `vite.config.js` | Two copy targets: `apps/**` (with exclusions) and `giddys` | Privy build input or alias | Keep both; they sit in different parts of the file. |
| `stores/giddys/store.json` | Not changed | Prices, checkout settings | If prices change, update the matching prices in the JSON-LD in `shop.html`. The test fails if they differ. |
| `apps/giddys-blinko/**` | Not changed (served through the middleware) | Blinko builds | No conflict. Blinko's own `og:url`/share image are swapped to blinko.giddys.ca at serve time, so its files can keep GiddysBlinko.com. |
| `wallet.html`, `assets/js/`, `liquidity/store/` | Not changed | Wallet and checkout | No conflict. |
| HTML pages with images (`ofidtales.html`, `bouncyball.html`, `kincommunity.html`, `404.html` and others) | Image paths changed to `.webp` | Any edit near those lines | Keep the `.webp` path. |

## Before checkout goes live on shop.giddys.ca

The giddy-key-swaps server must accept requests from the new addresses: `https://shop.giddys.ca` (and `https://giddys.ca` if the home page ever calls it). Add them to its allowed origins before `checkout.enabled` is switched on in `stores/giddys/store.json`.

## Domains and DNS

Status on Dec 19, 2026:

- **giddys.ca:** active on Cloudflare (nameservers switched at GoDaddy). Custom domains on the Pages project are verified; certificates were still pending. DNS records were copied in, including the Forward Email MX records.
- **ofidcrypt.com:** stays on GitHub Pages for now. The move waits until after the merge and testing.
- **docs.ofidcrypt.com:** being rebuilt on `cloudflare-domains`; stays on Mintlify until Madden says to switch.
- **Token domains** (cadgold.ca, expb.ca, expb.fun, giddydollar.com, giddydollar.ca): planned to point to sections of a combined tokens page on giddys.ca, being built on a `tokens-page` branch. Not switched yet.
- **trip-sheet.com and trip-sheet.ca:** belong to the Trip Sheet project (OFiDCrypt/trip-sheet), not this repo.
- **Search Console:** verify each domain with a DNS TXT record in Cloudflare and submit its sitemap.

### Old and new, domain by domain

"Now" is how each domain works today, "After the move" is what it does once it is on Cloudflare Pages. This session could not run DNS lookups or open the Cloudflare dashboard, so each "Now" says where it comes from; anything marked *unchecked* was not confirmed.

| Domain | Now | After the move | Status |
| --- | --- | --- | --- |
| www.ofidcrypt.com | GitHub Pages from `main` (`CNAME` file in the repo); DNS at GoDaddy *unchecked* | Cloudflare Pages, the normal site | Waiting until after the merge |
| ofidcrypt.com | Points to the GitHub Pages site *unchecked* | 301 to www.ofidcrypt.com | Waiting |
| ofidcrypt.ca | *Unchecked* | Not in the host map yet; one `SITES` line can send it to www.ofidcrypt.com | No plan yet |
| docs.ofidcrypt.com | Mintlify (as stated by Madden) | Rebuilt docs on `cloudflare-domains` | Waiting until Madden says switch |
| commerce.ofidcrypt.com | Nothing set up *unchecked* | OFiDCrypt home as a placeholder | Waiting for a Commerce page |
| giddys.ca | Cloudflare nameservers, Pages custom domain verified, certificate pending (reported by the main chat); email through Forward Email (MX records copied) | `giddys/index.html`, Giddy's home | Going live |
| www.giddys.ca | Same zone as giddys.ca | 301 to giddys.ca | Going live |
| blinko.giddys.ca | Pages custom domain verified, certificate pending (reported) | `apps/giddys-blinko/`, the game | Going live |
| shop.giddys.ca | Pages custom domain verified, certificate pending (reported) | `shop.html`, Giddy's Shop | Going live |
| giddysblinko.com | Opens the new Blinko game (the game's `INTEGRATION.md` says so); how it is pointed is *unchecked*, likely GoDaddy | Not moved; replaced by blinko.giddys.ca | Ending Jan 5, 2027 (auto-renew off) |
| giddysblinko.ca | Same as giddysblinko.com | Not moved; replaced by blinko.giddys.ca | Ending Jan 5, 2027 (auto-renew off) |
| giddysblinko.app | The old Unity game (as stated by Madden) | No change planned | Renews Jan 5, 2027 |
| expb.ca, expb.fun | *Unchecked* | A section of the combined tokens page on giddys.ca (`tokens-page` branch) | Waiting |
| giddydollar.com, giddydollar.ca | *Unchecked* | A section of the tokens page on giddys.ca | Waiting |
| cadgold.ca | *Unchecked* | A section of the tokens page on giddys.ca | Waiting |
| trip-sheet.com, trip-sheet.ca | The Trip Sheet site, from `main` of OFiDCrypt/trip-sheet | Stays with the Trip Sheet project | No change |

Each new row in "After the move" that isn't in the host map yet (ofidcrypt.ca, the token domains) is one line in `SITES` plus the domain on the Pages project.

### Hosting before and after

What was checked from this branch: the `CNAME` file in the repo (every branch says `www.ofidcrypt.com`), the GitHub Pages build workflow (`.github/workflows/static.yml` deploys `main` and `site-beta`), and the Cloudflare Pages check on GitHub (project `giddys-ofidcrypt`, deploying `cloudflare-domains` successfully). The GitHub Pages settings page, DNS records and the Cloudflare dashboard could not be read from here and are marked *unchecked*.

| Domain | Before: GitHub Pages or other host | After: Cloudflare |
| --- | --- | --- |
| www.ofidcrypt.com | Repo `ofidcrypt.github.io`, built from `main` by `static.yml`, custom domain from the `CNAME` file; DNS at GoDaddy pointing to GitHub *unchecked* | Pages project `giddys-ofidcrypt`, custom domain www.ofidcrypt.com, proxied CNAME to the project in the ofidcrypt.com zone; no host route (normal site) |
| ofidcrypt.com | Apex records to GitHub Pages or a GoDaddy forward *unchecked* | Custom domain on the same project; host route `redirect` to www.ofidcrypt.com |
| ofidcrypt.ca | *Unchecked* | Needs an ofidcrypt.ca zone, a custom domain and one `SITES` line (redirect) |
| docs.ofidcrypt.com | Mintlify; CNAME at GoDaddy to Mintlify *unchecked* | Custom domain on the project and a `SITES` line for the rebuilt docs, once Madden says switch |
| commerce.ofidcrypt.com | No hosting | Custom domain on the project; host route `page: '/'` with canonical www.ofidcrypt.com |
| giddys.ca | No site; zone now on Cloudflare (reported) | Custom domain (verified, certificate pending, reported); host route `page: '/giddys/'`; Forward Email MX and TXT records kept in the zone |
| www.giddys.ca | No site | Custom domain; host route `redirect` to giddys.ca |
| blinko.giddys.ca | No site | Custom domain (verified, reported); host route `folder: '/apps/giddys-blinko/'` |
| shop.giddys.ca | No site | Custom domain (verified, reported); host route `page: '/shop'` |
| giddysblinko.com, giddysblinko.ca | Open the new game; GitHub Pages can hold only one custom domain per repo and it is www.ofidcrypt.com, so these are likely GoDaddy forwards *unchecked* | Not moved. Could get a 301 to blinko.giddys.ca until Jan 5, 2027 by adding the zones and one `SITES` line each, if wanted |
| giddysblinko.app | Old Unity game *unchecked* how | No change planned |
| expb.ca, expb.fun, giddydollar.com, giddydollar.ca, cadgold.ca | *Unchecked* | Each needs a zone (or GoDaddy forward), a custom domain and a `SITES` line pointing to its section of the tokens page |
| trip-sheet.com, trip-sheet.ca | Repo `OFiDCrypt/trip-sheet`, `main`; host *unchecked* | Not part of this project |

### Commerce: customer storefronts on the same setup

Madden's plan: Liquidity UI across all the apps and websites, so customers can build their own storefront on Commerce (commerce.ofidcrypt.com), like a new-generation Shopify. Giddy's Shop is already a Liquidity store: a page, a `stores/NAME/store.json` data file and a media folder (`liquidity/store/README.md`). The host routing here can grow into that. These are open questions for Madden, not decisions:

1. **Store addresses:** a subdomain per store (`NAME.commerce.ofidcrypt.com` or `NAME.ofidcrypt.com`), a path (`commerce.ofidcrypt.com/NAME`), or both?
2. **Customers' own domains:** should a store owner be able to bring their own domain? On Cloudflare that is "Custom Hostnames" (Cloudflare for SaaS) on a zone, which issues certificates for customer domains automatically and has its own limits and pricing.
3. **Where store data lives:** today a store is files in this repo. Many customer stores would need a database and a way for owners to edit their store without a code change (for example Cloudflare D1/KV or the giddy-key-swaps server on Railway).
4. **Routing:** the `SITES` list is fine for a handful of domains. For many stores, the middleware would look a hostname up in that store database instead of a fixed list.
5. **Checkout per store:** does each store take payments to its own wallet, with giddy-key-swaps allowing each store's address as an origin?
6. **One project or many:** keep every store on the one `giddys-ofidcrypt` Pages project, or give Commerce its own project so customer stores are kept apart from OFiDCrypt's own sites?

### Domain list (registered at GoDaddy)

From Madden's account on Dec 19, 2026, as relayed from the main chat.

| Domain | Renewal | Use |
| --- | --- | --- |
| giddysblinko.com | Auto-renew off, ends Jan 5, 2027 | Old Blinko address |
| giddysblinko.ca | Auto-renew off, ends Jan 5, 2027 | Old Blinko address |
| giddysblinko.app | Renews Jan 5, 2027 | Old Unity Blinko site |
| expb.ca | Feb 8, 2027 | Tokens page (planned) |
| expb.fun | May 9, 2027 | Tokens page (planned) |
| giddydollar.com | May 11, 2027 | Tokens page (planned) |
| giddydollar.ca | May 11, 2027 | Tokens page (planned) |
| giddys.ca | Jul 28, 2027 | Giddy's home, blinko. and shop. subdomains (on Cloudflare) |
| ofidcrypt.com | Oct 14, 2027 | Main OFiDCrypt site (GitHub Pages for now) |
| ofidcrypt.ca | Oct 14, 2027 | |
| cadgold.ca | Nov 2, 2027 | Tokens page (planned) |
| trip-sheet.com | Dec 5, 2027 | Trip Sheet project |
| trip-sheet.ca | Dec 5, 2027 | Trip Sheet project |

Auto-renew on giddysblinko.com and giddysblinko.ca was turned off on purpose: Giddy's Blinko now lives at blinko.giddys.ca and in the Giddy's Blinko app. Before Jan 5, 2027, update anything that still points at GiddysBlinko.com, such as the game's own share tags, `INTEGRATION.md` (iframe address and `postMessage` origin) and `CONFIG.access.productionHosts` in `apps/giddys-blinko/src/config.js`.

## Other things on the same Cloudflare account

- **TURN relay for Cabin Link audio:** the account also runs a Cloudflare Realtime TURN key named "cabin-link" (created Dec 19, 2026), used by the Cabin Link pairing relay on Railway. It is separate from the Pages project; changing the website does not touch it. Its credentials live in Railway, never in this repo.
- **R2 media bucket (live since Dec 19, 2026):** bucket `giddys-media` at https://media.giddys.ca/, read only to the public, with folders for giddys (blinko, shop, tales, tokens), ofidcrypt (commerce, concierge, merchant-services, docs), kinnected and trip-sheet. Big videos go there, not in `assets/videos/` or `media/`. Layout, caching and how to add files: `cloudflare/MEDIA.md`.

## Known side effects

- Links from outside the site (old social posts, other sites) straight to a removed or renamed image or video won't open on the Cloudflare copy. Every file is still on `main` and `site-beta`.
- `giddys.ca` and `commerce.ofidcrypt.com` are new pages or placeholders; commerce shows the OFiDCrypt home and tells search engines www.ofidcrypt.com is the real copy.

## One home per page (search)

- `cloudflare/page-homes.mjs` is the one table of which domain is each page's real home (Giddy's pages on giddys.ca, shop.giddys.ca and blinko.giddys.ca; docs and blog on their subdomains; every other page on www.ofidcrypt.com). The middleware sends a page opened on the wrong domain there with a 301, writes that address into its canonical tag, and adds `X-Robots-Tag: noindex` to pages.dev copies and to the hidden pages listed there. Shared files (pictures, styles, scripts) are never moved. New Giddy's page: one line in `HOMES`.
- Blinko's game stays playable on every address (Trip Sheet frames the www copy, and saves belong to the address); the sign-in return page, the wallet and the hidden game page are in `KEEP`.

## Checks

- `node cloudflare/host-routing.test.mjs` (37 checks: routing, redirects, robots, sitemaps, tags, shop prices).
- `node cloudflare/page-homes.test.mjs` (every page on every domain lands at its home, tags, noindex headers, sitemaps, robots.txt).
- Every test here loads the middleware through `cloudflare/load-middleware.mjs`, which copies it with the files it imports.
- On a pages.dev preview, add `?_as=giddys.ca` (or any domain in SITES, or www.ofidcrypt.com) to see that domain's rules: redirects, tags, sitemap. Only on pages.dev, never for admin.giddys.ca.
- `npm run build:cloudflare`, then `npx wrangler pages dev dist`, opening each domain as the Host header.
