// Files the phone apps need on a website domain: Android's App Link statement, the sign-in return page and the app's card page.
//
// Android only lets an app open web links on a domain that says so in https://<domain>/.well-known/assetlinks.json,
// and a sign-in that leaves the app (Google refuses to sign in inside an app's own web view) comes back through a page
// on that domain. Those files live with their app (apps/<app>/site/) and are served here, per domain, so each domain
// answers only for its own apps. functions/_middleware.js calls appLinkFile() before anything else on a site.
//
// Giddy's Shop (Android app ca.giddys.shop, team 2): apps/giddys-shop/site/README.md says what each file is for.
// To add another app's files, add its domain (or its paths on a domain already here) to APP_LINK_FILES.

export const APP_LINK_FILES = {
  'shop.giddys.ca': {
    '/.well-known/assetlinks.json': '/apps/giddys-shop/site/assetlinks.json',
    // Privy needs the address exactly as its dashboard lists it (no closing slash); the slash form is served too.
    '/app-signin': '/apps/giddys-shop/site/app-signin/',
    '/app-signin/': '/apps/giddys-shop/site/app-signin/',
    // The app's card step, paid in a browser tab (Google Pay won't run in the app's own web view)
    '/app-pay': '/apps/giddys-shop/site/app-pay/',
    '/app-pay/': '/apps/giddys-shop/site/app-pay/',
  },
};

// The build path to serve for this domain and address, or null when it isn't one of these files.
export function appLinkFile(host, pathname) {
  const files = APP_LINK_FILES[String(host || '').toLowerCase()];
  return files && Object.hasOwn(files, pathname) ? files[pathname] : null;
}
