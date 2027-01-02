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

To add a new admin or config page, put it in `admin/`, add it to the copy list in `vite.config.js` if its name doesn't match the copy patterns, and add it to its area in `admin/admin-nav.js`.

## Navigation and icons (Jan 2, 2027)

`admin/admin-nav.js` (with `admin/admin-nav.css`) holds one table, `AREAS`, of every admin page in six areas: Shop, Players, Games, Content, Testing, System. It draws the header's top nav (computers), the menu button and sheet (phones), the lower nav (Home, Shop, Players, Games, Content; `liquidity/tabs.css` `.tabs-labelled`), the area and related links in each page's crumb line, and the admin home's area sections with the purple and gold brand strips. Each page has an empty `<nav class="nav">` and loads the script right after `</header>`, before `liquidity/core.js`. The blog editor sets `data-admin-tabs="off"` on `<body>` because its dock holds the bottom of the screen. The script sets `data-account="off"` on `<html>`, so core.js draws no site account picture or Sign in row here. It doesn't change sign-in or permissions.

Every admin page, the two test pages too, has the same three icon lines: `assets/icons/admin-favicon.ico`, `admin-icon-192.png` and `admin-apple-touch-icon.png`, made from Madden's admin panel logo (project files `brand-logos/admin-panel-logo-*`). The header logo is `assets/icons/admin-logo.webp`. Tests: `node --test cloudflare/admin-nav.test.mjs` (icons, load order, every page listed once).

## Staff roles (Jan 2, 2027; step 2 live, Team and Activity pages on a side branch)

Roles, staff and one activity log live in the account service (points-engine repo, `account-service/src/staff`, Railway Postgres).
Owners come from `PANEL_OWNER_EMAILS`; while it is empty every sign-in Access lets through is the owner, which is how the site works
today. Each server checks the role itself: the points engine (`src/panelPerms.js`), the swap server (`adminPerms.js`) and, for what
this site does itself, `withRole()` in `cloudflare/functions-lib/admin-api.js` (blog publishing, cash links, status).
`/admin/api/me` says who is signed in and what their role covers. The Team and roles page (`admin/team.html`, function
`functions/admin/api/team`) lists, adds, changes and removes staff; the Activity log page (`admin/activity.html`, function
`functions/admin/api/activity`) reads the log. Both pass the sign-in on to the account service, which checks the role itself; plain
words for roles and permissions are in `admin/staff-words.js`. The second lock below (`ADMIN_EMAILS`) still lets only the owner
in: letting staff through it is a later step. Tests: `node --test cloudflare/admin-roles.test.mjs cloudflare/admin-team.test.mjs`.

| Pages setting | What |
| --- | --- |
| `PANEL_OWNER_EMAILS` | optional, the owners (default `ADMIN_EMAILS`) |
| `ACCOUNTS_URL` | the account service (`https://accounts.ofidcrypt.com`), for staff roles and the activity log |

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
