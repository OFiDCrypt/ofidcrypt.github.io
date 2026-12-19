# OFiDCrypt blog (blog.ofidcrypt.com) on the rebuild

The 32 posts on the old blog at blog.ofidcrypt.com (an HVR site) are rebuilt here in `blog/`, in the same Liquidity look as the docs. Madden said yes to moving blog.ofidcrypt.com on Dec 19, 2026: blog.ofidcrypt.com and www.blog.ofidcrypt.com are custom domains on the giddys-ofidcrypt Pages project, and switch over once their GoDaddy CNAME records point to `giddys-ofidcrypt.pages.dev`. The posts are also at giddys.ca/blog. Last updated Dec 19, 2026.

## Where things are

| Path | What it is |
| --- | --- |
| `blog/content/<slug>.md` | The posts, one Markdown file each. Edit these. |
| `blog/media/<slug>-<n>.webp` | The posts' pictures (1 = top picture and card picture, 2+ = gallery). `<slug>-1-sm.webp` is the smaller card copy. |
| `blog/src/render.mjs` | Makes the pages from posts in memory (no Node, no packages). The build and the blog editor's preview both use it, so a preview looks exactly like the published page. Uses the docs' inline Markdown reader in `learn/src/markdown.mjs`. |
| `blog/src/build.mjs` | Reads `blog/content`, checks local pictures exist, writes the built files. Leaves out posts with `published: false` and removes their old page. |
| `blog/src/check.mjs` | Builds, then checks that all 32 old addresses and their original dates are kept and every link between posts and every picture exists. |
| `blog/*.html`, `blog/index.html`, `sitemap.xml`, `feed.xml`, `search-index.json` | Built files. Don't edit by hand: run the build. |
| `liquidity/blog.css` | Post cards, byline and pictures. Loads after `brand.css`, `core.css` and `docs.css`; search is the docs' `docs.js`. |

## The blog editor (admin.giddys.ca/blog)

Madden writes, edits and unpublishes posts at **admin.giddys.ca/blog**, behind the same Cloudflare Access sign-in as the other admin pages. It works on a phone.

- **Writing:** title, address (made from the title, fixed once published), date and time (default now, can be set back, not ahead), cover picture, short description (made from the first lines if left empty), and the post with buttons for heading, subheading, bold, italic, link, quote, lists, picture, video and video link (YouTube or Vimeo).
- **Pictures** are shrunk in the browser to WebP at 1600 px, plus a 640 px `-sm` copy for cards. **Videos** are re-encoded in the browser to MP4 (H.264, at most 1280 px, about 2.5 Mbit/s) with Mediabunny (`admin/vendor/`, MPL-2.0), and get a cover picture from an early frame. On the post they load only the cover until someone presses play (`preload="none"`). A browser that can't re-encode uploads the original if it is under 95 MB. Everything goes to R2 `giddys-media` under `ofidcrypt/blog/YYYY/MM/`.
- **Cover pictures** are cropped to 16:9 in the editor (drag to move, slider to zoom) and saved at 1600 x 900 plus a 640 x 360 card copy. Post cards show 16:9. **Pictures inside a post** keep their own shape (wide, tall or square), are held to 70% of the screen height, and open full size on a tap.
- **Bottom bar:** Preview, Publish and More sit in a Liquidity-style bar fixed to the bottom; More (or the tab on the bar) opens a drawer with Open on the blog, Unpublish and All posts. The bar slides away while the phone keyboard is up.
- **Preview** shows the post in the real blog page (made by `render.mjs` on the server).
- **Publish** commits one file, `blog/content/<slug>.md`, to the production branch (`cloudflare-domains`, or `BLOG_BRANCH`). Cloudflare's build (`npm run build:cloudflare`) makes the page, so it is live at blog.ofidcrypt.com/<slug> (and giddys.ca/blog/<slug>) a few minutes later; the editor checks the live page and says when. The built `blog/*.html` files in the repo are not updated by the editor: run `node blog/src/build.mjs` before committing other blog changes, as usual.
- **Unpublish** sets `published: false`. The post leaves the blog at the next build; its Markdown stays in the repo (public), so it can be published again.
- Unsaved work is kept on the device (browser storage) and offered back when the post is opened again.

Files: `admin/blog.html`, `admin/blog-editor.js`, `functions/admin/api/blog/[[path]].js` (server side, checks the Access sign-in itself too, and only takes changes from the editor on admin.giddys.ca), test `cloudflare/blog-editor.test.mjs`.

Pages settings it needs (project `giddys-ofidcrypt`, Production):

| Name | Kind | Value |
| --- | --- | --- |
| `BLOG_GITHUB_TOKEN` | Secret (Encrypt) | A fine-grained GitHub token, repository OFiDCrypt/ofidcrypt.github.io only, permission Contents: Read and write. Added by Madden. Without it the editor says publishing isn't set up. |
| `MEDIA` | R2 bucket binding | `giddys-media`. Added Dec 19, 2026 (Production and Preview). |
| `BLOG_BRANCH` | Variable, optional | The branch posts are saved to. Default `cloudflare-domains`. Set it to `redesign` when the production branch switches (HANDOFF.md step 3). |

## Writing or editing a post by hand

1. Add or change `blog/content/<slug>.md`. The file name is the address: `blog.ofidcrypt.com/<slug>`.
2. Front matter: `title`, `description`, `date` (YYYY-MM-DD, the day it was first posted), and optional `order` (breaks ties on the same day), `image`, `gallery` (comma separated), `source`.
   Posts from the editor also have `time` (HH:MM), `zone` (like `-07:00`) and `zonename` (like `MST`), shown as "Dec 19, 2026 at 2:05 PM MST", and `thumb` (the card picture) when pictures are full addresses on media.giddys.ca. `published: false` hides a post.
3. In a paragraph every new line is a line break, as on the old blog. A blank line starts a new paragraph. `## ` starts a heading, `### ` a subheading, `> ` a quote, `- ` or `1. ` a list (every line of the block). A line with only `![caption](address)` is a picture, a video (`.mp4`/`.webm`, with `![caption](video.mp4 "cover.webp")`) or a YouTube/Vimeo video. Inline: `**bold**`, `*italic*`, `~~struck~~`, `[link](...)`; `[link](/other-post-slug)` links to another post. Put `\` before `*`, `` ` ``, `[` or `]` to keep it as typed.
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
