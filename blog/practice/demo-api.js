// Stand-in for the blog editor's server, so the editor can be tried here without signing in.
// Nothing leaves this page: posts stay in memory, pictures and videos stay on this device.
import { parsePost, toMarkdown, preview, rev, sortPosts } from './blog/src/render.mjs';

const SEED = {
"the-ofidcrypt-mission": {
"text": "---\ntitle: \"About OFiDCrypt: Our Mission ✨\"\ndescription: \"To lead Web3 adoption by empowering everyone—businesses, consumers, and newcomers—with #MicroEconomies, a simple framework for discounted services, growth,…\"\ndate: 2026-07-19\norder: 2\nimage: media/the-ofidcrypt-mission-1.webp\nsource: https://blog.ofidcrypt.com/the-ofidcrypt-mission\n---\n\nTo lead Web3 adoption by empowering everyone—businesses, consumers, and newcomers—with #MicroEconomies, a simple framework for discounted services, growth, and savings using eXPB Bouncy Ball. Through strategic marketing and viral onboarding, we unite brands and regular folks in a sustainable digital economy, paving the way for a peer-to-peer future.\n\nAbout OFiDCrypt:\n👉 [Visit Here](https://www.ofidcrypt.com/pages/about.html)\nAll-In One Learn About or Get our Token:\n👉 [e𝕏PB Bouncy Ball](/new-ofid-bouncy-ball-epb)\nFull Post:\n👉 [View on X](https://x.com/ofidcrypt/status/1886522015445868846?s=46)\n\n## 🌐 Visit Our Full Site\n\n[OFiDCrypt.com](https://www.ofidcrypt.com/) | Connect to Crypto via Community & Partners\n",
"sha": "s1"
},
"readme-welcome": {
"text": "---\ntitle: \"Welcome! To Start: Get your Digital Wallet 💸\"\ndescription: \"We connect you to the New Era of Day-to-Day Web3 Apps & Services; presenting opportunities to explore the greatest innovations, built on the latest…\"\ndate: 2026-06-11\norder: 4\nimage: media/readme-welcome-1.webp\nsource: https://blog.ofidcrypt.com/readme-welcome\n---\n\nWe connect you to the New Era of Day-to-Day Web3 Apps & Services; presenting opportunities to explore the greatest innovations, built on the latest underlying blockchain technologies.\n\n## Available First on Google Play — Beta\n\nStart Your Wallet Experience with Kinnected! – A Collab App with Messenger, Wallet & Games.\n\n**Kinnected! Wallet Messenger & Games**\n\nDiscover a seamless, family-friendly way to enter Web3! Kinnected! (by GFDevSoft and supported by OFiDCrypt community efforts) combines a secure digital wallet, built-in messenger, and fun casual games—all in one app!\n\n## Onboarding Instructions\n\n**1.**\nSubmit request for Kinnected!\n**Early Access** (Google Account Email):\n[ENROLL](https://www.ofidcrypt.com/pages/kinnected.html#footer)\n**2.**\n\nGet MAIL Confirmation; then DOWNLOAD the app here — Available on Google Play:\n\n[ACTIVATE](https://play.google.com/apps/internaltest/4700831657731436961)\n\nENROLL NOW and receive CASH Bonus in Solana Tokens!\n\n**More Details:** [LEARN MORE](https://www.ofidcrypt.com/pages/kinnected)\n\n## Key Features\n\n• Make or join communities, group discussions; chat securely with friends & family while managing your crypto\n• 🌟 NEW: Play games in just a tap! Quick, fun and competitive — set new goals 🎯 (including Giddy’s Blinko: race to collect 10 bouncy balls)\n• Play to WIN $KIN + MORE or play for FUN! In-app wallet “Digital Gifting” is available through Kinnected! Cash Links and direct send to friends! ⚡️\n\n→ Check for and claim digital gift cash links here:\n\n[CLAIM CASH](https://www.ofidcrypt.com/cashlinks.html) (e𝕏PB, GIDDY, and other supported tokens)\n\nThis is your all-in-one hub for social, gaming, and wallet fun before diving deeper! Join communities, earn rewards, and enjoy family-friendly digital gifting.\n\n## For iPhone iOS Folks\n\nGet started quickly with a dedicated Solana wallet.\n\n**Phantom Wallet**\n\nGet your first digital wallet to store your tokens, including earned rewards!\n\n**1.**\n\nDownload [Phantom Wallet](https://www.ofidcrypt.com/explore/app-featured-phantom.html) - Need help setting up? Watch our tutorial videos online at the link above.\n\n**2.** [Experience Web3](https://www.ofidcrypt.com/explore.html) apps and get rewarded in e𝕏PB Bouncy Ball during active promotions - Fill your wallet!\n**3.** [Buy e𝕏PB](https://www.ofidcrypt.com/bouncyball.html#buy-expb) through merchant partner links by connecting your wallet.\n**4.**\n\nCheck out and join web3 themed [live events and contests](https://www.ofidcrypt.com/pages/livestream)\n\n**Learn More**:\n\nIf you are interested to learn more about e𝕏PB Bouncy Ball, check out this post:\n\n👉 [OFiDCrypt’s Token: What is e𝕏PB Bouncy Ball?](/new-ofid-bouncy-ball-epb)\n\n## 🌐 Return to Landing Page\n\n[OFiDCrypt.ca](https://www.ofidcrypt.ca) | Connect to Crypto via Community & Partners\n",
"sha": "s2"
}
};
const files = new Map(Object.entries(SEED));
let n = 0;
const blobs = new Map();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const savedAt = new Map();

