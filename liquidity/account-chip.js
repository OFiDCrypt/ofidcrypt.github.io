/* Liquidity account chip: the signed-in person's picture in the header, first in .tools, on every page that has
   <a class="account-chip" data-account-chip href="...">. Signed out it shows a person outline and its link opens sign-in.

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
  var paintAll = function () { Array.prototype.forEach.call(document.querySelectorAll('[data-account-chip]'), paint); };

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
