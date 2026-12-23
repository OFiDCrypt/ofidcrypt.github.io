// The document viewers at www.ofidcrypt.com/docs/<name>: one page per PDF in docs/files, built from one template.
// Run `node docs/src/build.mjs` after changing anything here; cloudflare/footer.test.mjs fails if a page is out of
// date. Header and footer are the site's own (liquidity/core.css, brands/ofidcrypt/footer.mjs). Titles, dates and
// summaries match the docs' "White papers and documents" page (learn/content/resources/white-papers.md).
// Each page keeps its old address; the old-look pages (HTML5 UP) they replace had a partner ad strip and an
// inquiry form, which the rebuilt pages leave out, as the other rebuilt pages did.
import { footerHtml } from '../../brands/ofidcrypt/footer.mjs';

export const SITE = 'https://www.ofidcrypt.com';
export const LIST = 'https://docs.ofidcrypt.com/resources/white-papers';

// group: the docs page section it sits in (shown above the title). date: as the docs page gives it, or '' if unknown.
export const VIEWERS = [
  { page: 'whitepaperloop', group: 'White paper', title: 'White Paper: The Perfect Loop', date: 'May 12, 2026',
    summary: 'How the tokens work together so each purchase supports the next gift.',
    pdf: 'whitepaper-perfect-loop.pdf', download: 'OFiDCrypt_White_Paper_Perfect_Loop.pdf' },
  { page: 'thewhitepaper', group: 'White paper', title: 'THE White Paper', date: 'November 21, 2025',
    summary: "The flagship paper on OFiDCrypt's full vision: digital gifting, the tokens, Kinnected, MicroEconomies and the roadmap.",
    pdf: 'THEWHITEPaper-∞.pdf', download: 'OFiDCrypt_THE_White_Paper.pdf' },
  { page: 'whitepaper2', group: 'White paper', title: 'White Paper: MicroEconomies', date: 'June 5, 2025',
    summary: 'The MicroEconomy loyalty model and how shops, families and token holders take part.',
    pdf: 'doc-whitepaper-micro-v1-0-0.pdf', download: 'OFiDCrypt_White_Paper_MicroEconomies.pdf' },
  { page: 'whitepaper', group: 'White paper', title: 'White Paper: Founding', date: 'June 2, 2025',
    summary: "The original founding paper: OFiDCrypt's mission, its British Columbia roots and the problem it set out to solve.",
    pdf: 'doc-whitepaper-v2-0-0.pdf', download: 'OFiDCrypt_White_Paper_Founding.pdf' },
  { page: 'visastablecoins', group: 'White paper', title: 'VISA Stablecoins', date: 'November 27, 2025',
    summary: "A look at Visa's stablecoin strategy and what it means for CAD-priced tokens like GIDDY.",
    pdf: 'VISA_stablecoins-and-the-future-of-onchain-finance-2025-Visa-white-paper_5.22.25.pdf', download: 'VISA_Stablecoins_White_Paper.pdf' },
  { page: 'giddy-data', group: 'Token details', title: 'GIDDY Stablecoin: Overview and Technical Details', date: 'October 18, 2025',
    summary: "Version 1.0 of GIDDY's technical sheet: the token standard (Solana Token-2022), how GIDDY works as the stable token beside e𝕏PB, and its basic details.",
    pdf: 'tds_token-data_giddy.pdf', download: 'GIDDY_Token_Data_Sheet.pdf' },
  { page: 'pa1', group: 'Partners and news', title: 'Partnership Announcement: DOBBY', date: 'June 7, 2025',
    summary: "$DOBBY and OFiDCrypt's liquidity-focused partnership for MicroEconomies.",
    pdf: 'pa-partner-dobby.pdf', download: 'OFiDCrypt_Partnership_DOBBY.pdf' },
  { page: 'pressrelease1', group: 'Partners and news', title: 'Press Release: Platinum Crypto', date: 'September 17, 2025',
    summary: "Giddy's press release, shared through Platinum Crypto.",
    pdf: 'pr-ofidcrypt-giddys_family-safe-produts_bouncy-ball_microeconomies_edition_396.pdf', download: 'OFiDCrypt_Press_Release.pdf' },
  { page: 'kin-proposal', group: 'Partners and news', title: 'The Original Kin Proposal', date: '',
    summary: 'The original proposal for supporting Kin with OFiDCrypt and the OFiD token.',
    pdf: 'Kin-Proposal_Supporting-Kin-with-OFiDCrypt-and-OFiD-Token.pdf', download: 'OFiDCrypt_Kin_Proposal.pdf' },
];

const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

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
    @media (min-width: 900px) { .viewer-hero { padding-block: 72px 16px; } }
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
          <a class="btn" href="${pdf}" target="_blank" rel="noopener">Open in a new tab</a>
          <a class="btn" href="${LIST}">All documents</a>
        </div>
      </div>
    </section>
    <section class="section">
      <div class="wrap viewer">
        <div class="card viewer-frame"><iframe src="${pdf}" title="${esc(v.title)} (PDF)" loading="lazy"></iframe></div>
        <p class="note">If the paper doesn't show here, as on some phones, use Download the PDF or Open in a new tab.</p>
      </div>
    </section>
  </main>

  ${footerHtml('ofidcrypt', { current: url })}

  <script src="/liquidity/core.js"></script>
</body>
</html>
`;
}
