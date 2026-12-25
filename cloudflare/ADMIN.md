# Admin pages: admin.giddys.ca behind Cloudflare Access

Every admin, config and test page lives in the `admin/` folder and opens only at **admin.giddys.ca**, after a Cloudflare Access sign-in that only the owner's email passes.

| Address | File |
| --- | --- |
| admin.giddys.ca/ | `admin/index.html` (list of tools) |
| admin.giddys.ca/control | `admin/control.html` + `admin/control.js` (control panel: NFT cards per platform, test award odds, testers and their award wallets, change log; server side `functions/admin/api/control`, which needs `ENGINE_URL`; it passes the Access sign-in on and the points engine checks it again with `PANEL_ACCESS_TEAM` and `PANEL_ACCESS_AUD`, so no secret is shared) |
| admin.giddys.ca/status | `admin/status.html` + `admin/status.js` (System status: a live check of every site, Cloudflare, Railway, Codemagic and outside services; read-only. Server side `functions/admin/api/status.js`; the list of checks is `cloudflare/functions-lib/status-checks.js`. Optional keys in Pages settings: `CF_STATUS_TOKEN` + `CF_ACCOUNT_ID`, `RAILWAY_STATUS_TOKEN`, `CODEMAGIC_TOKEN`; the page says what each allows) |
| admin.giddys.ca/trivia | `admin/trivia.html` + `admin/trivia.js` + `admin/trivia-import.js` (Telegram trivia: quizzes, questions, game settings, points, Telegram sign-up switch, Grok drafts; server side `functions/admin/api/trivia`, which passes four requests to the points engine's `/v1/panel/trivia` routes, see points-engine `src/triviaSetup.js`) |
| admin.giddys.ca/players | `admin/players.html` + `admin/players.js` (the live player table, read only: full IDs with Copy, apps, joined, last seen, points, notes; server side `functions/admin/api/players`, one GET to the engine's src/playersPanel.js). `admin/player-picker.js` is the shared predictive player box (Gifts, Control) on the same route |
| admin.giddys.ca/gifts | `admin/gifts.html` + `admin/gifts.js` (card gifts: find a player, pick a card, write a message, check the preview of the gift window, set it; cancel one still waiting; change log. Server side `functions/admin/api/gifts`, four routes to the points engine's src/cardGifts.js. NFT cards give a numbered test copy on the test network only, under the award rules) |
| admin.giddys.ca/blog | `admin/blog.html` + `admin/blog-editor.js` (blog editor; server side `functions/admin/api/blog`, see BLOG.md) |
| admin.giddys.ca/cashlinks | `admin/cashlinks.html` (cash links updater, was `cashlinks-updater.html`) |
| admin.giddys.ca/test/swap | `admin/test/swap.html` (was `swap-test.html`, built by Vite) |
| admin.giddys.ca/test/redeem | `admin/test/redeem.html` (was `redeem-backup.html`) |

Shared code for the admin pages: `admin/admin-common.js` (page side) and `cloudflare/functions-lib/admin-api.js` (server side: sign-in check, the engine call). Tests: `node cloudflare/admin-status-trivia.test.mjs`.

To add a new admin or config page, put it in `admin/`, add it to the copy list in `vite.config.js`, and link it from `admin/index.html`.

## Two locks

1. **Cloudflare Access** (Zero Trust, free plan): a self-hosted application for `admin.giddys.ca` (all paths). Policy: Allow, Include, Emails, the owner's email only. Login method: One-time PIN.
2. **`functions/_middleware.js`** checks the Access sign-in token on every request to admin.giddys.ca (signature, audience, issuer, expiry), and answers 404 for `/admin/...` on every other domain, pages.dev included. With the environment variables below missing, admin.giddys.ca answers "not set up yet" (fails closed). The old `/cashlinks-updater` address redirects to admin.giddys.ca/cashlinks.

Pages environment variables (Production), on the `giddys-ofidcrypt` project:

| Name | Value |
| --- | --- |
| `ACCESS_TEAM_DOMAIN` | the Zero Trust team domain, e.g. `giddys.cloudflareaccess.com` |
| `ACCESS_AUD` | the Access application's Audience (AUD) tag |
| `ADMIN_EMAILS` | optional: the owner's email, a second check on top of the Access policy |

## Order of setup

1. Turn on Zero Trust (free plan) and pick the team name. This is done by the account owner.
2. Create the Access application and its policy for `admin.giddys.ca`.
3. Set the Pages environment variables above.
4. Add `admin.giddys.ca` as a custom domain on the Pages project.
5. Merge `admin-lock` into `cloudflare-domains` (deploys to production).
6. Check: admin.giddys.ca asks for the email code; giddys.ca/admin/cashlinks and the pages.dev copy answer 404.

## Not covered

- www.ofidcrypt.com and site-beta are served by GitHub Pages from `main` and `site-beta`, which still have the old root copies (`cashlinks-updater.html`, `swap-test.html`, `redeem-backup.html`, `test-sdk.html`). They stay open until removed from those branches.
- The in-page password of the old cash links tool is in the repo's history (public repo), so treat it as known.
