// The blog editor at admin.giddys.ca/blog (admin/blog.html). Write a post, add pictures and videos, preview it in
// the real blog look and publish it to the OFiDCrypt blog. Talks to functions/admin/api/blog (behind Cloudflare
// Access). start(api) takes the server calls as an object, so the same editor can run on a stand-in for testing.
//
// Pictures are shrunk in the browser to WebP (1600 px, plus a 640 px copy for post cards). Videos are re-encoded
// in the browser to MP4 (H.264, at most 1280 px, about 2.5 Mbit/s) with Mediabunny when the phone can, and get a
// cover picture, so the post loads only the cover until someone presses play.
//
// Drafts (Jan 1, 2027): a new draft waits in the points engine, off the public repo, until it is approved. The list opens on
// Waiting when something waits; a held draft opens with a review box (where it came from, the last note, Send back), and the bar's
// main button is Approve and publish. The list's views, search and brand filter are in admin/blog-list.js.

import { shareCard } from './share-card.js';
import { VIEWS, pick, counts, edgeOf, firstView, stateLine } from './blog-list.js';

const $ = (sel, el = document) => el.querySelector(sel);
const MAX_UPLOAD = 95 * 1024 * 1024;
// The post's brand choice for the form, from its "brands" line (same rule as blog/src/render.mjs brandsOf: no line = OFiDCrypt)
const brandChoice = (meta) => {
  const ids = String(meta.brands || '').toLowerCase().split(',').map((s) => s.trim());
  return ids.includes('giddys') ? (ids.includes('ofidcrypt') ? 'giddys, ofidcrypt' : 'giddys') : 'ofidcrypt';
};

// ---------- server calls ----------
export function serverApi(base = '/admin/api/blog') {
  const call = async (path, init = {}) => {
    const res = await fetch(base + path, { credentials: 'same-origin', ...init, headers: { 'X-Blog-Editor': '1', ...(init.body && typeof init.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...(init.headers || {}) } });
    const type = res.headers.get('Content-Type') || '';
    const data = type.includes('json') ? await res.json().catch(() => ({})) : await res.text();
    if (!res.ok) throw new Error((data && data.error) || `The server answered ${res.status}.`);
    return data;
  };
  return {
    list: () => call('/posts'),
    get: (slug, held = false) => call(`/posts/${slug}${held ? '?held=1' : ''}`),
    approve: (slug) => call(`/drafts/${slug}/approve`, { method: 'POST', body: '{}' }),
    sendBack: (slug, note) => call(`/drafts/${slug}/send-back`, { method: 'POST', body: JSON.stringify({ note }) }),
    drop: (slug) => call(`/drafts/${slug}`, { method: 'DELETE' }),
    save: (slug, meta, md, sha) => call(`/posts/${slug}`, { method: 'PUT', body: JSON.stringify({ meta, md, sha: sha || null }) }),
    preview: (slug, meta, md) => call('/preview', { method: 'POST', body: JSON.stringify({ slug, meta, md }) }),
    live: (slug) => call(`/live/${slug}`),
    upload: (blob, name, opts = {}, onProgress = () => {}) => new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', base + '/media');
      xhr.setRequestHeader('X-Blog-Editor', '1');
      xhr.setRequestHeader('X-File-Name', name);
      xhr.setRequestHeader('Content-Type', blob.type);
      if (opts.baseKey) { xhr.setRequestHeader('X-Variant', 'sm'); xhr.setRequestHeader('X-Base-Key', opts.baseKey); }
      xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve(data); else reject(new Error(data.error || `The upload failed (${xhr.status}).`));
      };
      xhr.onerror = () => reject(new Error('The upload stopped. Check the connection and try again.'));
      xhr.send(blob);
    }),
  };
}

// ---------- small helpers ----------
const pad = (n) => String(n).padStart(2, '0');
export function slugify(text) {
  return String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
}
export function plain(md) {
  return String(md).replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\\([*`\[\]\\])/g, '$1').replace(/\*\*|~~|`|\*/g, '').replace(/^\s*(#+|>|[-*•]|\d+[.)])\s*/gm, '').replace(/\s+/g, ' ').trim();
}
export function autoDescription(md) {
  const t = plain(md);
  if (t.length <= 160) return t;
  const cut = t.slice(0, 157);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 120)).replace(/[\s,.;:!?-]+$/, '') + '…';
}
export function zoneOf(date) {
  const off = -date.getTimezoneOffset();
  const zone = `${off < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(off) / 60))}:${pad(Math.abs(off) % 60)}`;
  let name = '';
  try { name = new Intl.DateTimeFormat('en-US', { timeZoneName: 'short' }).formatToParts(date).find((p) => p.type === 'timeZoneName')?.value || ''; } catch { /* no name */ }
  return { zone, zonename: /^[A-Z]{2,5}$/.test(name) ? name : '' };
}
const smOf = (url) => url.replace(/\.(\w+)$/, '-sm.$1');
const ourMedia = (url) => /^https:\/\/[^/]+\/ofidcrypt\/blog\/\d{4}\/\d{2}\/[0-9a-f]{10}-[a-z0-9-]+\.(webp|jpg|png)$/.test(url) || /^blob:/.test(url);
// The first picture (or video cover) in the text, for the post card when no cover picture is set.
export function firstPicture(md) {
  for (const m of String(md).matchAll(/^!\[[^\]]*\]\((\S+?)(?:\s+"([^"]*)")?\)\s*$/gm)) {
    const pic = /\.(mp4|webm|mov|m4v)$/i.test(m[1]) ? m[2] : m[1];
    if (pic && ourMedia(pic)) return pic;
  }
  return '';
}

// ---------- pictures and videos ----------
async function toBlob(canvas, type, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
async function encodeCanvas(canvas) {
  let blob = await toBlob(canvas, 'image/webp', 0.82);
  if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.85); // Safari can't make WebP
  return blob;
}
function drawScaled(source, w, h, max) {
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}
// A picture as two files: about 1600 px for the post, 640 px for the card.
export async function shrinkPicture(file) {
  if (file.type === 'image/gif') {
    if (file.size > 15 * 1024 * 1024) throw new Error('That GIF is too big (15 MB at most).');
    return { full: file, small: null };
  }
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error("This picture can't be read here. Try a JPEG, PNG or WebP picture."); }
  const full = await encodeCanvas(drawScaled(bmp, bmp.width, bmp.height, 1600));
  const small = await encodeCanvas(drawScaled(bmp, bmp.width, bmp.height, 640));
  bmp.close?.();
  return { full, small };
}

