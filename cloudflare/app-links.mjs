// Files the phone apps need on a website domain: Android's App Link statement and the sign-in return page.
//
// Android only lets an app open web links on a domain that says so in https://<domain>/.well-known/assetlinks.json,
// and a sign-in that leaves the app (Google refuses to sign in inside an app's own web view) comes back through a page
// on that domain. Those files live with their app (apps/<app>/site/) and are served here, per domain, so each domain
// answers only for its own apps. functions/_middleware.js calls appLinkFile() before anything else on a site.
//
// Giddy's Shop (Android app ca.giddys.shop, team 2): apps/giddys-shop/site/README.md says what each file is for.
// To add another app's files, add its domain (or its paths on a domain already here) to APP_LINK_FILES.
//
// Apple Pay on the web (Square, team 2): Apple checks each domain that shows the Apple Pay button by fetching Square's
// domain association file from /.well-known/apple-developer-merchantid-domain-association. Square's Developer Console gives
// the file (Apple Pay > Add domain); it lives at apps/giddys-shop/site/apple-developer-merchantid-domain-association.

const APPLE_PAY_FILE = '/apps/giddys-shop/site/apple-developer-merchantid-domain-association';   // Square's file, as Square gives it

export const APP_LINK_FILES = {
  'shop.giddys.ca': {
    '/.well-known/assetlinks.json': '/apps/giddys-shop/site/assetlinks.json',
    // Privy needs the address exactly as its dashboard lists it (no closing slash); the slash form is served too.
    '/app-signin': '/apps/giddys-shop/site/app-signin/',
    '/app-signin/': '/apps/giddys-shop/site/app-signin/',
    '/.well-known/apple-developer-merchantid-domain-association': APPLE_PAY_FILE,
  },
  'giddys.ca': { '/.well-known/apple-developer-merchantid-domain-association': APPLE_PAY_FILE },
  'www.giddys.ca': { '/.well-known/apple-developer-merchantid-domain-association': APPLE_PAY_FILE },
};

// The build path to serve for this domain and address, or null when it isn't one of these files.
export function appLinkFile(host, pathname) {
  const files = APP_LINK_FILES[String(host || '').toLowerCase()];
  return files && Object.hasOwn(files, pathname) ? files[pathname] : null;
}
