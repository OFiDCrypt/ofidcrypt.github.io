# OFiDCrypt blog (blog.ofidcrypt.com) on the rebuild

The 32 posts on the old blog at blog.ofidcrypt.com (an HVR site) are rebuilt here in `blog/`, in the same Liquidity look as the docs. Madden said yes to moving blog.ofidcrypt.com on Dec 19, 2026: blog.ofidcrypt.com and www.blog.ofidcrypt.com are custom domains on the giddys-ofidcrypt Pages project, and switch over once their GoDaddy CNAME records point to `giddys-ofidcrypt.pages.dev`. The posts are also at giddys.ca/blog. Last updated Dec 19, 2026.

## Where things are

| Path | What it is |
| --- | --- |
| `blog/content/<slug>.md` | The posts, one Markdown file each. Edit these. |
| `blog/media/<slug>-<n>.webp` | The posts' pictures (1 = top picture and card picture, 2+ = gallery). `<slug>-1-sm.webp` is the smaller card copy. |
| `blog/src/build.mjs` | Turns the Markdown into pages. No packages: it reuses the docs' Markdown reader from `learn/src/build.mjs`. |
| `blog/src/check.mjs` | Builds, then checks that all 32 old addresses and their original dates are kept and every link between posts and every picture exists. |
| `blog/*.html`, `blog/index.html`, `sitemap.xml`, `feed.xml`, `search-index.json` | Built files. Don't edit by hand: run the build. |
| `liquidity/blog.css` | Post cards, byline and pictures. Loads after `brand.css`, `core.css` and `docs.css`; search is the docs' `docs.js`. |

## Writing or editing a post

1. Add or change `blog/content/<slug>.md`. The file name is the address: `blog.ofidcrypt.com/<slug>`.
2. Front matter: `title`, `description`, `date` (YYYY-MM-DD, the day it was first posted), and optional `order` (breaks ties on the same day), `image`, `gallery` (comma separated), `source`.
3. In a paragraph every new line is a line break, as on the old blog. A blank line starts a new paragraph. `## ` starts a heading. Inline: `**bold**`, `*italic*`, `~~struck~~`, `[link](...)`; `[link](/other-post-slug)` links to another post. Put `\` before `*`, `` ` ``, `[` or `]` to keep it as typed.
4. Run `node blog/src/check.mjs`, then commit the content and the built files together. `npm run build:cloudflare` also runs the blog build.

## Dates

Each post keeps the date the old blog showed for it (Madden, Dec 19: keep the original dates). It shows on the post, on its card, in the sitemap, the RSS feed and the page's `datePublished`. One exception, on Madden's word: the KIN announcement is dated Mar 29, 2025, the date its own text gives as first published (the old blog showed Jul 8, 2025). The list is newest first; posts from the same day keep the old blog's order.

## Addresses

The host map has `'blog.ofidcrypt.com': { folder: '/blog/', sitemap: 'own' }`, so once the address is moved, blog.ofidcrypt.com/readme-welcome is served from `blog/readme-welcome.html`, the same address HVR used. Before that, the test copy is `https://<deploy>.giddys-ofidcrypt.pages.dev/blog/`.

Links in the posts that pointed to other posts on blog.ofidcrypt.com, ofidcrypt.ca or www.ofidcrypt.ca now point to the post here. All other links are as the old posts had them, including links to old www.ofidcrypt.com pages.

## Moving blog.ofidcrypt.com (only when Madden says)

1. blog.ofidcrypt.com is a record in the ofidcrypt.com DNS, which isn't on Cloudflare yet. Either move ofidcrypt.com to Cloudflare first (as planned for the docs), or point just that record to the Pages project.
2. Add blog.ofidcrypt.com as a custom domain on the giddys-ofidcrypt Pages project. The `SITES` line is already there.
3. Check a few old addresses, then the HVR blog can be closed. ofidcrypt.ca and www.ofidcrypt.ca also showed the HVR blog; decide where they should go.

## Not moved yet

- **Videos:** three posts had a video in HVR's own player (HLS on media.hvr.world), which this session couldn't download: `new-ofid-bouncy-ball-epb`, `rebuilding-together-the-rebirth-of-kin-in-one-kin-community`, `an-inevitable-prediction-the-perfect-loop`. Their front matter says `video: not moved yet`. With the video files, upload them to R2 (`giddys-media`, folder `ofidcrypt/blog/`, see MEDIA.md) and add them to the posts.
- Those three posts also have no picture: their poster was a frame of the video, which the source won't serve. Their cards show a plain letter tile.
- Blank lines inside some lists on the old blog (between numbered groups) aren't kept: the capture saw line breaks, not empty lines.