// A cover picture cropped to 16:9. Shows the picture in a 16:9 frame: drag to move it, the slider zooms in.
// Gives three files: 1600 x 900 for the post, 640 x 360 for the card, and the 1200 x 630 JPEG share card
// (admin/share-card.js) shown when the post's link is shared (null if this browser can't make it).
export async function cropCover(file, root = document) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw new Error("This picture can't be read here. Try a JPEG, PNG or WebP picture."); }
  const box = root.getElementById('crop');
  const canvas = root.getElementById('crop-canvas');
  const zoomIn = root.getElementById('crop-zoom');
  const ctx = canvas.getContext('2d');
  const bw = bmp.width; const bh = bmp.height;
  let zoom = 1; let cx = bw / 2; let cy = bh / 2;
  // The part of the picture inside the frame, in the picture's own pixels.
  const rect = () => {
    const base = Math.min(bw, bh * 16 / 9); // widest 16:9 piece that fits
    const sw = base / zoom; const sh = sw * 9 / 16;
    const x = Math.min(Math.max(cx - sw / 2, 0), bw - sw); const y = Math.min(Math.max(cy - sh / 2, 0), bh - sh);
    cx = x + sw / 2; cy = y + sh / 2;
    return { x, y, sw, sh };
  };
  const draw = () => {
    const w = Math.round(canvas.clientWidth * (window.devicePixelRatio || 1)) || 800;
    canvas.width = w; canvas.height = Math.round(w * 9 / 16);
    const r = rect();
    ctx.drawImage(bmp, r.x, r.y, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
  };
  zoomIn.value = '1';
  box.hidden = false;
  draw();
  let drag = null;
  canvas.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture?.(e.pointerId); };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const per = rect().sw / canvas.clientWidth; // picture pixels per screen pixel
    cx -= (e.clientX - drag.x) * per; cy -= (e.clientY - drag.y) * per;
    drag = { x: e.clientX, y: e.clientY };
    draw();
  };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  zoomIn.oninput = () => { zoom = Number(zoomIn.value) || 1; draw(); };
  const ok = await new Promise((resolve) => {
    root.getElementById('crop-ok').onclick = () => resolve(true);
    root.getElementById('crop-cancel').onclick = () => resolve(false);
  });
  box.hidden = true;
  if (!ok) { bmp.close?.(); return null; }
  const r = rect();
  const out = async (w, h) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    // Never blow a small picture up past its own size.
    const scale = Math.min(1, r.sw / w);
    if (scale < 1) { c.width = Math.round(r.sw); c.height = Math.round(r.sh); }
    x.drawImage(bmp, r.x, r.y, r.sw, r.sh, 0, 0, c.width, c.height);
    return encodeCanvas(c);
  };
  const full = await out(1600, 900);
  const small = await out(640, 360);
  const share = await shareCard(bmp, r).catch(() => null);
  bmp.close?.();
  return { full, small, share };
}

// A cover picture from about a quarter second into the video (or a quarter of the way in, for short clips).
async function videoCover(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('no frame')); setTimeout(() => no(new Error('slow')), 15000); });
    const at = Math.min(1, (v.duration || 4) / 4);
    await new Promise((ok) => { v.onseeked = ok; v.currentTime = at; setTimeout(ok, 4000); });
    if (!v.videoWidth) return null;
    const full = await encodeCanvas(drawScaled(v, v.videoWidth, v.videoHeight, 1600));
    const small = await encodeCanvas(drawScaled(v, v.videoWidth, v.videoHeight, 640));
    return { full, small };
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

// Re-encodes a video to a smaller MP4 when the browser can. Returns { blob, note }.
export async function shrinkVideo(file, onProgress = () => {}, loadLib = () => import('./vendor/mediabunny-1.66.8.min.js')) {
  const keep = (note) => {
    if (file.size > MAX_UPLOAD) throw new Error(`${note} The video is too big to upload as it is (95 MB at most). Try a shorter clip.`);
    return { blob: file, note };
  };
  if (typeof VideoEncoder === 'undefined') return keep("This browser can't shrink videos, so it goes up as it is.");
  let MB;
  try { MB = await loadLib(); } catch { return keep("The video tool didn't load, so it goes up as it is."); }
  try {
    const input = new MB.Input({ source: new MB.BlobSource(file), formats: MB.ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('That file has no video in it.');
    const w = track.displayWidth; const h = track.displayHeight;
    const scale = Math.min(1, 1280 / Math.max(w, h));
    const even = (x) => Math.max(2, Math.round(x / 2) * 2);
    const width = even(w * scale); const height = even(h * scale);
    if (!(await MB.canEncodeVideo('avc', { width, height }))) return keep("This browser can't make MP4 videos, so it goes up as it is.");
    const output = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new MB.BufferTarget() });
    const conversion = await MB.Conversion.init({
      input, output, showWarnings: false,
      video: { width, height, fit: 'contain', codec: 'avc', bitrate: 2_500_000, forceTranscode: true },
      audio: { codec: 'aac', bitrate: 128_000 },
    });
    if (!conversion.isValid) return keep("This video can't be shrunk here, so it goes up as it is.");
    const lostSound = conversion.discardedTracks.some((d) => d.track.type === 'audio');
    conversion.onProgress = (p) => onProgress(p);
    await conversion.execute();
    const blob = new Blob([output.target.buffer], { type: 'video/mp4' });
    if (lostSound) {
      if (file.size <= MAX_UPLOAD) return { blob: file, note: "This browser couldn't keep the sound in a smaller copy, so the video goes up as it is." };
      return { blob, note: "This browser couldn't keep the sound, so the video has none. Try from another phone or computer to keep it." };
    }
    if (blob.size >= file.size && file.size <= MAX_UPLOAD && /mp4/.test(file.type)) return { blob: file, note: '' };
    if (blob.size > MAX_UPLOAD) throw new Error('Even shrunk, the video is too big (95 MB at most). Try a shorter clip.');
    return { blob, note: '' };
  } catch (err) {
    if (/no video|too big/.test(err.message)) throw err;
    return keep("This video can't be shrunk here, so it goes up as it is.");
  }
}

