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

## Limits

- www.ofidcrypt.com (GitHub Pages, `main` and `site-beta`) has no server, so the page there keeps using the
  links in the file, as before.
- `cashlinks-data.json` is still in this public repository, so the links can be read on GitHub. Moving them
  out of the repository (for example into Cloudflare KV, edited from admin.giddys.ca) closes that.
- Each link pays out on kinnected-links.com. How often one link can be used is decided there.

Tests: `node cloudflare/cashlinks-claim.test.mjs` and `node cloudflare/cashlinks-page.test.mjs`.
