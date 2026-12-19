# Media bucket: media.giddys.ca

Large media (videos and big images) for Giddy's, OFiDCrypt, Kinnected and Trip Sheet lives in one Cloudflare R2 bucket, not in this repo. Pages link to it by full address, so the files stay out of git and out of the 25 MiB Cloudflare Pages file limit. Set up Dec 19, 2026.

| What | Value |
| --- | --- |
| Bucket | `giddys-media` (Cloudflare account of giddys.ca, location ENAM, Standard storage) |
| Public address | `https://media.giddys.ca/` (R2 custom domain on the giddys.ca zone, TLS 1.2+) |
| Public access | Read only, through media.giddys.ca. The r2.dev address is off. Nobody can upload through the public address. |
| Caching | Each object carries `Cache-Control: public, max-age=2592000` (30 days). To change a file, upload it under a new name and update the page, so visitors never get a stale copy. |
| CORS | GET and HEAD (with Range) from giddys.ca and its subdomains, the coin domains, ofidcrypt.com and its subdomains, trip-sheet.com/.ca and giddys-ofidcrypt.pages.dev. |
| Cost | R2 free tier: 10 GB stored, and no charge for people downloading. |

## Folders

| Folder | For |
| --- | --- |
| `giddys/blinko/` | Giddy's Blinko trailers, gameplay clips |
| `giddys/shop/` | Giddy's Shop product videos and large product images |
| `giddys/tales/` | Giddy Tales and Giddy's Universe: character promo images and videos, animated shorts |
| `giddys/tokens/` | e𝕏PB, GIDDY and CADG token media (the tokens page) |
| `ofidcrypt/commerce/` | OFiDCrypt Commerce (storefront builder) |
| `ofidcrypt/concierge/` | OFiDCrypt Concierge |
| `ofidcrypt/merchant-services/` | Digitized Merchant Services |
| `ofidcrypt/docs/` | Media for the docs (docs.ofidcrypt.com) |
| `ofidcrypt/blog/` | Pictures and videos for blog posts, uploaded by the blog editor (admin.giddys.ca/blog) into `ofidcrypt/blog/YYYY/MM/`. Pages Functions write here through the `MEDIA` binding; see BLOG.md. |
| `kinnected/` | Kinnected |
| `trip-sheet/` | Trip Sheet |

Each folder has an empty `.keep` file so it shows in the dashboard.

## What's in it now

| Object | Size | Used by |
| --- | --- | --- |
| `giddys/tokens/giddys-tokens.webm` | 3.4 MB | tokens.html (giddys.ca/tokens) |
| `giddys/tokens/giddys-tokens.mp4` | 4.0 MB | tokens.html |
| `giddys/tales/king-laine-intro.webm` | 2.7 MB | giddys/index.html (Giddy's TV) |
| `giddys/tales/king-laine-intro.mp4` | 3.0 MB | giddys/index.html |
| `ofidcrypt/commerce/commerce-trailer.webm` | 4.5 MB | pages/about.html (OFiDCrypt Commerce trailer, 48 s) |
| `ofidcrypt/commerce/commerce-trailer.mp4` | 4.0 MB | pages/about.html |
| `kinnected/kinnected-engine.webm` | 3.8 MB | pages/kinnected.html (Kinnected, 30 s) |
| `kinnected/kinnected-engine.mp4` | 3.3 MB | pages/kinnected.html |

Posters and small images stay in the repo (`media/giddys/`, `brands/ofidcrypt/media/`), so the page shows them straight away.

## Adding a file

- Dashboard: R2 Object Storage, `giddys-media`, open the folder, Upload. Add the Cache-Control above under the object's metadata.
- Compress first: video as WebM (VP9) plus MP4 (H.264, faststart) at about 960 px wide, images as WebP.
- Link it as `https://media.giddys.ca/FOLDER/FILE`, with `preload="none"` or `"metadata"` on videos.
- No R2 keys or tokens go in this repo or in any page. The blog editor uploads through the Pages project's `MEDIA` R2 binding, behind Cloudflare Access.