// A small dialog in the page (the browser's own prompt and confirm are clumsy on phones and blocked in some frames).
function makeAsk(root) {
  const box = root.getElementById('ask');
  const form = box.querySelector('form');
  const title = box.querySelector('[data-ask-title]');
  const text = box.querySelector('[data-ask-text]');
  const fields = box.querySelector('[data-ask-fields]');
  const ok = box.querySelector('[data-ask-ok]');
  const cancel = box.querySelector('[data-ask-cancel]');
  return ({ heading, body = '', inputs = [], yes = 'OK', no = 'Cancel' }) => new Promise((resolve) => {
    title.textContent = heading;
    text.textContent = body; text.hidden = !body;
    fields.innerHTML = '';
    for (const f of inputs) {
      const label = document.createElement('label');
      label.className = 'field';
      const span = document.createElement('span'); span.textContent = f.label;
      const input = document.createElement('input');
      input.name = f.name; input.type = f.type || 'text'; input.value = f.value || ''; input.placeholder = f.placeholder || '';
      input.autocomplete = 'off'; if (f.type === 'url') input.autocapitalize = 'off';
      label.append(span, input); fields.append(label);
    }
    ok.textContent = yes; cancel.textContent = no;
    box.hidden = false;
    (fields.querySelector('input') || ok).focus();
    const done = (value) => { box.hidden = true; form.onsubmit = null; cancel.onclick = null; resolve(value); };
    form.onsubmit = (e) => { e.preventDefault(); done(Object.fromEntries(inputs.map((f) => [f.name, form.elements[f.name].value.trim()]))); };
    cancel.onclick = () => done(null);
  });
}

