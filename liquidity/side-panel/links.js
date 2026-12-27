/* Giddy's links: the one list of the Giddy's pages a menu shows, for the side panel (giddys-panel.js).
   Today each page also types these links by hand in its header, its menu sheet and its footer (about 93 pages). The plan
   (Side panel plan, Dec 27) is for those to be filled in from this list too, so a new page or a renamed one changes in one place.
   Same order and words as the shop page's menu, with the Leaderboard after Blinko as liquidity/core.js adds it. */

export const GIDDYS_LINKS = Object.freeze([
  { text: "Home", href: "https://giddys.ca/" },
  { text: "Shop", href: "https://shop.giddys.ca/" },
  { text: "Blinko", href: "https://giddys.ca/blinko" },
  { text: "Leaderboard", href: "board" },   // the page's own board (meta liquidity-board), as in liquidity/core.js
  { text: "Cards", href: "https://giddys.ca/collectibles" },
  { text: "Characters", href: "https://giddys.ca/#meet-crew" },
  { text: "Tokens", href: "https://giddys.ca/tokens" },
  { text: "Redeem a gift", href: "https://giddys.ca/redeem.html" },
]);

// Settings and help: the same everywhere. A host adds its own lines (the app: account deletion, Google Play's rule).
export const HELP_LINKS = Object.freeze([
  { text: "Giddy's docs", href: "https://docs.ofidcrypt.com/giddys/overview" },
  { text: "Privacy policy", href: "https://www.ofidcrypt.com/docs/privacy-policy" },
  { text: "Contact us", href: "mailto:hello@giddys.ca" },
]);

// The blog's brands, in the order the chips show them (blog/content front matter "brands", blog/src/render.mjs)
export const BLOG_BRANDS = Object.freeze([
  { id: "all", text: "All" },
  { id: "giddys", text: "Giddy's" },
  { id: "ofidcrypt", text: "OFiDCrypt" },
]);
