// Page banners: a blog post can be picked as the top banner of a page on the website (Madden, Dec 31: "a set as web page
// banner for (web page) to optionally feature it with a link to the blog and include the blog bubble on the page too").
// No Node here: blog/src/render.mjs (the build and the blog editor's preview) and the editor's server (functions/admin/api/blog,
// for its list of pages) both use this file.
//
// How it works
//   - A post's front matter can carry  banner: cards  (one page id, or several: "cards, blinko"). The blog editor sets it
//     with the "Page banner" boxes.
//   - At every site build (blog/src/build.mjs), the NEWEST published post carrying a page's id becomes that page's banner:
//     its cover picture (image, plus thumb for phones) with the blog bubble (title and date) under it. The bubble always opens
//     the post; the picture opens the post too, unless the page names its own imageLink (the Cards page: the game).
//     A new cover in the editor, or a newer post with the same banner tag, changes the page at the next build.
//   - No post carries the id: the page shows its own fallback picture and link from BANNER_PAGES, with no bubble.
//   - The page's HTML holds the spot between two marks, which the build fills:
//       <!-- page-banner:cards --> ... <!-- /page-banner:cards -->
//     Whatever is between them is replaced, so edit the page's banner here, not in the page.
//   - blog/banners.json (written by render.mjs site()) lists each page's banner post, for apps that show the same pages.
//
// Adding a page: add an entry below, put the two marks in its HTML where the banner goes, and link /liquidity/page-banner.css
// (the banner picture and bubble styles). cloudflare/page-banners.test.mjs checks every entry has its marks.

export const BANNER_PAGES = Object.freeze([
  {
    id: 'cards',
    name: 'Cards page',
    url: 'https://giddys.ca/collectibles',
    file: 'collectibles.html',
    // Optional: where a tap on the banner picture goes. Left out, the picture opens the post like the bubble.
    // Madden, Dec 31: "the image to the game and bubble to the blog" (the Blinko covers say PLAY NOW).
    imageLink: { href: 'https://blinko.giddys.ca/', label: "Play Giddy's Blinko" },
    // Shown when no post is tagged banner: cards (the page's banner before Dec 31).
    fallback: {
      href: 'https://blinko.giddys.ca/',
      label: "Play Giddy's Blinko",
      src: '/media/giddys/collectibles/blinko-banner.webp',
      alt: "Giddy's Blinko. Tap. Drop. Catch 30. Collect the holo cards. Play now.",
      width: 1200,
      height: 630,
    },
  },
]);

const BLOG = 'https://blog.ofidcrypt.com';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const day = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}`; };
const abs = (src) => (/^https?:\/\//i.test(src) ? src : `${BLOG}/${src}`);
// Titles can carry the blog's inline marks (**bold**, \*): the banner shows plain words.
const plain = (t) => String(t).replace(/\\([*`\[\]\\])/g, '$1').replace(/(\*\*|\*|~~|`)/g, '');

/** The page ids a post is a banner for (its "banner" line), only ids that exist in BANNER_PAGES. */
export function bannerIdsOf(meta = {}) {
  const ids = String(meta.banner || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
  return [...new Set(ids)].filter((id) => BANNER_PAGES.some((p) => p.id === id));
}

/** For each page: the newest post in list (published posts, newest first) that is its banner and has a cover, else null. */
export function pickBanners(list) {
  const out = {};
  for (const page of BANNER_PAGES) out[page.id] = list.find((p) => p.meta.image && bannerIdsOf(p.meta).includes(page.id)) || null;
  return out;
}

/** What apps and scripts need about a page's banner post (blog/banners.json). */
export function bannerInfo(post) {
  if (!post) return null;
  const m = post.meta;
  return { slug: post.slug, title: plain(m.title), date: m.date, url: `${BLOG}/${post.slug}`, image: abs(m.image), ...(m.thumb ? { thumb: abs(m.thumb) } : {}) };
}

/** The banner's HTML for a page: the post's cover (linked to the page's imageLink, else the post), then the blog bubble to the
 *  post; or the page's fallback picture. */
export function bannerHtml(page, post) {
  if (!post) {
    const f = page.fallback;
    return `<a class="page-banner" href="${esc(f.href)}" aria-label="${esc(f.label)}"><img src="${esc(f.src)}" alt="${esc(f.alt)}" width="${f.width}" height="${f.height}"></a>`;
  }
  const b = bannerInfo(post);
  const pic = page.imageLink || { href: b.url, label: `Read ${b.title} on our blog` };
  // Editor covers are 16:9 (1600 x 900, with a 640 x 360 card copy); page-banner.css holds every banner to 16:9.
  const srcset = b.thumb ? ` srcset="${esc(b.thumb)} 640w, ${esc(b.image)} 1600w" sizes="(min-width: 1012px) 980px, calc(100vw - 32px)"` : '';
  return [
    `<a class="page-banner" href="${esc(pic.href)}" aria-label="${esc(pic.label)}"><img src="${esc(b.image)}"${srcset} alt="${esc(b.title)}" width="1600" height="900"></a>`,
    `<a class="card blog-more" href="${esc(b.url)}"><span class="tagline">Read more on our blog: ${esc(b.title)}</span><time datetime="${b.date}">${day(b.date)}</time></a>`,
  ].join('\n          ');
}

/** The page's HTML with its banner spot filled. Throws when the page has lost its marks, so a build never ships a page without its banner. */
export function fillBanner(html, page, post) {
  const open = `<!-- page-banner:${page.id} -->`;
  const close = `<!-- /page-banner:${page.id} -->`;
  const a = html.indexOf(open);
  const z = html.indexOf(close);
  if (a < 0 || z < a) throw new Error(`${page.file} needs the marks ${open} and ${close} around its banner (blog/src/banners.mjs)`);
  const indent = (html.slice(0, a).match(/[ \t]*$/) || [''])[0];
  return `${html.slice(0, a + open.length)}\n${indent}${bannerHtml(page, post)}\n${indent}${html.slice(z)}`;
}
