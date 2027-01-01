# Cash link claims: reCAPTCHA checked on the server

On the Cloudflare site (giddys.ca and the other domains on the Pages project):

1. `functions/_middleware.js` serves `/cashlinks-data.json` without the `cashLink` fields, on every domain.
2. The cash links page (`assets/js/webapp/cashlinks.js`) sends the card id and the reCAPTCHA answer to
   `POST /api/cashlinks/claim`.
3. `functions/api/cashlinks/claim.js` asks Google's siteverify whether the answer is real, was solved on
   an allowed site and is under 5 minutes old, and only then sends back that card's link.

Each answer works once, so the box resets after every claim.

## Pages environment variables (project giddys-ofidcrypt, Settings > Variables and Secrets, Production)

| Name | What | Needed |
| --- | --- | --- |
| `RECAPTCHA_SECRET` | The reCAPTCHA key's secret key, added as a Secret | Yes. Without it claims on giddys.ca are refused |
| `RECAPTCHA_HOSTNAMES` | Comma-separated sites a solved box may come from | No. Default: `giddys.ca,www.giddys.ca` |

## Where the links live (Dec 26 security review)

The links now live in the points engine (`src/cashLinks.js` in OFiDCrypt/points-engine), not in this public repository.

- **Admin:** `admin.giddys.ca/cashlinks` loads each card from `cashlinks-data.json` and its link from the engine
  (`functions/admin/api/cashlinks`, behind Cloudflare Access, checked again by the engine). Save cards saves the links to the
  engine first, then the cards to GitHub (`redesign` and `cloudflare-domains`, never `main`). Once the engine answers claims,
  the file it saves has no `cashLink` fields. The server function saves the file with the site's own GitHub token (Pages
  secret `BLOG_GITHUB_TOKEN`, shared with the blog editor through `cloudflare/functions-lib/github.js`), so the page has no
  token box and keeps no token.
- **Claims:** `functions/api/cashlinks/claim.js` asks the engine (`GET /v1/cashlinks/status`) whether it holds the card.
  If it does, the engine checks the reCAPTCHA answer with Google and sends the link (`POST /v1/cashlinks/claim`). If not,
  the claim works as before: checked here, link from the file. Each answer is checked once, by one of the two.
- **Switching on:** add `RECAPTCHA_SECRET` (the same secret as on Pages) to the points-engine service on Railway, deploy
  both, then press Load live and Save cards once on the admin page. That one save moves the links and empties them from the file.
- **The old links stay readable in this repository's history.** Replace them with new Kinnected links in the admin page so
  the old ones stop paying out.

## Limits

- www.ofidcrypt.com (GitHub Pages, `main` and `site-beta`) has no server, so the page there keeps using the
  links in the file, as before.
- Each link pays out on kinnected-links.com. How often one link can be used is decided there.

Tests: `node cloudflare/cashlinks-claim.test.mjs`, `node cloudflare/cashlinks-page.test.mjs` and `node cloudflare/cashlinks-admin.test.mjs`.
