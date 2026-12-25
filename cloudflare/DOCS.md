# OFiDCrypt docs (docs.ofidcrypt.com) on the rebuild

The docs that Mintlify serves at docs.ofidcrypt.com are rebuilt here in `learn/`, in the Liquidity look. **docs.ofidcrypt.com still points at Mintlify.** Nothing changes for visitors until Madden says to switch. Last updated Dec 19, 2026.

## Where things are

| Path | What it is |
| --- | --- |
| `learn/content/**.md` | The pages, one Markdown file each. Edit these. |
| `learn/src/nav.json` | The menu: groups, page order and menu labels. Every page must be listed here. |
| `learn/src/build.mjs` | Turns the Markdown into pages. No packages needed. |
| `learn/src/check.mjs` | Builds, then checks every link inside the docs and that all 20 Mintlify addresses still exist. |
| `learn/*.html`, `learn/*.md`, `llms.txt`, `llms-full.txt`, `sitemap.xml`, `search-index.json` | Built files. Don't edit by hand: run the build. |
| `liquidity/docs.css`, `liquidity/docs.js` | The docs layout and search, as Liquidity parts. They load after `brands/ofidcrypt/brand.css`, `liquidity/core.css` and `liquidity/core.js`, and take every colour from the brand pack. |

## Editing a page

1. Change the Markdown in `learn/content/`. Front matter needs `title` and `description`.
2. Run `node learn/src/check.mjs` (it builds too).
3. Commit the content and the built files together.

`npm run build:cloudflare` also runs the docs build first, so the Cloudflare deploy is always fresh.

Extra blocks, each closed with a line of `:::` and allowed inside one another:

- `::: note`, `::: tip`, `::: info`, `::: warning`: a tinted panel.
- `::: cards`: each `### ` heading starts a card. A heading that is a link makes the whole card a link. End a heading with `{live: Live on Google Play}` or `{soon: Coming soon}` for a badge.
- `::: steps`: each `### ` heading is a numbered step.
- `::: faq`: each `### ` heading is a question that opens and closes.

Links inside the docs are written from the docs root (`/tokens/overview`). The build makes them relative, so the same files work at docs.ofidcrypt.com and at `<pages.dev>/learn/` for testing.

## Addresses

The host map has `'docs.ofidcrypt.com': { folder: '/learn/', sitemap: 'own' }`, so docs.ofidcrypt.com/tokens/overview is served from `learn/tokens/overview.html`, exactly the address Mintlify used. Every page also has a `.md` copy at the same address plus `.md`, and `/llms.txt` lists them, as Mintlify did. Shared files (`/brands/`, `/liquidity/`, `/favicon.png`) fall back to the main site.

Test copy before the switch: `https://<deploy>.giddys-ofidcrypt.pages.dev/learn/`.

## Search

Search is built in: `search-index.json` is written with the pages and `liquidity/docs.js` searches it in the browser, with no service. Open it with the Search button, `/`, or Ctrl or Cmd + K. `?q=words` on any page opens it with those words. Pagefind or Cloudflare AI Search could replace it later; both would add a package or a service, so ask Madden first.

## Switching docs.ofidcrypt.com (only when Madden says)

1. ofidcrypt.com moves to Cloudflare (after giddys.ca is live), with its DNS records copied across, including the current docs record that points to Mintlify.
2. Add docs.ofidcrypt.com as a custom domain on the giddys-ofidcrypt Pages project. The `SITES` line is already there.
3. Check every old path and a few `.md` links, then Madden can close Mintlify after a week with no broken links.

## Pages

30 pages: the 20 Mintlify pages at their old addresses, updated to match the current site (cloudflare-domains home page, giddys/index.html, shop.html and stores/giddys/store.json, the token pages, game/blinko.html, redeem.html and the privacy policy PDF), plus 10 new pages:

- Businesses: `businesses/overview`, `businesses/commerce`, `businesses/concierge`, `businesses/digitized-merchant-services`
- Giddy's: `giddys/overview`, `giddys/shop`, `giddys/blinko`
- Tokens: `tokens/cadg`
- Partner apps: `partner-apps/overview`, `partner-apps/trip-sheet`

`wallets/kinnected` keeps its address but is listed under Partner apps in the menu. `tokens/giddy-dollar` keeps its address but is titled GIDDY, as the site now names it.

## Gaps for Madden

The site doesn't say these, so the docs leave them out or keep them general:

1. **Commerce:** launch date, how a seller signs up, fees and payments.
2. **Concierge:** its storefront address, what it will sell, and how it differs from Giddy's Shop.
3. **Digitized Merchant Services:** how a build works (steps, timing, pricing) and whether builds can include digital gifts.
4. **Trip Sheet:** whether to name the cab company or link trip-sheet.com, and whether drivers can download it.
5. **Kinnected:** the public Google Play link (the site only has the old tester link), whether there's an iPhone version, and whether "K-Links" is still the name (the redeem page now says "cash links").
6. **Giddy's Shop payments:** which ways to pay will be offered at launch, and whether paying in e𝕏PB still gives a discount and GIDDY cashback. The old docs promised both; the current home page's Perfect Loop no longer mentions them. Store data lists 10% off for e𝕏PB and a raffle draw for GIDDY, but checkout is off, so the docs only say perks are planned.
7. **Perfect Loop:** confirm the three-step version on the home page replaces the old four stages (hold, shop, cashback, swap).
8. **App Discovery Model and Hvr Browser rewards:** the old docs described them; the current site doesn't, so they were left out.
9. **Website wallet:** the wallet page connects any Wallet Standard wallet (Solflare, Kinnected). Sign-in with Google, Apple or email through Privy is on the privy-wallet side branch, not live yet.
10. **Telegram swap bot and giddy-key-swaps:** not described on the site for the public, so not in the docs.
11. **Privacy:** the Mintlify summary said PIPEDA and GDPR; the policy PDF (v1.0.0, Jan 1, 2026) cites BC's PIPA, so the summary now follows the policy. The policy still mentions Kinnected Early Access, and its page footers say me@ofidcrypt.ca while its contact line says me@ofidcrypt.com.
12. **Old inner pages:** onegiddy.html still says "GIDDY Dollar" and "Giddy's Shop is in development", and pages link to /docs/main.html for docs. These should be updated with the docs.
13. **Point values in Giddy's Blinko:** left out because they are still placeholders.
