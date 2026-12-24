// Liquidity share bar: one row of share buttons for any page (the blog uses it on every post).
// Pure strings, no Node and no packages, so a build, a Pages Function or a browser can all call it.
//
//   shareBar({ url, title, text, label })  ->  HTML for <section class="lq-share">
//
// Without script every button is a plain link (X, Facebook, LinkedIn, WhatsApp, Telegram, email) and works.
// liquidity/share.js adds the phone's own share sheet ("Share") and "Copy link" where the browser has them.
// Styles: liquidity/share.css. Colours come from the brand pack.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const enc = encodeURIComponent;

export const SHARE_ICONS = {
  share: '<path d="M12 3v12"/><path d="M7.5 7.5 12 3l4.5 4.5"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/>',
  link: '<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4l-1.1 1.1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.1-1.1"/>',
  x: '<path class="fill" d="M18.9 2H22l-7.6 8.7L23.3 22h-7l-5.4-7.1L4.7 22H1.6l8.2-9.3L1.3 2h7.1l4.9 6.5L18.9 2zm-1.2 18h1.9L7.4 3.9H5.4L17.7 20z"/>',
  facebook: '<path class="fill" d="M14.2 8.1V6.3c0-.9.2-1.3 1.5-1.3h1.8V2h-2.8c-3.2 0-4.4 1.6-4.4 4.2v1.9H8v3h2.3V22h3.9V11.1h2.9l.4-3h-3.3z"/>',
  linkedin: '<path class="fill" d="M5 3.5a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8zM3 9.5h4V21H3V9.5zm6.5 0h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.2c0-1.3 0-2.9-1.8-2.9s-2.1 1.4-2.1 2.8V21h-4V9.5z"/>',
  whatsapp: '<path class="fill" d="M12 2a9.9 9.9 0 0 0-8.5 15l-1.4 5 5.2-1.4A9.9 9.9 0 1 0 12 2zm0 18.1c-1.5 0-3-.4-4.3-1.2l-.3-.2-3.1.8.8-3-.2-.3A8.2 8.2 0 1 1 12 20.1zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.7.3-.2.3-.9.9-.9 2.2s1 2.6 1.1 2.7c.1.2 1.9 2.9 4.6 4.1 1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z"/>',
  telegram: '<path class="fill" d="M21.6 3.2 2.9 10.4c-1.3.5-1.3 1.2-.2 1.6l4.8 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.2-2.1 4.6 3.4c.8.5 1.4.2 1.6-.8l3-14.3c.3-1.3-.5-1.8-1.3-1.4zM8.4 13.2l9.9-6.3c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.5-1.9-4.8z"/>',
  email: '<path d="M3.5 5.5h17a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-17a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1z"/><path d="m3 6.5 9 6.5 9-6.5"/>',
};
export const shareIcon = (kind) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">${SHARE_ICONS[kind]}</svg>`;

// The address each network's own share page takes. text is a short line that goes before the link.
export function shareLinks({ url, title, text = title }) {
  const line = `${text} ${url}`;
  return [
    { kind: 'x', label: 'X', href: `https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}` },
    { kind: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { kind: 'linkedin', label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    { kind: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${enc(line)}` },
    { kind: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
    { kind: 'email', label: 'Email', href: `mailto:?subject=${enc(title)}&body=${enc(line)}` },
  ];
}

export function shareBar({ url, title, text = title, label = 'Share this post', id = 'share' }) {
  const links = shareLinks({ url, title, text }).map((l) => {
    const out = l.kind === 'email' ? '' : ' target="_blank" rel="noopener"';
    return `<a class="lq-share-btn lq-share-${l.kind}" href="${esc(l.href)}"${out} aria-label="Share on ${l.label}" title="${l.label}">${shareIcon(l.kind)}</a>`;
  }).join('\n          ');   // one button per line in the written page
  return `<section class="lq-share" id="${esc(id)}" aria-label="${esc(label)}" data-share-url="${esc(url)}" data-share-title="${esc(title)}" data-share-text="${esc(text)}">
        <p class="lq-share-label">${esc(label)}</p>
        <div class="lq-share-row">
          <button class="lq-share-btn lq-share-native" type="button" data-share-native hidden>${shareIcon('share')}<span>Share</span></button>
          <button class="lq-share-btn lq-share-copy" type="button" data-share-copy hidden>${shareIcon('link')}<span>Copy link</span></button>
          ${links}
        </div>
        <p class="lq-share-note" role="status" aria-live="polite"></p>
      </section>`;
}

// A small Share button for the top of a page. With the phone's share sheet it opens it; otherwise it goes to the bar.
export function shareJump({ target = 'share', label = 'Share' } = {}) {
  return `<a class="lq-share-jump" href="#${esc(target)}" data-share-jump="${esc(target)}">${shareIcon('share')}<span>${esc(label)}</span></a>`;
}
