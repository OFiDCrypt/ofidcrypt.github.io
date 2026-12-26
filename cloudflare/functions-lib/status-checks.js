// The list of everything the admin site's System status page checks (admin.giddys.ca/status), in one place: to add a service,
// add a line here. Read by functions/admin/api/status.js, which runs the checks.
//
// kind:
//   http       fetch the address; up when it answers within the time below (expect: 'ok' = 2xx/3xx, 'answers' = any reply under 500)
//   health     like http, and the JSON's parts are shown (Giddy's bot /api/health, the points engine /health)
//   r2binding  list one object through the site's own R2 binding (no key needed)
//   cfapi      Cloudflare's API, needs CF_STATUS_TOKEN (read-only token, see cloudflare/STATUS.md)
//   railway    Railway's API, needs RAILWAY_STATUS_TOKEN
//   codemagic  Codemagic's API, needs CODEMAGIC_TOKEN
// None of these addresses holds a secret; the keys stay in the Pages settings and never reach the page.
// The swap server's and the points engine's addresses come from assets/js/site/servers.js, like the pages'.
import '../../assets/js/site/servers.js';
const { swap: SWAP, points: POINTS } = globalThis.GIDDYS_SERVERS;

export const SLOW_MS = 2500;
export const TIMEOUT_MS = 8000;

export const RAILWAY_PROJECTS = [
  { id: 'f75f773a-e61a-4fa0-b71e-5b77bc1fa0e3', name: 'giddy-key-swaps' },   // bot, points engine, accounts, Postgres, accounts-backup
  { id: '97a71934-9900-47ea-a17e-4d757d3ec8ab', name: 'cabin-link' },
];
const railwayLink = id => `https://railway.com/project/${id}`;
const pagesLink = p => `https://dash.cloudflare.com/?to=/:account/pages/view/${p}`;