export const demoApi = {
  async list() {
    await wait(200);
    const posts = sortPosts([...files].map(([slug, f]) => parsePost(f.text, slug)));
    return { branch: 'cloudflare-domains (practice copy)', posts: posts.map((p) => ({ slug: p.slug, title: p.meta.title, date: p.meta.date, time: p.meta.time || '', published: String(p.meta.published ?? 'true') !== 'false' })) };
  },
  async get(slug) {
    const f = files.get(slug);
    if (!f) throw new Error('No post at this address.');
    const p = parsePost(f.text, slug);
    return { slug, meta: p.meta, md: p.md, sha: f.sha };
  },
  async save(slug, meta, md, sha) {
    await wait(500);
    const f = files.get(slug);
    if (!sha && f) throw new Error('A post with this address already exists. Change the address.');
    const text = toMarkdown(meta, md);
    const p = parsePost(text, slug);
    const next = 'demo-' + ++n;
    files.set(slug, { text, sha: next });
    savedAt.set(slug, Date.now());
    return { sha: next, rev: rev(p), slug };
  },
  async preview(slug, meta, md) {
    // Pictures uploaded here are blob: addresses; swap them for stand-ins the page maker accepts, then back.
    const swap = new Map();
    const fake = (s) => s.replace(/blob:[^\s)"]+/g, (b) => { const k = `https://media.giddys.ca/ofidcrypt/blog/demo/${swap.size}.webp`; swap.set(k, b); return k; });
    const post = parsePost(toMarkdown({ ...meta, title: meta.title || 'Untitled post', description: meta.description || '(no description yet)', image: meta.image ? fake(meta.image) : undefined, thumb: undefined }, fake(md)), slug);
    const others = [...files].map(([s, f]) => parsePost(f.text, s)).filter((p) => String(p.meta.published ?? 'true') !== 'false');
    let html = preview(post, others);
    for (const [k, b] of swap) html = html.split(k).join(b);
    return html.replace(/(href|src)="\/(brands|liquidity)\//g, '$1="$2/').replace(/<script src="[^"]*"[^>]*><\/script>/g, '');
  },
  async live(slug) {
    const at = savedAt.get(slug) || 0;
    const f = files.get(slug);
    const p = f && parsePost(f.text, slug);
    if (Date.now() - at < 20000) return { status: 404, rev: null };
    return p && String(p.meta.published ?? 'true') !== 'false' ? { status: 200, rev: rev(p) } : { status: 404, rev: null };
  },
  async upload(blob, name, opts = {}, onProgress = () => {}) {
    for (let i = 1; i <= 5; i++) { await wait(120); onProgress(i / 5); }
    const url = URL.createObjectURL(blob);
    blobs.set(url, blob);
    return { url, key: url };
  },
};
