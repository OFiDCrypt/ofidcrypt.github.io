/* Liquidity account chip: where the signed-in person's picture shows on every page.
   Desktop: <a class="account-chip" data-account-chip href="..."> first in the header's .tools, beside the links.
   Phones (the header is full there): <a class="account-row" data-account-row href="..."> first in the menu sheet (picture
   and name, or "Sign in"), and a small picture on the menu button's corner while signed in.
   Signed out the chip shows a person outline; every one of them links to sign-in.

   It knows nothing about how sign-in works. Whatever sign-in the site uses (the accounts service today, his own server
   later, or the points panel on the Leaderboard page for now) calls
     LiquidityAccount.set({ name, picture })   when someone signs in (picture: an image address, optional)
     LiquidityAccount.set(null)                on sign-out
   The last state is kept in this browser (localStorage "lq:account-chip"), so every page shows it at once on load.
   No styling here: .account-chip in liquidity/core.css. */
(function (root) {
  'use strict';
  if (root.LiquidityAccount) return;
  var KEY = 'lq:account-chip';
  var read = function () { try { return JSON.parse(root.localStorage.getItem(KEY)) || null; } catch (e) { return null; } };
  var write = function (a) { try { if (a) root.localStorage.setItem(KEY, JSON.stringify(a)); else root.localStorage.removeItem(KEY); } catch (e) { /* private mode: this page only */ } };
  var PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5a7 7 0 0 1 14 0"/></svg>';
  var current = read();

  function paint(chip) {
    var a = current;
    chip.classList.toggle('is-in', !!a);
    chip.textContent = '';
    if (!a) {
      chip.innerHTML = PERSON;
      chip.setAttribute('aria-label', 'Sign in'); chip.title = 'Sign in';
      return;
    }
    var name = String(a.name || '').trim();
    chip.setAttribute('aria-label', (name || 'My account') + ': points and account'); chip.title = name || 'My account';
    var initial = document.createElement('span');
    initial.textContent = (name.charAt(0) || '?').toUpperCase();
    chip.appendChild(initial);
    if (a.picture) {   // fades in over the initial once loaded, never pops in
      var img = document.createElement('img');
      img.alt = ''; img.decoding = 'async';
      img.onload = function () { img.classList.add('is-ready'); };
      img.onerror = function () { img.remove(); };
      img.src = a.picture;
      chip.appendChild(img);
    }
  }
  // Menu sheet row: the same circle, then the name and "Your points", or "Sign in" with "Points and leaderboards"
  function paintRow(row) {
    var circle = document.createElement('span');
    circle.className = 'account-chip';
    paint(circle);
    var words = document.createElement('span');
    var b = document.createElement('b'), small = document.createElement('small');
    b.textContent = current ? (String(current.name || '').trim() || 'My account') : 'Sign in';
    small.textContent = current ? 'Your points and account' : 'Points and leaderboards';
    words.append(b, small);
    row.textContent = '';
    row.append(circle, words);
    circle.removeAttribute('aria-label'); circle.removeAttribute('title'); circle.setAttribute('aria-hidden', 'true');
  }
  // Menu button: a small copy of the picture on its corner while signed in (decoration; the button keeps its own label)
  function paintBadge(btn) {
    var old = btn.querySelector('.account-badge');
    if (old) old.remove();
    if (!current) return;
    var badge = document.createElement('i');
    badge.className = 'account-chip account-badge';
    paint(badge);
    badge.removeAttribute('aria-label'); badge.removeAttribute('title'); badge.setAttribute('aria-hidden', 'true');
    btn.appendChild(badge);
  }
  var each = function (sel, fn) { Array.prototype.forEach.call(document.querySelectorAll(sel), fn); };
  var paintAll = function () {
    each('[data-account-chip]', paint);
    each('[data-account-row]', paintRow);
    if (document.querySelector('[data-account-row]')) each('.menu-btn', paintBadge);
  };

  root.LiquidityAccount = {
    set: function (a) {
      var next = a && (a.name || a.picture) ? { name: a.name || '', picture: a.picture || '' } : null;
      if (JSON.stringify(next) === JSON.stringify(current)) return;
      current = next; write(next); paintAll();
    },
    get: function () { return current; },
  };
  // Another tab signed in or out
  root.addEventListener('storage', function (e) { if (e.key === KEY) { current = read(); paintAll(); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paintAll); else paintAll();
})(window);
