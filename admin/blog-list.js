// The blog editor's post list (admin.giddys.ca/blog): which posts a view shows, the search, the brand filter, and each row's brand
// edge (Madden, Jan 1, 2027: the drafts section with approvals, like the world builder approvals on admin.giddys.ca/levels, an
// OFiDCrypt / Giddy's filter, a search like the live site's, and a brand colour on each card's left edge). Plain functions only, so
// admin/blog-editor.js draws the list and the tests check the rules (cloudflare/blog-editor.test.mjs).

// The list's views, in the order their chips show. A held draft waits in the points engine until it is approved.
export const VIEWS = [
  { id: 'waiting', label: 'Waiting', test: (p) => p.held && p.review === 'waiting' },
  { id: 'drafts', label: 'Drafts', test: (p) => !p.published && !(p.held && p.review === 'waiting') },
  { id: 'published', label: 'Published', test: (p) => p.published },
  { id: 'all', label: 'All', test: () => true },
];

// The post's brands as ids, the same rule as blog/src/render.mjs brandsOf: no brands line means OFiDCrypt.
export function brandsOf(p) {
  const ids = String(p.brands || '').toLowerCase().split(',').map((s) => s.trim()).filter((s) => s === 'giddys' || s === 'ofidcrypt');
  return ids.length ? ids : ['ofidcrypt'];
}
// The row's left edge: 'ofidcrypt', 'giddys' or 'both' (a class on the row, coloured in admin/blog.html).
export function edgeOf(p) {
  const b = brandsOf(p);
  return b.length > 1 ? 'both' : b[0];
}

const fold = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/['’]/g, '');   // Giddy's finds giddys
/** True when every word of the search is in the post's title, address, description or tags. */
export function matchesSearch(p, q) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fold([p.title, p.slug, p.description, p.tags].join(' '));
  return words.every((w) => hay.includes(w));
}

/** The posts one view shows, for a brand ('all', 'ofidcrypt' or 'giddys') and a search, in the list's own order. */
export function pick(posts, { view = 'all', brand = 'all', q = '' } = {}) {
  const v = VIEWS.find((x) => x.id === view) || VIEWS.at(-1);
  return posts.filter((p) => v.test(p) && (brand === 'all' || brandsOf(p).includes(brand)) && matchesSearch(p, q));
}

/** How many posts each view holds for this brand and search (the numbers on the chips). */
export function counts(posts, { brand = 'all', q = '' } = {}) {
  return Object.fromEntries(VIEWS.map((v) => [v.id, pick(posts, { view: v.id, brand, q }).length]));
}

/** The first view worth opening on: Waiting when something waits, else All. */
export const firstView = (posts) => (posts.some(VIEWS[0].test) ? 'waiting' : 'all');

/** The row's status line after the date: where a draft stands and where it came from. */
export function stateLine(p) {
  if (p.published) return '';
  const from = p.source === 'routine' ? ' from a scheduled task' : p.suggestion ? ' from a suggestion' : '';
  if (p.held && p.review === 'waiting') return `Waiting for approval${from}`;
  if (p.held && p.review === 'sent_back') return `Sent back${from}`;
  return `Draft${from}`;
}