// ---------- the editor ----------
export function start(api, root = document) {
  const el = (id) => root.getElementById ? root.getElementById(id) : $(`#${id}`, root);
  const ui = {
    listView: el('list-view'), editView: el('edit-view'), list: el('post-list'), listNote: el('list-note'),
    title: el('f-title'), slug: el('f-slug'), slugNote: el('slug-note'), date: el('f-date'), time: el('f-time'), zone: el('zone-note'),
    desc: el('f-desc'), brands: el('f-brands'), tags: el('f-tags'), bannerField: el('banner-field'), banners: el('f-banners'), body: el('f-body'), cover: el('cover'), coverImg: el('cover-img'), coverAdd: el('cover-add'), coverRemove: el('cover-remove'),
    publish: el('b-publish'), unpublish: el('b-unpublish'), draft: el('b-draft'), previewBtn: el('b-preview'), back: el('b-back'), status: el('status'), state: el('post-state'),
    progress: el('progress'), progressBar: el('progress-bar'), progressText: el('progress-text'),
    file: el('file-input'), sheet: el('preview'), frame: el('preview-frame'), closePreview: el('b-close-preview'),
    dock: el('dock'), drawer: el('drawer'), scrim: el('scrim'), drawerState: el('drawer-state'), view: el('b-view'),
    search: el('list-search'), brandChips: el('brand-chips'), viewChips: el('view-chips'), drop: el('b-drop'),
    review: el('review'), reviewTitle: el('review-title'), reviewFrom: el('review-from'), reviewNote: el('review-note'), reviewText: el('review-text'), sendBack: el('b-send-back'),
  };
  const ask = makeAsk(root);
  let post = null; // { slug, sha, meta, published, held, review, note, source, slugTouched }
  let posts = [];   // the list from the server
  const listState = { view: null, brand: 'all', q: '' };
  // Pages that can show a post as their top banner, and which post each shows now (from the server's list: blog/src/banners.mjs)
  let bannerPages = [];
  let bannerNow = {};
  let busy = false;
  let pollTimer = null;

  const say = (text, kind = '') => { ui.status.textContent = text; ui.status.dataset.kind = kind; };
  const showProgress = (text, frac) => {
    ui.progress.hidden = text == null;
    if (text == null) return;
    ui.progressText.textContent = text;
    ui.progressBar.style.width = `${Math.round((frac || 0) * 100)}%`;
  };
  const draftKey = () => `blog-editor-draft:${post?.sha || post?.held ? post.slug : 'new'}`;

  // ----- list -----
  async function showList() {
    clearInterval(pollTimer);
    ui.editView.hidden = true; ui.listView.hidden = false;
    ui.list.innerHTML = '';
    ui.listNote.textContent = 'Loading posts…';
    try {
      const { posts: all, branch, bannerPages: pages, banners, heldError } = await api.list();
      posts = all;
      bannerPages = Array.isArray(pages) ? pages : [];
      bannerNow = banners || {};
      if (!listState.view) listState.view = firstView(posts);
      const waiting = posts.filter(VIEWS[0].test).length;
      ui.listNote.textContent = `${posts.length} posts: ${waiting} waiting for approval, ${posts.filter((p) => !p.published).length - waiting} other drafts. Drafts wait off the blog and off the public repo until you approve them; publishing saves to the ${branch} branch.`
        + (heldError ? ` The waiting drafts couldn't be loaded just now (${heldError}).` : '');
      drawList();
    } catch (err) { ui.listNote.textContent = err.message; }
  }
  // Draws the view chips (with their numbers) and the rows the view, brand and search pick.
  function drawList() {
    if (ui.viewChips) {
      const n = counts(posts, listState);
      ui.viewChips.innerHTML = '';
      for (const v of VIEWS) {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.view = v.id;
        b.textContent = v.id === 'all' ? v.label : `${v.label} ${n[v.id]}`;
        b.setAttribute('aria-pressed', String(listState.view === v.id));
        b.onclick = () => { listState.view = v.id; drawList(); };
        ui.viewChips.append(b);
      }
    }
    for (const b of ui.brandChips ? ui.brandChips.querySelectorAll('button') : []) b.setAttribute('aria-pressed', String(b.dataset.brand === listState.brand));
    ui.list.innerHTML = '';
    const shown = pick(posts, listState);
    if (!shown.length) {
      const none = document.createElement('p');
      none.className = 'muted';
      none.textContent = listState.q ? 'No posts match that search.' : listState.view === 'waiting' ? 'No drafts waiting for approval.' : 'Nothing here yet.';
      ui.list.append(none);
    }
    for (const p of shown) {
      const a = document.createElement('button');
      a.type = 'button'; a.className = `post-row edge-${edgeOf(p)}`;
      a.innerHTML = '<span class="row-top"><span class="row-title"></span></span><span class="row-meta"></span>';
      a.querySelector('.row-title').textContent = p.title;
      const line = stateLine(p);
      a.querySelector('.row-meta').textContent = `${p.date ? showDay(p.date) : 'No date'}${p.time ? ' · ' + p.time : ''}${line ? ' · ' + line : ''}`;
      if (p.held) {
        const tag = document.createElement('span');
        tag.className = `tag${p.review === 'waiting' ? ' waiting' : ''}`;
        tag.textContent = p.review === 'waiting' ? 'Waiting' : 'Sent back';
        a.querySelector('.row-top').append(tag);
      }
      if (p.held && p.note) {
        const note = document.createElement('span');
        note.className = 'row-note';
        note.textContent = `Note: ${p.note}`;
        a.append(note);
      }
      if (!p.published) a.classList.add('is-hidden');
      if (p.held && p.review === 'waiting') a.classList.remove('is-hidden');
      a.onclick = () => openPost(p.slug, !!p.held);
      ui.list.append(a);
    }
  }
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const showDay = (iso) => { const [y, m, d] = String(iso).split('-').map(Number); return m ? `${MONTHS[m - 1]} ${d}, ${y}` : String(iso); };

  // ----- editing -----
  function fill(p) {
    post = p;
    ui.title.value = p.meta.title || '';
    ui.slug.value = p.slug || '';
    ui.slug.readOnly = !!(p.sha || p.held);
    ui.slugNote.textContent = p.sha || p.held ? 'The address stays the same once a post is saved.' : 'Made from the title. You can change it until you publish.';
    ui.date.value = p.meta.date || '';
    ui.time.value = p.meta.time || '';
    ui.desc.value = p.meta.description || '';
    if (ui.brands) ui.brands.value = brandChoice(p.meta);
    if (ui.tags) ui.tags.value = p.meta.tags || '';
    showBannerBoxes(p);
    ui.body.value = p.md || '';
    setCover(p.meta.image && /^https:/.test(p.meta.image) ? p.meta.image : '', p.meta.image && !/^https:/.test(p.meta.image) ? p.meta.image : '', p.meta.share || '');
    ui.unpublish.hidden = !(p.sha && p.published);
    // Save as draft: for a new post or a draft. A published post goes back to a draft with Unpublish.
    if (ui.draft) { ui.draft.hidden = !!(p.sha && p.published); ui.draft.textContent = p.sha || p.held ? 'Save draft' : 'Save as draft'; }
    if (ui.drop) ui.drop.hidden = !p.held;
    ui.publish.textContent = p.held ? 'Approve and publish' : !p.sha ? 'Publish' : p.published ? 'Save changes' : 'Publish';
    ui.state.textContent = p.held ? (p.review === 'sent_back' ? 'Sent back' : 'Waiting for approval') : !p.sha ? 'New post' : p.published ? 'Published' : 'Draft';
    if (ui.drawerState) ui.drawerState.textContent = p.held ? 'A draft waiting for approval: off the blog and off the public repo. Preview shows how it will look.' : !p.sha ? 'Not saved yet. Save as draft keeps it off the blog and waits for your approval.' : p.published ? `Published at blog.ofidcrypt.com/${p.slug}` : 'A draft: saved, not on the blog. Preview shows how it will look.';
    showReview(p);
    if (ui.view) { ui.view.hidden = !(p.sha && p.published); ui.view.href = `https://blog.ofidcrypt.com/${p.slug}`; }
    const today = new Date();
    ui.date.max = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    updateZone();
    say('');
    ui.listView.hidden = true; ui.editView.hidden = false;
    grow();
    window.scrollTo(0, 0);
  }
  // The review box of a held draft: where it came from, the last note, and Send back with a note.
  function showReview(p) {
    if (!ui.review) return;
    ui.review.hidden = !p.held;
    if (!p.held) return;
    ui.review.className = `review edge-${edgeOf(p.meta)}`;
    ui.reviewTitle.textContent = p.review === 'sent_back' ? 'Sent back' : 'Waiting for your approval';
    const from = p.source === 'routine' ? 'A scheduled task wrote it.' : p.meta.suggestion ? "Made from a reader's suggestion." : 'Saved in this editor.';
    ui.reviewFrom.textContent = `${from} It isn't on the blog. Preview shows it on the real blog page with a Draft note on top.`;
    ui.reviewNote.hidden = !p.note;
    ui.reviewNote.textContent = p.note ? `Last note: ${p.note}` : '';
    ui.reviewText.value = '';
    if (ui.sendBack) ui.sendBack.hidden = p.review !== 'waiting';
  }
  // The Page banner boxes: one per page, ticked when the post's "banner" line names it, with which post that page shows now.
  function showBannerBoxes(p) {
    if (!ui.banners || !ui.bannerField) return;
    ui.bannerField.hidden = !bannerPages.length;
    ui.banners.innerHTML = '';
    const mine = String(p.meta.banner || '').toLowerCase().split(',').map((s) => s.trim());
    for (const page of bannerPages) {
      const row = document.createElement('label');
      row.className = 'check';
      row.innerHTML = '<input type="checkbox"><span><b></b><small></small></span>';
      const box = row.querySelector('input');
      box.value = page.id;
      box.checked = mine.includes(page.id);
      row.querySelector('b').textContent = page.name;
      const now = bannerNow[page.id];
      const where = String(page.url || '').replace(/^https:\/\//, '');
      row.querySelector('small').textContent = `${where} · ${now ? (now.slug === p.slug ? 'shows this post now' : `shows ${now.title} now`) : 'shows its own picture now'}`;
      ui.banners.append(row);
    }
  }

  let oldCover = '';
  // share: the cover's share card (shown when the post's link is shared), kept with the cover it was made from.
  function setCover(url, keepOld = '', share = '') {
    oldCover = keepOld;
    ui.cover.dataset.url = url;
    ui.cover.dataset.share = share;
    ui.coverImg.hidden = !(url || keepOld);
    ui.coverImg.src = url || (keepOld ? `https://blog.ofidcrypt.com/${keepOld}` : '');
    ui.coverRemove.hidden = !(url || keepOld);
    ui.coverAdd.textContent = url || keepOld ? 'Change cover picture' : 'Add cover picture';
  }
  function updateZone() {
    if (!ui.time.value || !ui.date.value) { ui.zone.textContent = ui.time.value ? '' : 'No time: the post shows the date only.'; return; }
    const d = new Date(`${ui.date.value}T${ui.time.value}`);
    const { zonename, zone } = zoneOf(d);
    ui.zone.textContent = `Your time zone: ${zonename || 'UTC' + zone}.`;
  }

  function newPost() {
    const now = new Date();
    fill({ slug: '', sha: null, published: false, meta: { date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, time: `${pad(now.getHours())}:${pad(now.getMinutes())}` }, md: '' });
    offerDraft();
    ui.title.focus();
  }
  async function openPost(slug, held = false) {
    ui.listNote.textContent = 'Opening…';
    try {
      const p = await api.get(slug, held);
      fill({ ...p, published: !p.held && String(p.meta.published ?? 'true') !== 'false' });
      offerDraft();
    } catch (err) { ui.listNote.textContent = err.message; }
  }

  // What the form says, as front matter and text.
  function collect() {
    const meta = { ...post.meta };
    meta.title = ui.title.value.trim();
    meta.date = ui.date.value;
    if (ui.time.value) {
      meta.time = ui.time.value;
      Object.assign(meta, zoneOf(new Date(`${ui.date.value}T${ui.time.value}`)));
    } else { delete meta.time; delete meta.zone; delete meta.zonename; }
    meta.description = ui.desc.value.trim() || autoDescription(ui.body.value);
    // Brand: OFiDCrypt is the default, so it isn't written; Giddy's or both is (blog/src/render.mjs "brands")
    if (ui.brands && ui.brands.value !== 'ofidcrypt') meta.brands = ui.brands.value; else delete meta.brands;
    // Tags: as typed, commas between, each once (blog/src/render.mjs tagsOf)
    if (ui.tags) {
      const seen = new Set();
      const tags = ui.tags.value.split(',').map((t) => t.trim()).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
      if (tags.length) meta.tags = tags.join(', '); else delete meta.tags;
    }
    // Page banner: only when the boxes are shown, so a post opened without the server's page list keeps its line as it was
    if (ui.banners && bannerPages.length) {
      const ids = [...ui.banners.querySelectorAll('input:checked')].map((b) => b.value);
      if (ids.length) meta.banner = ids.join(', '); else delete meta.banner;
    }
    const cover = ui.cover.dataset.url;
    if (cover) { meta.image = cover; meta.thumb = smOf(cover); } else if (oldCover) { meta.image = oldCover; delete meta.thumb; } else {
      delete meta.image;
      const first = firstPicture(ui.body.value);
      if (first && !/^blob:/.test(first)) meta.thumb = smOf(first); else delete meta.thumb;
    }
    // The share card goes with its cover: a new cover brings its own card, no cover means no card.
    const share = ui.cover.dataset.share || '';
    if (share && (cover || oldCover)) meta.share = share; else delete meta.share;
    // An older post's card (blog/media/share/) shows its title, so a changed title leaves it out; the link then
    // shows the cover picture instead, until a new cover is picked.
    if (meta.share && /^media\/share\//.test(meta.share) && meta.title !== String(post.meta.title || '').trim()) delete meta.share;
    if (meta.zonename === '') delete meta.zonename;
    return { meta, md: ui.body.value.replace(/\s+$/, '') };
  }
  const currentSlug = () => post.sha || post.held ? post.slug : (slugify(ui.slug.value) || slugify(ui.title.value));

  function check() {
    if (!ui.title.value.trim()) return 'Give the post a title first.';
    if (!currentSlug()) return 'The address needs at least one letter or number.';
    if (!ui.date.value) return 'Pick a date.';
    if (ui.date.value > ui.date.max) return "The date can't be in the future.";
    if (!ui.body.value.trim()) return 'Write something in the post first.';
    if (/!\[[^\]]*\]\(blob:/.test(ui.body.value)) return 'A picture or video is still uploading.';
    return '';
  }

  // mode: 'publish' (on the blog), 'draft' (saved with published: false, never on the blog) or 'unpublish' (a published post back to a draft).
  async function save(mode = 'publish') {
    if (busy) return;
    const off = mode !== 'publish';
    const problem = mode === 'unpublish' ? '' : check();
    if (problem) { say(problem, 'bad'); return; }
    if (mode === 'unpublish' && !(await ask({ heading: 'Take this post off the blog?', body: 'It becomes a draft again, and you can publish it later. Its text stays in the site repo, which anyone can read on GitHub.', yes: 'Unpublish' }))) return;
    const buttons = [ui.publish, ui.unpublish, ui.draft].filter(Boolean);
    busy = true; for (const b of buttons) b.disabled = true;
    const slug = currentSlug();
    const { meta, md } = collect();
    if (off) meta.published = 'false'; else delete meta.published;
    say(mode === 'unpublish' ? 'Taking it off the blog…' : mode === 'draft' ? 'Saving the draft…' : 'Publishing…');
    try {
      const r = await api.save(slug, meta, md, post.sha);
      const wasLive = post.published;
      post = { ...post, slug, sha: r.sha, meta, md, published: !off, held: !!r.held, review: r.held ? r.review : undefined };
      localStorage.removeItem('blog-editor-draft:new');
      localStorage.removeItem(`blog-editor-draft:${slug}`);
      fill(post);
      // A draft that was never live has nothing to wait for on the blog.
      if (mode === 'draft' && !wasLive) say(r.held ? 'Draft saved. It waits for approval, off the blog and off the public repo. Preview shows how it will look.' : 'Draft saved. It is not on the blog. Press Preview to see how it will look, and Publish when it is ready.', 'ok');
      else watchLive(slug, off ? null : r.rev);
    } catch (err) { say(err.message, 'bad'); } finally { busy = false; for (const b of buttons) b.disabled = false; }
  }

  // Approve and publish a held draft: saves what the form says first, asks, then the server commits it as a published post.
  async function approveHeld() {
    if (busy) return;
    const problem = check();
    if (problem) { say(problem, 'bad'); return; }
    if (!(await ask({ heading: `Publish "${ui.title.value.trim()}" on the blog?`, body: `It goes live at blog.ofidcrypt.com/${post.slug} a few minutes after you approve it.`, yes: 'Approve and publish' }))) return;
    const buttons = [ui.publish, ui.draft, ui.sendBack].filter(Boolean);
    busy = true; for (const b of buttons) b.disabled = true;
    const { meta, md } = collect();
    meta.published = 'false';
    say('Publishing…');
    try {
      await api.save(post.slug, meta, md, null);   // the held copy, as the form has it now
      const r = await api.approve(post.slug);
      delete meta.published;
      localStorage.removeItem(`blog-editor-draft:${post.slug}`);
      post = { ...post, sha: r.sha, meta, md, published: true, held: false, review: undefined, note: '' };
      fill(post);
      watchLive(post.slug, r.rev);
    } catch (err) { say(err.message, 'bad'); } finally { busy = false; for (const b of buttons) b.disabled = false; }
  }
  async function sendBackHeld() {
    if (busy) return;
    const note = ui.reviewText.value.trim();
    if (!(await ask({ heading: 'Send this draft back?', body: note ? `It stays off the blog with your note: "${note}"` : 'It stays off the blog, with no note.', yes: 'Send back' }))) return;
    busy = true;
    try {
      await api.sendBack(post.slug, note);
      post = { ...post, review: 'sent_back', note: note || post.note };
      fill(post);
      say('Sent back. It stays a draft until it is saved again, which puts it back in Waiting.', 'ok');
    } catch (err) { say(err.message, 'bad'); } finally { busy = false; }
  }
  async function dropHeld() {
    if (busy) return;
    if (!(await ask({ heading: 'Delete this draft?', body: "It was never on the blog. Deleting it can't be undone.", yes: 'Delete draft' }))) return;
    busy = true;
    try { await api.drop(post.slug); localStorage.removeItem(`blog-editor-draft:${post.slug}`); post = null; showList(); }
    catch (err) { say(err.message, 'bad'); } finally { busy = false; }
  }

  // Checks the live page every 15 seconds until the change shows (the site build takes a few minutes).
  function watchLive(slug, rev) {
    clearInterval(pollTimer);
    const address = `https://blog.ofidcrypt.com/${slug}`;
    const started = Date.now();
    say(rev ? 'Saved. The site is building it now, which takes a few minutes. This page will say when it is live.' : 'Saved. It will be off the blog in a few minutes.', 'ok');
    const tick = async () => {
      if (Date.now() - started > 15 * 60 * 1000) { clearInterval(pollTimer); say(`Saved, but the page hasn't changed after 15 minutes. Check ${address} later.`, 'bad'); return; }
      try {
        const r = await api.live(slug);
        if (rev ? r.rev === rev : r.status === 404) {
          clearInterval(pollTimer);
          ui.status.dataset.kind = 'ok';
          ui.status.textContent = rev ? 'Live now: ' : 'It is off the blog now.';
          if (rev) { const a = document.createElement('a'); a.href = address; a.target = '_blank'; a.rel = 'noopener'; a.textContent = address.replace('https://', ''); ui.status.append(a); }
        }
      } catch { /* try again next time */ }
    };
    pollTimer = setInterval(tick, 15000);
  }

  async function showPreview() {
    const slug = currentSlug() || 'new-post';
    const { meta, md } = collect();
    if (!meta.title) meta.title = 'Untitled post';
    if (!meta.date) meta.date = ui.date.max;
    ui.sheet.hidden = false;
    document.body.classList.add('previewing');
    ui.frame.srcdoc = '<p style="font:16px system-ui;padding:24px">Making the preview…</p>';
    try { ui.frame.srcdoc = await api.preview(slug, meta, md); } catch (err) { ui.frame.srcdoc = `<p style="font:16px system-ui;padding:24px">${err.message.replace(/</g, '&lt;')}</p>`; }
  }

  // ----- the toolbar -----
  function selection() { return { a: ui.body.selectionStart, b: ui.body.selectionEnd, v: ui.body.value }; }
  function replace(a, b, text, selA, selB) {
    ui.body.focus();
    ui.body.setRangeText(text, a, b, 'end');
    if (selA != null) ui.body.setSelectionRange(selA, selB ?? selA);
    ui.body.dispatchEvent(new Event('input'));
  }
  function wrap(mark, placeholder) {
    const { a, b, v } = selection();
    const picked = v.slice(a, b) || placeholder;
    const lead = picked.match(/^\s*/)[0]; const trail = picked.match(/\s*$/)[0];
    const core = picked.trim();
    replace(a, b, `${lead}${mark}${core}${mark}${trail}`, a + lead.length + mark.length, a + lead.length + mark.length + core.length);
  }
  // Puts a prefix on each picked line (or switches it off when every line has it already).
  function lines(prefix, numbered = false) {
    const { a, b, v } = selection();
    const start = v.lastIndexOf('\n', a - 1) + 1;
    let end = v.indexOf('\n', b); if (end < 0) end = v.length;
    const block = v.slice(start, end).split('\n');
    const strip = (l) => l.replace(/^(#{2,4}\s+|>\s?|[-*•]\s+|\d+[.)]\s+)/, '');
    const has = block.every((l, i) => (numbered ? /^\d+[.)]\s/.test(l) : l.startsWith(prefix)));
    const out = block.map((l, i) => (has ? strip(l) : (numbered ? `${i + 1}. ` : prefix) + strip(l))).join('\n');
    // Headings, quotes and lists need an empty line before and after them.
    const before = start > 0 && v[start - 1] === '\n' && v[start - 2] !== '\n' && !has ? '\n' : '';
    const after = end < v.length && v[end + 1] !== '\n' && !has ? '\n' : '';
    replace(start, end, before + out + after, start + before.length + out.length);
  }
  function insertBlock(text) {
    const { a, b, v } = selection();
    const before = a === 0 ? '' : v.slice(0, a).endsWith('\n\n') ? '' : v.slice(0, a).endsWith('\n') ? '\n' : '\n\n';
    const after = v.slice(b).startsWith('\n\n') ? '' : v.slice(b).startsWith('\n') ? '\n' : '\n\n';
    replace(a, b, before + text + after, a + before.length + text.length);
    return a + before.length;
  }
  async function link() {
    const { a, b, v } = selection();
    const picked = v.slice(a, b).trim();
    const got = await ask({ heading: 'Add a link', yes: 'Add link', inputs: [
      { name: 'label', label: 'Words to show', value: picked, placeholder: 'e.g. our token page' },
      { name: 'url', label: 'Link address', type: 'url', placeholder: 'https://… or /post-address' },
    ] });
    if (!got || !got.label || !got.url) return;
    let url = got.url;
    const label = got.label.replace(/[[\]]/g, '');
    if (!/^(https?:\/\/|mailto:|\/[a-z0-9-]+$)/i.test(url)) url = 'https://' + url.replace(/^\/+/, '');
    replace(a, b, `[${label}](${url.replace(/\s/g, '%20').replace(/\)/g, '%29')})`);
  }
  async function videoLink() {
    const got = await ask({ heading: 'Add a YouTube or Vimeo video', yes: 'Add video', inputs: [
      { name: 'url', label: 'Video link', type: 'url', placeholder: 'https://youtu.be/…' },
      { name: 'caption', label: 'Caption (you can leave it empty)' },
    ] });
    if (!got || !got.url) return;
    const url = got.url;
    if (!/^https:\/\/((www\.|m\.)?youtube\.com\/|youtu\.be\/|(www\.|player\.)?vimeo\.com\/)/i.test(url)) { say('Only YouTube and Vimeo links can be shown as a video. To add your own video file, use Video.', 'bad'); return; }
    insertBlock(`![${got.caption.replace(/[[\]]/g, '')}](${url})`);
  }

  // Uploads a picture or video and puts it into the text where the cursor is.
  async function addMedia(kind) {
    ui.file.accept = kind === 'video' ? 'video/*' : 'image/*';
    ui.file.value = '';
    const file = await new Promise((resolve) => { ui.file.onchange = () => resolve(ui.file.files[0] || null); ui.file.click(); });
    if (!file) return;
    if (kind === 'cover') return uploadCover(file);
    const tag = `uploading-${Date.now().toString(36)}`;
    const pos = insertBlock(`![${tag}](blob:${tag})`);
    const swap = (text) => { ui.body.value = ui.body.value.replace(`![${tag}](blob:${tag})`, text); ui.body.dispatchEvent(new Event('input')); };
    try {
      if (kind === 'video' || file.type.startsWith('video/')) {
        showProgress('Shrinking the video…', 0);
        const { blob, note } = await shrinkVideo(file, (p) => showProgress(`Shrinking the video… ${Math.round(p * 100)}%`, p));
        showProgress('Making a cover picture…', 1);
        const cover = await videoCover(blob);
        showProgress('Uploading the video…', 0);
        const up = await api.upload(blob, file.name, {}, (p) => showProgress(`Uploading the video… ${Math.round(p * 100)}%`, p));
        let poster = '';
        if (cover) {
          const c = await api.upload(cover.full, file.name + '-cover');
          if (cover.small) await api.upload(cover.small, file.name + '-cover', { baseKey: c.key });
          poster = c.url;
        }
        swap(`![](${up.url}${poster ? ` "${poster}"` : ''})`);
        say(`Video added (${(blob.size / 1048576).toFixed(1)} MB).${note ? ' ' + note : ''} You can type a caption between the [ ].`, note ? 'bad' : 'ok');
      } else {
        showProgress('Shrinking the picture…', 0.2);
        const { full, small } = await shrinkPicture(file);
        showProgress('Uploading the picture…', 0);
        const up = await api.upload(full, file.name, {}, (p) => showProgress(`Uploading the picture… ${Math.round(p * 100)}%`, p));
        if (small) await api.upload(small, file.name, { baseKey: up.key });
        swap(`![](${up.url})`);
        say('Picture added. You can type a caption between the [ ].', 'ok');
      }
      ui.body.setSelectionRange(pos + 2, pos + 2);
    } catch (err) {
      swap('');
      say(err.message, 'bad');
    } finally { showProgress(null); }
  }
  async function uploadCover(file) {
    try {
      if (file.type === 'image/gif') throw new Error('Use a JPEG, PNG or WebP picture for the cover.');
      const picked = await cropCover(file, root);
      if (!picked) return;
      const { full, small, share } = picked;
      showProgress('Uploading the cover picture…', 0);
      const up = await api.upload(full, file.name, {}, (p) => showProgress(`Uploading the cover picture… ${Math.round(p * 100)}%`, p));
      await api.upload(small, file.name, { baseKey: up.key });
      // The share card is extra: if it can't be made or sent, the post still shares with its cover picture.
      let shareUrl = '';
      if (share) { try { shareUrl = (await api.upload(share, file.name + '-share')).url || ''; } catch { shareUrl = ''; } }
      setCover(up.url, '', shareUrl);
      saveDraft();
      say('Cover picture added at 16:9. It shows at the top of the post and on its card.', 'ok');
    } catch (err) { say(err.message, 'bad'); } finally { showProgress(null); }
  }

  // ----- unsaved work stays on this device -----
  function saveDraft() {
    if (!post) return;
    const data = { slug: ui.slug.value, title: ui.title.value, date: ui.date.value, time: ui.time.value, desc: ui.desc.value, body: ui.body.value, cover: ui.cover.dataset.url || '', share: ui.cover.dataset.share || '', at: Date.now() };
    try { localStorage.setItem(draftKey(), JSON.stringify(data)); } catch { /* storage full */ }
  }
  async function offerDraft() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(draftKey()) || 'null'); } catch { /* ignore */ }
    if (!d || (d.body === ui.body.value && d.title === ui.title.value)) return;
    if (!d.body && !d.title) return;
    const when = new Date(d.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
    if (await ask({ heading: 'Bring back your unsaved changes?', body: `This device kept changes to this post from ${when} that weren't published.`, yes: 'Bring them back', no: 'Throw them away' })) {
      ui.title.value = d.title; ui.desc.value = d.desc; ui.body.value = d.body;
      if (d.date) ui.date.value = d.date;
      ui.time.value = d.time || '';
      if (!post.sha && d.slug) { ui.slug.value = d.slug; post.slugTouched = true; }
      if (d.cover) setCover(d.cover, '', d.share || '');
      grow(); updateZone();
    } else localStorage.removeItem(draftKey());
  }
  function grow() { ui.body.style.height = 'auto'; ui.body.style.height = Math.max(320, ui.body.scrollHeight + 4) + 'px'; }

  // ----- wiring -----
  el('b-new').onclick = newPost;
  ui.back.onclick = () => { saveDraft(); showList(); };

  // The bottom bar's drawer (More, or the tab on top of the bar)
  const openers = [el('b-more'), el('b-tab')].filter(Boolean);
  function drawer(open) {
    if (!ui.drawer) return;
    ui.drawer.classList.toggle('is-open', open);
    ui.scrim.classList.toggle('is-open', open);
    for (const b of openers) b.setAttribute('aria-expanded', String(open));
    if (open) (ui.drawer.querySelector('a:not([hidden]), button:not([hidden])') || ui.drawer).focus?.();
  }
  for (const b of openers) b.onclick = () => drawer(!ui.drawer.classList.contains('is-open'));
  if (ui.scrim) ui.scrim.onclick = () => drawer(false);
  if (el('b-close-drawer')) el('b-close-drawer').onclick = () => drawer(false);
  if (el('b-back2')) el('b-back2').onclick = () => { drawer(false); saveDraft(); showList(); };
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.drawer?.classList.contains('is-open')) drawer(false); });
  // While the phone keyboard is up, the bar steps out of the way so it never covers the field you're typing in.
  const vv = window.visualViewport;
  if (vv && ui.dock) {
    const typing = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'file' && !ui.drawer?.contains(a) && !root.getElementById?.('ask')?.contains(a); };
    const check = () => ui.dock.classList.toggle('away', typing() && vv.height < window.innerHeight * 0.8);
    vv.addEventListener('resize', check);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', () => setTimeout(check, 50));
  }
  ui.publish.onclick = () => (post?.held ? approveHeld() : save('publish'));
  if (ui.sendBack) ui.sendBack.onclick = sendBackHeld;
  if (ui.drop) ui.drop.onclick = () => { drawer(false); dropHeld(); };
  // The list's search and brand filter
  if (ui.search) ui.search.addEventListener('input', () => { listState.q = ui.search.value; drawList(); });
  for (const b of ui.brandChips ? ui.brandChips.querySelectorAll('button') : []) b.onclick = () => { listState.brand = b.dataset.brand; drawList(); };
  ui.unpublish.onclick = () => { drawer(false); save('unpublish'); };
  if (ui.draft) ui.draft.onclick = () => { drawer(false); save('draft'); };
  ui.previewBtn.onclick = showPreview;
  ui.closePreview.onclick = () => { ui.sheet.hidden = true; document.body.classList.remove('previewing'); ui.frame.srcdoc = ''; };
  ui.coverAdd.onclick = () => addMedia('cover');
  ui.coverRemove.onclick = () => { setCover(''); saveDraft(); };
  ui.title.addEventListener('input', () => { if (!post.sha && !post.slugTouched) ui.slug.value = slugify(ui.title.value); });
  ui.slug.addEventListener('input', () => { post.slugTouched = true; });
  ui.slug.addEventListener('change', () => { ui.slug.value = slugify(ui.slug.value); });
  ui.date.addEventListener('input', updateZone);
  ui.time.addEventListener('input', updateZone);
  ui.body.addEventListener('input', grow);
  let saveTimer;
  for (const f of [ui.title, ui.slug, ui.date, ui.time, ui.desc, ui.body]) f.addEventListener('input', () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveDraft, 800); });
  const tools = {
    h2: () => lines('## '), h3: () => lines('### '), bold: () => wrap('**', 'bold words'), italic: () => wrap('*', 'slanted words'),
    link, quote: () => lines('> '), list: () => lines('- '), numbers: () => lines('', true),
    picture: () => addMedia('picture'), video: () => addMedia('video'), videolink: videoLink,
  };
  for (const b of root.querySelectorAll('[data-tool]')) {
    b.addEventListener('mousedown', (e) => e.preventDefault()); // keep the text selection
    b.addEventListener('click', () => tools[b.dataset.tool]());
  }
  window.addEventListener('beforeunload', saveDraft);
  showList();
  return { newPost, openPost, showList, collect, get post() { return post; } };
}
