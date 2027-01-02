/* ================================================================
   liquidity/dom.js
   Two small page helpers any Liquidity module can import (the seller product editor first, Jan 2, 2027):
     h(tag, attrs, kids)   builds an element: attrs.text sets its words, attrs.on its events, other attrs are set as given
                           (false or null leaves one out, true sets it empty); kids are elements or text
     fadeIn(img)           a picture fades in once loaded (core.css img.fade-in), never pops in; one already loaded shows at once
   The Concierge request page (liquidity/concierge/request.js) has the same h() of its own and can move to this one.
   ================================================================ */

export function h(tag, attrs, kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of [].concat(kids || [])) {
    if (kid == null || kid === false) continue;
    el.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  }
  return el;
}

export function fadeIn(img) {
  img.classList.add('fade-in');
  const show = () => img.classList.add('is-loaded');
  if (img.complete && img.naturalWidth) show();
  else img.addEventListener('load', show, { once: true });
  return img;
}

/* ================================================================
   End of liquidity/dom.js
   ================================================================ */