export const GROUPS = [
  {
    id: 'sites', name: 'Websites', about: 'Each address answers. Served by Cloudflare Pages unless it says otherwise.',
    checks: [
      ['giddys.ca', 'https://giddys.ca/'], ['www.ofidcrypt.com', 'https://www.ofidcrypt.com/'], ['ofidcrypt.com', 'https://ofidcrypt.com/'],
      ['Blinko (blinko.giddys.ca)', 'https://blinko.giddys.ca/'], ['Shop (shop.giddys.ca)', 'https://shop.giddys.ca/'], ['Wallet (wallet.giddys.ca)', 'https://wallet.giddys.ca/'],
      ['Docs (docs.ofidcrypt.com)', 'https://docs.ofidcrypt.com/'], ['Blog (blog.ofidcrypt.com)', 'https://blog.ofidcrypt.com/'],
      ['cadgold.ca', 'https://cadgold.ca/'], ['expb.ca', 'https://expb.ca/'], ['expb.fun', 'https://expb.fun/'], ['giddydollar.ca', 'https://giddydollar.ca/'], ['giddydollar.com', 'https://giddydollar.com/'],
      ['Trip Sheet web app (app.trip-sheet.com)', 'https://app.trip-sheet.com/'],
    ].map(([name, url]) => ({ kind: 'http', name, url, expect: 'ok', link: pagesLink(url.includes('trip-sheet') ? 'trip-sheet-app' : 'giddys-ofidcrypt') }))
      .concat([{ kind: 'http', name: 'trip-sheet.com (GitHub Pages)', url: 'https://trip-sheet.com/', expect: 'ok', link: 'https://github.com/OFiDCrypt/trip-sheet' }]),
  },
  {
    id: 'railway', name: 'Railway services', about: 'Each service answers. Postgres and the nightly accounts backup have no public address, so they need the Railway key.',
    checks: [
      { kind: 'health', name: "Giddy's bot (Telegram, Ask Giddy, swaps)", url: `${SWAP}/api/health`, fallback: `${SWAP}/`, link: railwayLink(RAILWAY_PROJECTS[0].id) },
      { kind: 'health', name: 'Points engine', url: `${POINTS}/health`, link: railwayLink(RAILWAY_PROJECTS[0].id) },
      { kind: 'http', name: 'Accounts (accounts.ofidcrypt.com)', url: 'https://accounts.ofidcrypt.com/', expect: 'answers', link: railwayLink(RAILWAY_PROJECTS[0].id) },
      { kind: 'http', name: 'Cabin Link', url: 'https://cabin-link-production.up.railway.app/', expect: 'answers', link: railwayLink(RAILWAY_PROJECTS[1].id) },
      { kind: 'railway', name: 'Deploys of every Railway service', link: 'https://railway.com/dashboard' },
    ],
  },
  {
    id: 'cloudflare', name: 'Cloudflare', about: 'Deploys, the Worker, storage and domains in your Cloudflare account.',
    checks: [
      { kind: 'cfapi', what: 'pages', name: 'Pages deploys', link: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages' },
      { kind: 'cfapi', what: 'workers', name: 'Workers (trip-sheet-ask, Ask Claude in Trip Sheet)', link: 'https://dash.cloudflare.com/?to=/:account/workers-and-pages' },
      { kind: 'r2binding', binding: 'MEDIA', name: 'R2 giddys-media (site pictures and videos)', link: 'https://dash.cloudflare.com/?to=/:account/r2/overview' },
      { kind: 'cfapi', what: 'r2', name: 'R2 buckets (giddys-media, ofid-backups)', link: 'https://dash.cloudflare.com/?to=/:account/r2/overview' },
      { kind: 'cfapi', what: 'd1kv', name: 'D1 databases and KV', link: 'https://dash.cloudflare.com/?to=/:account/workers/d1' },
      { kind: 'cfapi', what: 'zones', name: 'Domains (DNS zones)', link: 'https://dash.cloudflare.com/' },
      { kind: 'access', name: 'Admin sign-in (Cloudflare Access)', link: 'https://one.dash.cloudflare.com/' },
    ],
  },
  {
    id: 'builds', name: 'App builds', about: 'The last Codemagic build of each app (Blinko and Trip Sheet for Android).',
    checks: [{ kind: 'codemagic', name: 'Codemagic', link: 'https://codemagic.io/apps' }],
  },
  {
    id: 'outside', name: 'Outside services', about: "What the bot and the apps lean on, as Giddy's bot sees it.",
    checks: [{ kind: 'http', name: 'Solana network (through the bot)', url: `${SWAP}/api/solana-health`, expect: 'ok', json: 'status', link: 'https://status.solana.com/' }],
  },
];

// The keys the page can use, what each one would allow, and where it goes. Shown on the page; values never are.
export const KEYS = [
  { env: 'CF_STATUS_TOKEN', name: 'Cloudflare read-only token', allows: 'Reads Pages deploys, Workers, R2 buckets, D1, KV and DNS zones. Read-only: it can change nothing.', how: 'Cloudflare > My Profile > API Tokens > Create a custom token with Account: Cloudflare Pages Read, Workers Scripts Read, Workers R2 Storage Read, D1 Read, Workers KV Storage Read; Zone: Zone Read (all zones). Also set CF_ACCOUNT_ID (not secret).' },
  { env: 'RAILWAY_STATUS_TOKEN', name: 'Railway token', allows: 'Reads each Railway service\'s last deploy, including Postgres and the nightly accounts backup. Railway has no read-only token: a workspace token can also deploy, restart, change variables and delete in Tokin\'s Projects, so keep it only in Cloudflare.', how: 'Railway > Account Settings > Tokens > Create (workspace: Tokin\'s Projects).' },
  { env: 'CODEMAGIC_TOKEN', name: 'Codemagic API token', allows: 'Reads your Codemagic apps and their last builds. It can\'t be limited: the same token can also start and cancel builds and read build logs and files.', how: 'Codemagic > Teams > Personal account > Integrations > Codemagic API > Show.' },
];
