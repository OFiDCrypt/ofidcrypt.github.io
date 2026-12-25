// The document viewers at www.ofidcrypt.com/docs/<name>: one page per PDF in docs/files, built from one template.
// Run `node docs/src/build.mjs` after changing anything here; cloudflare/footer.test.mjs fails if a page is out of
// date. Header and footer are the site's own (liquidity/core.css, brands/ofidcrypt/footer.mjs). Titles, dates and
// summaries match the docs' "White papers and documents" page (learn/content/resources/white-papers.md).
// Each page keeps its old address; the old-look pages (HTML5 UP) they replace had a partner ad strip and an
// inquiry form, which the rebuilt pages leave out, as the other rebuilt pages did.
// text: true shows the paper's full text from docs/src/text/<page>.txt (docs/src/doctext.mjs) instead of a PDF
// preview, which many phones (Android included) can't show. note: one line under the text, in our own words.
import { readFileSync } from 'node:fs';
import { footerHtml } from '../../brands/ofidcrypt/footer.mjs';
import { docText } from './doctext.mjs';

export const SITE = 'https://www.ofidcrypt.com';
export const LIST = 'https://docs.ofidcrypt.com/resources/white-papers';

// group: the docs page section it sits in (shown above the title). date: as the docs page gives it, or '' if unknown.
export const VIEWERS = [
  { page: 'whitepaperloop', text: true, group: 'White paper', title: 'White Paper: The Perfect Loop', date: 'May 12, 2026',
    summary: 'How the tokens work together so each purchase supports the next gift.',
    pdf: 'whitepaper-perfect-loop.pdf', download: 'OFiDCrypt_White_Paper_Perfect_Loop.pdf' },
  { page: 'thewhitepaper', text: true, group: 'White paper', title: 'THE White Paper', date: 'November 21, 2025',
    summary: "The flagship paper on OFiDCrypt's full vision: digital gifting, the tokens, Kinnected, MicroEconomies and the roadmap.",
    pdf: 'THEWHITEPaper-∞.pdf', download: 'OFiDCrypt_THE_White_Paper.pdf' },
  { page: 'whitepaper2', text: true, group: 'White paper', title: 'White Paper: MicroEconomies', date: 'June 5, 2025',
    summary: 'The MicroEconomy loyalty model and how shops, families and token holders take part.',
    pdf: 'doc-whitepaper-micro-v1-0-0.pdf', download: 'OFiDCrypt_White_Paper_MicroEconomies.pdf' },
  { page: 'whitepaper', text: true, group: 'White paper', title: 'White Paper: Founding', date: 'June 2, 2025',
    summary: "The original founding paper: OFiDCrypt's mission, its British Columbia roots and the problem it set out to solve.",
    pdf: 'doc-whitepaper-v2-0-0.pdf', download: 'OFiDCrypt_White_Paper_Founding.pdf' },
  { page: 'visastablecoins', group: 'White paper', title: 'VISA Stablecoins', date: 'November 27, 2025',
    summary: "A look at Visa's stablecoin strategy and what it means for CAD-priced tokens like GIDDY.",
    pdf: 'VISA_stablecoins-and-the-future-of-onchain-finance-2025-Visa-white-paper_5.22.25.pdf', download: 'VISA_Stablecoins_White_Paper.pdf' },
  { page: 'giddy-data', text: true, group: 'Token details', title: 'GIDDY Stablecoin: Overview and Technical Details', date: 'October 18, 2025',
    summary: "Version 1.0 of GIDDY's technical sheet: the token standard (Solana Token-2022), how GIDDY works as the stable token beside e𝕏PB, and its basic details.",
    pdf: 'tds_token-data_giddy.pdf', download: 'GIDDY_Token_Data_Sheet.pdf' },
  { page: 'pa1', text: true, group: 'Partners and news', title: 'Partnership Announcement: DOBBY', date: 'June 7, 2025',
    summary: "$DOBBY and OFiDCrypt's liquidity-focused partnership for MicroEconomies.",
    pdf: 'pa-partner-dobby.pdf', download: 'OFiDCrypt_Partnership_DOBBY.pdf' },
  { page: 'pressrelease1', text: true,
    note: "This is Giddy's press release from page 12 of Cryptonaire Weekly's 396th edition. The full 32-page edition is in the PDF.", group: 'Partners and news', title: 'Press Release: Platinum Crypto', date: 'September 17, 2025',
    summary: "Giddy's press release, shared through Platinum Crypto.",
    pdf: 'pr-ofidcrypt-giddys_family-safe-produts_bouncy-ball_microeconomies_edition_396.pdf', download: 'OFiDCrypt_Press_Release.pdf' },
  { page: 'kin-proposal', text: true, group: 'Partners and news', title: 'The Original Kin Proposal', date: '',
    summary: 'The original proposal for supporting Kin with OFiDCrypt and the OFiD token.',
    pdf: 'Kin-Proposal_Supporting-Kin-with-OFiDCrypt-and-OFiD-Token.pdf', download: 'OFiDCrypt_Kin_Proposal.pdf' },
];

