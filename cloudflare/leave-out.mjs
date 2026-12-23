// Takes files out of the Cloudflare build (dist) that the Cloudflare site no longer uses.
// Runs after the Vite build in npm run build:cloudflare. GitHub Pages (www.ofidcrypt.com) builds
// with npm run build and never runs this, so those pages and their files stay there as they are.
//
// To leave a file out, add its path inside dist to a group below. Check first that no page the
// Cloudflare site still serves points to it.
import { existsSync, statSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const GROUPS = {
  // Giddy's Universe (ofidtales.html) moved onto the giddys.ca home on Dec 19, 2026, and
  // giddys.ca/ofidtales redirects there (functions/_middleware.js). These files were used only
  // by the old page; the home has its own smaller copies in brands/ofidcrypt/media and media/giddys.
  "Giddy's Universe (old page)": [
    'ofidtales.html',
    'assets/videos/ofid-tales-king-laine-teaser.MP4',
    'assets/images/ofidtales-giddy.PNG',
    'assets/images/ofidtales-buster.PNG',
    'assets/images/ofidtales-rex.PNG',
    'assets/images/ofidtales-grampa.webp',
    'assets/images/ofidtales-baby-tokin.PNG',
    'assets/images/ofidtales-king-laine.webp',
    'assets/images/ofidtales-big-bahbreh.jpg',
    'assets/images/ofidtales-shorts.PNG',
    'assets/images/giddys-vignettes.jpg',
    'assets/images/giddys-vignettes-poster.jpg',
    'assets/images/bg-poster-giddys-showman.jpg',
    'assets/images/giddy-tales-poster.webp',
    'assets/images/ofid-crew-characters.webp',
    'assets/images/webp/giddys-shop-tile.webp',
    'assets/images/giddys-blinko-logo.webp',
    'assets/images/banner-giddys-social.webp',
    'assets/images/giddys-intro-rnd-lrg.webp',
  ],
};

const root = new URL('../dist', import.meta.url).pathname;
for (const [group, paths] of Object.entries(GROUPS)) {
  let bytes = 0, count = 0;
  for (const p of paths) {
    const f = join(root, p);
    if (!existsSync(f)) continue;
    bytes += statSync(f).size; count++;
    rmSync(f);
  }
  console.log(`Left out of the Cloudflare deploy, ${group}: ${count} files, ${(bytes / 1048576).toFixed(1)} MB`);
}
