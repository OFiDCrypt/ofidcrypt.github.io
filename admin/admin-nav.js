// ================================================================
// admin/admin-nav.js
// The admin site's navigation, in the sites' Liquidity style (Tokin, Jan 2, 2027: "structure the admin panel more like a
// style website with similar style navigation"). One table, AREAS, lists every admin page once, grouped into six areas; this
// file draws from it:
//   1. the header's top nav (computers) and the menu button and menu sheet (phones), which liquidity/core.js then opens and closes
//   2. the lower nav (liquidity/tabs.css .tabs-labelled): Home, Shop, Players, Games, Content
//   3. the area in each page's crumb line ("Admin / Shop / Orders") and the page's related links under it
//   4. the admin home's areas and page cards (admin/index.html, #adminAreas), with the brand strips
//   5. the switch between the Giddy's admin (admin.giddys.ca) and the OFiDCrypt admin (admin.ofidcrypt.com)
// One admin/ folder serves both addresses (Tokin, Jan 2, 2027: "Build step 1"). A page tagged admin: 'giddys' or 'ofidcrypt'
// shows only on that admin; an untagged page shows on both. Each address draws only the areas that have its pages.
// Each page loads it right after its <header>, before liquidity/core.js, so the nav is there at first paint and core.js finds
// the menu. A page whose own bottom bar fills the lower nav's place (the blog editor's dock) sets data-admin-tabs="off" on <body>.
// Plain browser JS, no build step, no libraries. Sign-in and permissions are not touched here: every page stays behind
// Cloudflare Access and the server checks, as before. The one read is /admin/api/me, to show the switch only to someone whose
// role covers both admins.
// ================================================================
(function () {
  'use strict';

  // ---- 1. The areas and their pages ----
  // edge: the brand strip on the page's card. giddys = gold, ofid = purple, both = half each. real: uses real transactions.
  // admin: which admin shows the page ('giddys' or 'ofidcrypt'); left out, both do. An area's desc can differ per admin.
  // An area's name and desc can differ per admin (Shop on the Giddy's admin is Commerce on the OFiDCrypt admin). Sales tax is the one
  // page on both: the same tax numbers cover Giddy's shop and the Commerce stores.
  const AREAS = [
    { id: 'shop', name: { giddys: 'Shop', ofidcrypt: 'Commerce' }, desc: { giddys: 'Orders, refunds, GIDDY at checkout, cash links and sales tax.', ofidcrypt: 'Stores, store plans, Concierge requests and sales tax.' }, pages: [
      { path: '/orders', name: 'Orders and refunds', edge: 'giddys', admin: 'giddys', desc: 'The shop\u2019s orders by token or card, where each ships, card receipts and refunds.', related: [['/giddy', 'GIDDY at checkout'], ['/tax', 'Sales tax']] },
      { path: '/giddy', name: 'GIDDY at checkout', edge: 'giddys', admin: 'giddys', desc: 'GIDDY stays 1 CAD: its market price, the gap, the pause point and the order cap.', related: [['/orders', 'Orders']] },
      { path: '/cashlinks', name: 'Cash links', edge: 'giddys', admin: 'giddys', desc: 'Edit the gift cards on the cash links page.', related: [['https://giddys.ca/cashlinks', 'Cash links page']] },
      { path: '/stores', name: 'Stores', edge: 'ofid', admin: 'ofidcrypt', desc: 'Every business that opened a store: its stores, plan, seller terms and store email. Give a friend\u2019s store Plus or Pro free for a while.', related: [['/plans', 'Store plans']] },
      { path: '/plans', name: 'Store plans', edge: 'ofid', admin: 'ofidcrypt', desc: 'Commerce plans: each one\u2019s price, card fee, what it gives and Coming soon. Testers see Coming soon prices.', related: [['/stores', 'Stores'], ['https://www.ofidcrypt.com/pages/plans', 'Testers\u2019 plans page'], ['/testers', 'Tester list']] },
      { path: '/concierge', name: 'Concierge requests', edge: 'ofid', admin: 'ofidcrypt', desc: 'Items customers asked Concierge to sell: ask a question, send the offer or decline.', related: [['https://www.ofidcrypt.com/pages/concierge', 'Concierge page']] },
      { path: '/tax', name: 'Sales tax', edge: 'ofid', desc: 'GST or HST by province, BC PST and your tax numbers. Off until you switch it on. One page for both admins.', related: [['/orders', 'Orders']] }
    ] },
    { id: 'players', name: 'Players', desc: 'Every player across the apps, and the card gifts you send them.', pages: [
      { path: '/players', name: 'Players', edge: 'both', admin: 'giddys', desc: 'Every player: apps and sign-ins, last active, points, testers and flagged, with full IDs to copy and an export.', related: [['/testers', 'Testers']] },
      { path: '/gifts', name: 'Card gifts', edge: 'giddys', admin: 'giddys', desc: 'Give a player a card with a message. They collect it the next time they open the game.' }
    ] },
    { id: 'games', name: 'Games', desc: 'Cards and award wallets, Blinko\u2019s builder levels and Giddy\u2019s trivia.', pages: [
      { path: '/control', name: 'Cards and award wallets', edge: 'both', admin: 'giddys', desc: 'NFT cards per platform and award wallets, with a change log.' },
      { path: '/levels', name: 'Builder levels', edge: 'giddys', admin: 'giddys', desc: 'Levels testers sent from Blinko\u2019s world builder. Play one, then approve it or decline with a note.', related: [['https://blinko.giddys.ca/builder/', 'Builder'], ['/testing', 'Testing']] },
      { path: '/trivia', name: 'Trivia setup', edge: 'giddys', admin: 'giddys', desc: 'Quizzes, questions, points and Telegram sign-up for Giddy\u2019s trivia. Grok can draft a quiz.' }
    ] },
    { id: 'content', name: 'Content', desc: { giddys: 'The blog editor and the post ideas readers send.', ofidcrypt: 'The blog editor, the post ideas readers send and the newsletter.' }, pages: [
      { path: '/blog', name: 'Blog editor', edge: 'both', desc: 'Write, publish and edit OFiDCrypt and Giddy\u2019s posts, with pictures and videos. Drafts stay off the blog.', related: [['https://blog.ofidcrypt.com/', 'Blog']] },
      { path: '/suggestions', name: 'Blog suggestions', edge: 'ofid', desc: 'Post ideas from signed-in readers. Turn one into a draft, or decline with a note they see.', related: [['/blog', 'Blog editor'], ['https://blog.ofidcrypt.com/suggest', 'Suggest page']] },
      { path: '/newsletter', name: 'Newsletter', edge: 'ofid', admin: 'ofidcrypt', desc: 'Send yourself the test copy of the newsletter, to one address. Nothing goes to subscribers yet.' }
    ] },
    { id: 'testing', name: 'Testing', desc: 'Demo mode: testers, test wallets, the test shop and the test pages.', pages: [
      { path: '/testing', name: 'Testing', edge: 'both', admin: 'giddys', desc: 'Testers, test card drops, test token amounts, card series and NFT classes, with what\u2019s Demo and what\u2019s Live.' },
      { path: '/testers', name: 'Testers', edge: 'both', admin: 'giddys', desc: 'Who tests which app and Play track, their demo mode wallet and dates. Demo mode reads this list.', related: [['/players', 'Players'], ['/test-shop', 'Test shop']] },
      { path: '/test-shop', name: 'Test shop', edge: 'giddys', admin: 'giddys', desc: 'Switch the app\u2019s test shop on or off and edit its test products. Sandbox cards and devnet tokens only.', related: [['/orders', 'Orders']] },
      { path: '/test/swap', name: 'Swap testbed', edge: 'both', admin: 'giddys', real: true, desc: 'Prices, balances, swaps and redemptions against the live swap server.' },
      { path: '/test/redeem', name: 'Redeem test', edge: 'both', admin: 'giddys', real: true, desc: 'The old redeem page. It sends real redemptions.' }
    ] },
    { id: 'system', name: 'System', desc: 'Live status, the team and their roles, and the activity log.', pages: [
      { path: '/status', name: 'System status', edge: 'both', desc: 'A live check of every site, Cloudflare, Railway, Codemagic builds and the outside services.' },
      { path: '/team', name: 'Team and roles', edge: 'both', desc: 'Who can use these pages besides you, their role and which admin it covers.', related: [['/activity', 'Activity log']] },
      { path: '/activity', name: 'Activity log', edge: 'both', desc: 'Every change made here and every refused attempt: who, when and what. Nothing in it can be changed.', related: [['/team', 'Team and roles']] }
    ] }
  ];
  const TABS = ['shop', 'players', 'games', 'content'];   // the lower nav after Home (those this admin has); the rest are in the menu
  const SIGN_OUT = '/cdn-cgi/access/logout';

  // ---- The two admins: which one this address is, and its own areas ----
  const ADMINS = {
    giddys: { host: 'admin.giddys.ca', name: 'Giddy\u2019s admin', site: ['https://giddys.ca/', 'Giddy\u2019s site'] },
    ofidcrypt: { host: 'admin.ofidcrypt.com', name: 'OFiDCrypt admin', site: ['https://www.ofidcrypt.com/', 'OFiDCrypt site'] }
  };
  const ADMIN = location.hostname === ADMINS.ofidcrypt.host ? 'ofidcrypt' : 'giddys';
  const OTHER = ADMIN === 'giddys' ? 'ofidcrypt' : 'giddys';
  document.documentElement.dataset.admin = ADMIN;
  const onThisAdmin = p => !p.admin || p.admin === ADMIN;
  const forAdmin = v => (typeof v === 'string' ? v : v[ADMIN]);   // an area's name or desc on this admin
  const SHOWN = AREAS.map(a => ({ ...a, name: forAdmin(a.name), desc: forAdmin(a.desc), pages: a.pages.filter(onThisAdmin) }))
    .filter(a => a.pages.length);

  // ---- 2. Helpers ----
  const ICONS = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    shop: '<path d="M5 8h14l-1 12H6L5 8zm4 0a3 3 0 0 1 6 0"/>',
    players: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M16 4.5a3.5 3.5 0 0 1 0 7M21 20a6 6 0 0 0-4-5.6"/>',
    games: '<path d="M7 8h10a4 4 0 0 1 4 4.4l-.4 2.9a2.6 2.6 0 0 1-4.5 1.3L14.6 15H9.4l-1.5 1.6a2.6 2.6 0 0 1-4.5-1.3L3 12.4A4 4 0 0 1 7 8z"/><path d="M8 10.5v3M6.5 12h3"/>',
    content: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/>'
  };
  const el = (tag, attrs, text) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null && v !== false) n.setAttribute(k, v === true ? '' : v);
    if (text != null) n.textContent = text;
    return n;
  };
  const link = (href, text, attrs) => el('a', { href, ...(/^https?:/.test(href) ? { rel: 'noopener' } : {}), ...attrs }, text);
  const areaHref = id => '/#' + id;
  // A link to an admin page that lives on the other admin goes to that address; every other link stays as written.
  const PAGES = AREAS.flatMap(a => a.pages);
  const hrefFor = href => {
    const p = PAGES.find(x => x.path === href);
    return p && !onThisAdmin(p) ? 'https://' + ADMINS[OTHER].host + href : href;
  };
  const path = location.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/';
  const isHome = path === '/' || path === '/index';
  const here = (() => {
    for (const a of AREAS) for (const p of a.pages) if (p.path === path) return { area: a, page: p };
    return null;
  })();
  const currentArea = () => (here ? here.area.id : (isHome ? location.hash.slice(1) : '')) || '';

  // ---- 3. Header: top nav, menu button and menu sheet ----
  // The admin site keeps its own sign-in (Cloudflare Access), so the sites' account picture and Sign in row stay off (liquidity/core.js).
  document.documentElement.dataset.account = 'off';
  function drawHeader() {
    const header = document.querySelector('.header');
    const wrap = header && header.querySelector('.wrap');
    if (!wrap) return;
    let nav = wrap.querySelector('.nav');
    if (!nav) { nav = el('nav', { class: 'nav', 'aria-label': 'Main' }); wrap.appendChild(nav); }
    nav.replaceChildren(link('/', 'Home', { 'data-area': '' }), ...SHOWN.map(a => link(areaHref(a.id), a.name, { 'data-area': a.id })), link(SIGN_OUT, 'Sign out'));

    const tools = el('div', { class: 'tools' });
    const btn = el('button', { class: 'menu-btn', type: 'button', 'aria-label': 'Menu', 'aria-expanded': 'false', 'aria-controls': 'menu' });
    btn.appendChild(el('span'));
    tools.appendChild(btn);
    wrap.appendChild(tools);

    const sheet = el('nav', { class: 'sheet', id: 'menu', 'aria-label': 'Menu' });
    sheet.append(link('/', 'Home', { 'data-area': '' }), ...SHOWN.map(a => link(areaHref(a.id), a.name, { 'data-area': a.id })),
      link(...ADMINS[ADMIN].site), link(SIGN_OUT, 'Sign out'));
    header.after(sheet);
  }

  // ---- 4. Lower nav ----
  function drawTabs() {
    if (document.body.dataset.adminTabs === 'off') return;
    const tabs = el('nav', { class: 'tabs tabs-labelled admin-lowernav', 'aria-label': 'Areas' });
    const tab = (href, id, name) => {
      const a = link(href, null, { 'data-area': id, 'aria-label': name });
      a.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[id || 'home'] + '</svg>');
      a.appendChild(el('span', null, name));
      return a;
    };
    tabs.appendChild(tab('/', '', 'Home'));
    for (const a of SHOWN.filter(x => TABS.includes(x.id))) tabs.appendChild(tab(areaHref(a.id), a.id, a.name));
    document.body.appendChild(tabs);
  }

  // ---- 5. Which area is open: the nav, menu and lower nav mark it ----
  function markCurrent() {
    const cur = currentArea();
    document.querySelectorAll('[data-area]').forEach(a => {
      const on = a.dataset.area === cur && (cur !== '' || isHome);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }

  // ---- 6. A page's crumb line gets its area, and its related links go under it ----
  function drawCrumb() {
    if (!here) return;
    const crumb = document.querySelector('.admin-crumb');
    if (!crumb) return;
    crumb.replaceChildren(
      link('/', 'Admin'),
      document.createTextNode(' / '),
      link(areaHref(here.area.id), forAdmin(here.area.name)),
      document.createTextNode(' / ' + (document.querySelector('.admin-head h1')?.textContent || here.page.name)),
    );
    const related = [...(here.page.related || [])];
    if (!onThisAdmin(here.page)) related.unshift([here.page.path, 'Open in the ' + ADMINS[OTHER].name]);
    if (!related.length) return;
    const row = el('div', { class: 'admin-related', 'aria-label': 'Related' });
    for (const [href, text] of related) row.appendChild(link(hrefFor(href), text, { class: 'admin-navchip' }));
    crumb.after(row);
  }

  // ---- 7. The admin home: the areas, each with its page cards ----
  function drawHome() {
    const box = document.getElementById('adminAreas');
    if (!box) return;
    const jump = el('div', { class: 'admin-jump', 'aria-label': 'Areas' });
    for (const a of SHOWN) jump.appendChild(link(areaHref(a.id), a.name, { class: 'admin-navchip', 'data-area': a.id }));
    box.appendChild(jump);
    for (const a of SHOWN) {
      const sec = el('section', { class: 'admin-area', id: a.id, 'aria-labelledby': 'area-' + a.id });
      sec.append(el('h2', { id: 'area-' + a.id }, a.name), el('p', { class: 'admin-sub' }, a.desc));
      const list = el('div', { class: 'admin-list' });
      for (const p of a.pages) {
        const card = link(p.path, null, { class: 'edge-' + p.edge });
        const text = el('div');
        text.append(el('strong', null, p.name), el('span', null, p.desc));
        if (p.real) text.appendChild(el('em', { class: 'admin-real' }, 'Real transactions'));
        card.appendChild(text);
        list.appendChild(card);
      }
      sec.appendChild(list);
      box.appendChild(sec);
    }
  }

  // ---- 8. The switch to the other admin, for someone whose role covers both (owners, and staff with scope all) ----
  // It fades in at the end of the top nav and the menu once /admin/api/me answers, so nothing jumps.
  function drawSwitch() {
    fetch('/admin/api/me', { headers: { 'X-Admin-Me': '1' }, credentials: 'same-origin' })
      .then(r => (r.ok ? r.json() : null))
      .then(me => {
        if (!me || !(me.owner || me.scope === 'all')) return;
        const to = 'https://' + ADMINS[OTHER].host + '/';
        const nav = document.querySelector('.header .nav'), sheet = document.getElementById('menu');
        if (nav) nav.appendChild(link(to, ADMINS[OTHER].name, { class: 'admin-switch-link' }));
        if (sheet) sheet.insertBefore(link(to, ADMINS[OTHER].name, { class: 'admin-switch-link' }), sheet.lastElementChild);
      })
      .catch(() => {});
  }

  // The header and lower nav now (this file runs right after <header>); the crumb and the home's cards once the page is read.
  drawHeader();
  drawTabs();
  markCurrent();
  drawSwitch();
  document.addEventListener('DOMContentLoaded', () => {
    drawCrumb();
    if (isHome) {
      drawHome();
      window.addEventListener('hashchange', markCurrent);
      const open = location.hash && document.getElementById(location.hash.slice(1));   // /#shop from another page: drawn after load
      if (open) open.scrollIntoView();
    }
    markCurrent();
  });
  window.AdminNav = { AREAS, ADMIN, SHOWN };   // for tests and later pages (the Team and roles plan reads the same table)
})();
// End of admin/admin-nav.js