const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The paper itself: its full text where there is one (with section chips), otherwise the PDF preview.
function bodyHtml(v, pdf) {
  if (!v.text) {
    return `        <div class="card viewer-frame"><iframe src="${pdf}" title="${esc(v.title)} (PDF)" loading="lazy"></iframe></div>
        <p class="note">If the paper doesn't show here, as on some phones, use Download the PDF or Open in a new tab.</p>`;
  }
  const { html, toc } = docText(readFileSync(new URL(`text/${v.page}.txt`, import.meta.url), 'utf8'));
  const chips = toc.length > 2
    ? `        <nav class="toc" aria-label="Sections">\n${toc.map((t) => `          <a href="#${t.id}">${esc(t.title)}</a>`).join('\n')}\n        </nav>\n`
    : '';
  const note = v.note ? `\n        <p class="note">${esc(v.note)}</p>` : '';
  return `${chips}        <article class="card doc">\n${html}\n        </article>${note}`;
}

export function viewerHtml(v) {
  const url = `${SITE}/docs/${v.page}`;
  const pdf = `/docs/files/${encodeURIComponent(v.pdf)}`;
  const title = `${v.title} | OFiDCrypt`;
  const desc = v.summary;
  return `<!DOCTYPE html>
<html lang="en-CA">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <meta name="theme-color" content="#0b0616">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="OFiDCrypt">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE}/brands/ofidcrypt/media/ofidcrypt-share.png">
  <meta property="og:locale" content="en_CA">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="icon" href="/favicon.png">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
  <link rel="stylesheet" href="/brands/ofidcrypt/brand.css">
  <link rel="stylesheet" href="/liquidity/core.css">
  <style>
    /* Document viewer pages only (docs/src/viewers.mjs). Colours come from the brand pack. */
    .viewer { max-width: 960px; margin-inline: auto; }
    .viewer-hero { padding-block: 40px 8px; }
    .viewer-hero h1 { font-size: clamp(30px, 7vw, 48px); }
    .viewer-hero .meta { color: var(--ink-muted); margin-top: 10px; font-size: 15px; }
    .viewer-hero .lede { color: var(--ink-soft); margin-top: 12px; max-width: 680px; }
    .viewer-hero .actions { margin-top: 20px; }
    .viewer-frame { padding: 0; overflow: hidden; display: block; }
    .viewer-frame iframe { display: block; width: 100%; height: min(82vh, 1100px); border: 0; background: var(--surface); }
    .viewer .note { margin-top: 12px; }
    .toc { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
    .toc a {
      font-size: 14px; color: var(--ink-soft); text-decoration: none; padding: 7px 12px; min-height: 36px;
      display: inline-flex; align-items: center; border-radius: 999px; border: 1px solid var(--line); background: var(--surface);
    }
    .toc a:hover { color: var(--ink); border-color: var(--brand); }
    .doc { display: block; padding: 22px 18px; max-width: 800px; margin-inline: auto; overflow-wrap: anywhere; }
    .doc > * + * { margin-top: 14px; }
    .doc p, .doc li, .doc td { color: var(--ink-soft); }
    .doc strong, .doc th { color: var(--ink); }
    .doc h2 { font-size: clamp(21px, 4.6vw, 26px); margin-top: 34px; padding-top: 22px; border-top: 1px solid var(--line); scroll-margin-top: 80px; }
    .doc h3 { font-size: 18px; margin-top: 24px; scroll-margin-top: 80px; }
    .doc ul, .doc ol { margin: 0; padding-left: 22px; display: grid; gap: 8px; }
    .doc li::marker { color: var(--accent); }
    .doc .doc-title { font-size: clamp(22px, 5vw, 30px); font-weight: 700; color: var(--ink); line-height: 1.2; }
    .doc .doc-subtitle { font-size: 18px; color: var(--ink); margin-top: 6px; }
    .doc .doc-meta { font-size: 14px; color: var(--ink-muted); margin-top: 4px; }
    .doc .doc-small { font-size: 13px; color: var(--ink-muted); }
    .doc .doc-callout { padding: 12px 14px; border-left: 3px solid var(--accent); border-radius: 8px; background: var(--surface); }
    .doc-figure { margin-inline: 0; text-align: center; }
    .doc-figure img { display: inline-block; max-width: 100%; height: auto; border-radius: 12px; }
    .doc-figure figcaption { font-size: 13px; color: var(--ink-muted); margin-top: 6px; }
    .doc-table { overflow-x: auto; border: 1px solid var(--line); border-radius: 12px; }
    .doc-table table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .doc-table th, .doc-table td { padding: 9px 10px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--line); overflow-wrap: break-word; min-width: 6em; }
    .doc-table tr:last-child td { border-bottom: 0; }
    .doc-table th { background: var(--surface); }
    .doc-code { overflow-x: auto; padding: 12px; border-radius: 10px; background: var(--surface); font-size: 12px; line-height: 1.5; white-space: pre; }
    .doc-sig { margin-top: 28px; padding-top: 16px; border-top: 1px solid var(--line); }
    .doc-sig > * + * { margin-top: 2px; }
    .doc-sig .doc-sig-name { font-size: 18px; font-weight: 700; color: var(--ink); }
    .doc-sig .doc-sig-role { color: var(--accent); font-weight: 600; }
    .doc-sig .doc-sig-place { color: var(--ink-muted); font-size: 14px; }
    .doc-sig dl { display: grid; grid-template-columns: max-content 1fr; gap: 4px 12px; margin: 10px 0 0; font-size: 14px; }
    .doc-sig dt { color: var(--ink-muted); font-weight: 600; }
    .doc-sig dd { margin: 0; color: var(--ink-soft); }
    @media (min-width: 900px) { .viewer-hero { padding-block: 72px 16px; } .doc { padding: 40px 48px; } }
  </style>
</head>
<body>
  <header class="header">
    <div class="wrap">
      <a class="brand" href="${SITE}/" aria-label="OFiDCrypt home">
        <img src="/brands/ofidcrypt/media/ofidcrypt-logo.webp" alt="" width="36" height="36">
        OFiDCrypt
      </a>
      <nav class="nav" aria-label="Main">
        <a href="${SITE}/">Home</a>
        <a href="${SITE}/pages/about">About</a>
        <a href="${LIST}">White papers</a>
        <a href="https://giddys.ca/">Giddy's</a>
      </nav>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu" aria-label="Menu"><span></span></button>
    </div>
  </header>
  <nav class="sheet" id="menu" aria-label="Menu">
    <a href="${SITE}/">OFiDCrypt home</a>
    <a href="${SITE}/pages/about">About OFiDCrypt</a>
    <a href="${LIST}">All white papers and documents</a>
    <a href="https://giddys.ca/">Giddy's</a>
    <a href="${pdf}" download="${esc(v.download)}">Download this PDF</a>
  </nav>

  <main id="top">
    <section class="viewer-hero">
      <div class="wrap viewer">
        <p class="eyebrow">${esc(v.group)}</p>
        <h1>${esc(v.title)}</h1>
${v.date ? `        <p class="meta">Published ${esc(v.date)}</p>\n` : ''}        <p class="lede">${esc(v.summary)}</p>
        <div class="actions">
          <a class="btn btn-primary" href="${pdf}" download="${esc(v.download)}">Download the PDF</a>
${v.text ? '' : `          <a class="btn" href="${pdf}" target="_blank" rel="noopener">Open in a new tab</a>\n`}          <a class="btn" href="${LIST}">All documents</a>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap viewer">
${bodyHtml(v, pdf)}
      </div>
    </section>
  </main>

  ${footerHtml('ofidcrypt', { current: url })}

  <script src="/liquidity/core.js"></script>
</body>
</html>
`;
}
