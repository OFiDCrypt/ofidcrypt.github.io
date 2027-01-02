/* ============================================================================================================================
   The Giddy's side panel's account parts (Madden, Dec 27: points and sign-in "more similar to Blinko than Trip Sheet").
   Drawn by liquidity/side-panel/giddys-panel.js; the engine calls go through liquidity/points/session.js and email sign-in
   through liquidity/account/sign-in.js, so nothing here talks to a server itself.
   ----------------------------------------------------------------------------------------------------------------------------
   Left panel, at the top (Giddy's Blinko's Account drawer, first three options):
     Show me on leaderboards: On/Off, Change my name, Link another app (and the "Linked:" line under it).
     No player on this phone yet: Sign in with email, Play for points, Link an app (the code from another app;
       Madden, Jan 2: "Link an app" in every app, the longer wording wrapped).
     A guest player (nobody has signed in with email yet): Save your progress with email, after the three.
   Settings (right panel), Blinko's other four:
     Unlink wallet (a linked wallet only), Change award wallet (accounts on the engine's award list only), Share my rank,
     Delete account; then Sign out.
   A step that asks something (a name, a code, a yes) opens as its own view in the same panel, with Back, as a blog post does.

   accountParts(ctx) -> { left(), right(), signInView() }
     ctx = { session, signIn, host, left, right, show(panel, nodes), back(panel), repaint() }
   ============================================================================================================================ */

import { ribbon, PEN, ARROW } from "./account-icons.js";
import { shareIcon } from "../share.mjs";   // the blog's Share button icon (liquidity/share.mjs)

const APP_NAMES = { blinko: "Giddy\u2019s Blinko", "trip-sheet": "Trip Sheet", "giddys-shop": "Giddy\u2019s Shop", kinnected: "Kinnected" };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const short = (a) => (a && a.length > 10 ? `${a.slice(0, 4)}\u2026${a.slice(-4)}` : a || "");
const pretty = (c) => (c && c.length === 6 ? `${c.slice(0, 3)}-${c.slice(3)}` : String(c || ""));
// The session words each refusal (liquidity/points/session.js): a lost connection, the sign-in limit or too many taps (HTTP 429)
const fail = (e) => (e && e.status === 0 ? "No connection. Try again when you are online." : (e && e.message) || "Try again in a moment.");

// ---------- small builders ----------
function h(tag, attrs = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "text") n.textContent = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? "" : v);
  }
  kids.forEach((c) => c != null && n.append(c));
  return n;
}
const button = (text, onclick, primary = false) => h("button", { type: "button", class: "btn gp-btn" + (primary ? " btn-primary" : ""), onclick, text });
const note = (text) => h("p", { class: "gp-note", text });
const title = (text) => h("h3", { class: "gp-step-title", text });

export function accountParts(ctx) {
  const { session } = ctx;
  const me = () => session.me();
  const profile = () => (me() && me().profile) || null;
  const ownName = () => (profile() && !profile().guest && profile().name) || "";
  const hasEmail = () => (me()?.apps || []).some((a) => a && a.provider === "account");

  // A step: its own view in the panel, with Back, a message line and a busy state on its buttons
  function step(panel, kids, { onBack } = {}) {
    const msg = h("p", { class: "gp-message", role: "status" });
    const view = h("div", { class: "gp-step" }, [h("button", { type: "button", class: "gp-back", text: "\u2190 Back", onclick: () => (onBack ? onBack() : ctx.back(panel)) }), ...kids, msg]);
    view.say = (text) => { msg.textContent = text || ""; };
    view.busy = (on) => view.querySelectorAll("button, input").forEach((b) => { b.disabled = on; });
    view.run = (fn) => { view.busy(true); view.say(""); return Promise.resolve().then(fn).catch((e) => view.say(fail(e))).finally(() => view.isConnected && view.busy(false)); };
    ctx.show(panel, view);
    return view;
  }
  const field = (attrs) => h("input", Object.assign({ class: "gp-input", autocomplete: "off", spellcheck: "false" }, attrs));
  const done = (panel) => { ctx.back(panel); ctx.repaint(); };

  // ---------- the left panel's three (or the way in) ----------
  function left() {
    const p = profile();
    if (!p) {
      return h("section", { class: "gp-account", "aria-label": "Account" }, [
        button("Sign in with email", () => emailStep(), true),
        button("Play for points", () => startPlayer()),
        button("Link an app", () => codeStep()),
        note("Your points, level and leaderboards in every Giddy\u2019s app."),
      ]);
    }
    const on = p.onLeaderboards === true;
    const linked = [...new Set((me().apps || []).map((a) => a && a.app).filter(Boolean))].map((id) => APP_NAMES[id] || id);
    return h("section", { class: "gp-account", "aria-label": "Account" }, [
      button(`Show me on leaderboards: ${on ? "On" : "Off"}`, () => toggleBoards(), on),
      button("Change my name", () => nameStep("change")),
      button("Link another app", () => linkStep(), true),
      linked.length ? note(`Linked: ${linked.join(" \u00b7 ")}`) : null,
      p.guest || !hasEmail() ? button("Save your progress with email", () => emailStep()) : null,
    ]);
  }

  // ---------- Settings: the account card (Madden, Jan 2) ----------
  // The level ribbon (number only), the name with its pencil, the points; the blog's Share button, compact, in the upper right; Account options opens the
  // wallet, delete and sign-out choices under it and closes them again. Stays open or closed across repaints.
  let cardOpen = false;
  function right() {
    const m = me();
    if (!m) return [button("Sign in", () => { ctx.right.close(); ctx.left.open(); emailStep(); })];
    const p = profile() || {}, wallet = Array.isArray(m.wallets) && m.wallets[0] ? m.wallets[0].address : null;
    const pen = h("button", { type: "button", class: "gp-pen", "aria-label": p.guest ? "Pick a player name" : "Change my name", title: p.guest ? "Pick a player name" : "Change my name",
      onclick: () => nameStep(p.guest ? "new" : "change", ctx.right) }); pen.innerHTML = PEN;
    // Share: the blog's Share button (liquidity/share.css .lq-share-btn.lq-share-native), made compact for the card's upper right
    const shareButton = () => { const b = h("button", { type: "button", class: "lq-share-btn lq-share-native gp-card-share", onclick: () => shareRank() }, [h("span", { text: "Share" })]); b.insertAdjacentHTML("afterbegin", shareIcon("share")); return b; };
    const level = h("span", { class: "gp-card-rib", title: `Level ${p.level || 1}` }); level.innerHTML = ribbon(p.level || 1);
    const rows = h("div", { class: "gp-card-rows" }, [h("div", { class: "gp-card-inner" }, [
      wallet ? button("Unlink wallet", () => unlinkWallet(wallet)) : null,
      wallet ? note(short(wallet)) : null,
      "awardWallet" in m ? button("Change award wallet", () => awardStep()) : null,
      "awardWallet" in m ? note(m.awardWallet ? `Originals go to ${short(m.awardWallet)}` : "No award wallet yet") : null,
      button("Delete account", () => deleteStep()),
      h("button", { type: "button", class: "gp-quiet", onclick: () => signOutStep(), text: "Sign out on this phone" }),
    ])]);
    const opener = h("button", { type: "button", class: "btn gp-btn gp-card-open", "aria-expanded": String(cardOpen), onclick: () => {
      cardOpen = !cardOpen; card.classList.toggle("is-open", cardOpen); opener.setAttribute("aria-expanded", String(cardOpen));
    } }, ["Account options"]);
    opener.insertAdjacentHTML("beforeend", ARROW);
    const card = h("section", { class: "gp-card" + (cardOpen ? " is-open" : ""), "aria-label": "Your account" }, [
      shareButton(),
      h("div", { class: "gp-card-who" }, [
        level,
        h("div", { class: "gp-card-name" }, [h("div", { class: "gp-card-line" }, [h("b", { text: p.name || "Guest" }), pen]),
          h("span", { class: "gp-card-pts", text: `${Number(p.points || 0).toLocaleString("en-US")} points` }),
          hasEmail() ? h("span", { text: "Signed in with email" }) : null]),
      ]),
      opener,
      rows,
    ]);
    return [card];
  }

  // ---------- sign in ----------
  function emailStep() {
    const email = field({ type: "email", inputmode: "email", autocomplete: "email", placeholder: "you@example.com", "aria-label": "Email address" });
    const v = step(ctx.left, [
      title("Sign in with email"),
      note("We send you a 6-digit code. Your points then follow your email into every Giddy\u2019s app. Kids: ask a parent to use their email."),
      h("form", { class: "gp-form", onsubmit: (e) => { e.preventDefault(); send(); } }, [email, button("Send code", send, true)]),
    ]);
    function send() {
      const typed = email.value.trim();
      if (!EMAIL.test(typed)) return v.say("That does not look like an email address.");
      v.run(() => ctx.signIn.emailStart(typed).then(() => codeFromEmail(typed)));
    }
    setTimeout(() => email.focus(), 0);
  }
  function codeFromEmail(email) {
    const code = field({ inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", placeholder: "123456", "aria-label": "Code from the email" });
    const v = step(ctx.left, [
      title("Check your email"),
      note(`Type the 6-digit code we sent to ${email}.`),
      h("form", { class: "gp-form", onsubmit: (e) => { e.preventDefault(); verify(); } }, [code, button("Sign in", verify, true)]),
    ], { onBack: emailStep });
    function verify() {
      let account = null;
      v.run(() => ctx.signIn.emailVerify(email, code.value)
        .then((a) => { account = a.accessToken; return ctx.signIn.engineToken(account); })
        .then((t) => session.signInWithAccount(t, false))
        .then((r) => (r.ok || !r.preview ? r : bringPoints(v).then((yes) => (yes ? ctx.signIn.engineToken(account).then((t) => session.signInWithAccount(t, true)) : { ok: false, code: "kept_apart" }))))
        .then((r) => {
          if (r.ok) return done(ctx.left);
          v.say(r.code === "account_has_player" ? "Your email account has its own points. Use Link another app to join the two."
            : r.code === "kept_apart" ? "Not signed in. This phone kept its own points." : "The points server did not answer. Try again in a moment.");
        })
        .catch((e) => { v.say(e.code === "wrong_code" || e.code === "bad_code" ? e.message || "Code not accepted. Check the email and try again." : fail(e)); })
        .finally(() => { if (account) ctx.signIn.signOut(account).catch(() => {}); }));   // only the points engine's session stays, as in Blinko
    }
    setTimeout(() => code.focus(), 0);
  }
  // This phone has points of its own: bring them into the email account only on a yes
  function bringPoints(v) {
    return new Promise((yes) => {
      const box = h("div", { class: "gp-ask" }, [
        note("This phone has Giddy\u2019s points of its own. Bring them into your account?"),
        button("Bring them in", () => { box.remove(); yes(true); }, true),
        button("Keep them apart", () => { box.remove(); yes(false); }),
      ]);
      v.append(box);
    });
  }
  function startPlayer() {
    const v = step(ctx.left, [title("Play for points"), note("Starting your points on this phone\u2026")]);
    v.run(() => session.startPlayer().then(() => nameStep("new"), (e) => { v.say(fail(e)); }));
  }
  function codeStep() {
    const code = field({ maxlength: "7", autocapitalize: "characters", placeholder: "ABC-123", "aria-label": "Code from another app" });
    const v = step(ctx.left, [
      title("Link an app"),
      note("In Giddy\u2019s Blinko or Trip Sheet, open Account and tap Link another app. Type the code it shows within 10 minutes."),
      h("form", { class: "gp-form", onsubmit: (e) => { e.preventDefault(); use(); } }, [code, button("Use code", use, true)]),
    ]);
    function use() {
      const c = code.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (c.length !== 6) return v.say("Codes have 6 letters and numbers.");
      v.run(() => session.redeemCode(c).then(() => done(ctx.left), (e) => v.say(e.status === 400 ? "That code is wrong, used or older than 10 minutes." : fail(e))));
    }
    setTimeout(() => code.focus(), 0);
  }

  // ---------- leaderboards and name ----------
  function toggleBoards() {
    const p = profile();
    if (p.onLeaderboards === true) return session.setBoards(false).then(ctx.repaint, () => ctx.repaint());
    nameStep("boards");
  }
  // which: "change" (Change my name), "boards" (turning the leaderboards on asks the name first), "new" (a new player picks one)
  function nameStep(which, panel = ctx.left) {
    const name = field({ maxlength: "20", autocapitalize: "words", placeholder: "Nickname", "aria-label": "Your name on leaderboards", value: ownName() });
    const boards = h("input", { type: "checkbox", checked: true });
    const v = step(panel, [
      title(which === "change" ? "Change my name" : which === "boards" ? "Show me on leaderboards" : "Pick a nickname"),
      note("Other players see this name. Do not use your real name or contact details."),
      h("form", { class: "gp-form", onsubmit: (e) => { e.preventDefault(); save(); } }, [
        name,
        which === "new" ? h("label", { class: "gp-check" }, [boards, " Show me on the leaderboards"]) : null,
        button(which === "boards" ? "Show me" : "Save", save, true),
      ]),
    ], { onBack: which === "new" ? () => done(panel) : undefined });
    function save() {
      const typed = name.value.trim().replace(/\s+/g, " ");
      if (!typed) return v.say("Type a nickname first.");
      const call = which === "change" ? session.setName(typed) : session.setBoards(which === "boards" || boards.checked, typed);
      v.run(() => call.then(() => done(panel), (e) => v.say(e.status === 400 || e.status === 422 ? "That name cannot be used. Try a different one." : fail(e))));
    }
    setTimeout(() => name.focus(), 0);
  }

  // ---------- link another app: Blinko's code, plus the link straight into Giddy's Blinko ----------
  // Blinko already on this account (session.isLinked, from the player checked at app start): its button is greyed out as
  // "Blinko linked" (Madden, Dec 27), the same as the Points tab's panel. Show a code stays, for Trip Sheet or another phone.
  function linkStep() {
    const blinkoLinked = !!(session.isLinked && session.isLinked("blinko"));
    const codeBox = h("div", { class: "gp-code", "aria-live": "polite" });
    const appsBox = h("div", { class: "gp-apps-box", "aria-live": "polite" });
    const v = step(ctx.left, [
      title("Link another app"),
      note("Your points from every linked app add up in one account."),
      blinkoLinked
        ? h("button", { type: "button", class: "btn gp-btn btn-primary gp-linked", disabled: true, "aria-disabled": "true", text: "Blinko linked" })
        : button("Link Giddy\u2019s Blinko", () => v.run(() => session.linkToken("blinko").then((r) => {
          v.say("Opening Giddy\u2019s Blinko. Confirm the link there within 5 minutes.");
          ctx.host.open?.("https://blinko.giddys.ca/#link=" + encodeURIComponent(r.token));
        })), true),
      button("Show a code for another app", () => v.run(() => session.linkCode().then((r) => {
        codeBox.replaceChildren(h("b", { class: "gp-code-big", text: pretty(r.code) }), note("Type this code in the other app within 10 minutes. Only type it into your own app."));
      }))),
      codeBox,
      button("Link an app", () => codeStep()),
      appsBox,
    ]);
    showApps(appsBox);
  }

  // ---------- the linked apps, at the bottom of Link another app (Madden, Jan 2: "the linked accounts listing the bottom of the
  // link another app menu ... This is where it is on blink also"; it was on the Points tab). As Giddy's Blinko lists them
  // (apps/giddys-blinko/src/linkFlow.js): this app first, then the most recently used; an email sign-in row shows its kind and the
  // app it was first used in, and stays (no Unlink: the engine refuses it); every other row can be unlinked.
  const SIGN_IN_NAMES = { account: "Email sign-in", email: "Email sign-in", google: "Google sign-in", apple: "Apple sign-in" };
  const isSignIn = (r) => r.signIn === true || (!!r.provider && r.provider !== "player-key");
  const seenAt = (r) => Date.parse(r.lastUsedAt || r.linkedAt || "") || 0;
  const dayOf = (ms) => Math.floor(ms / 86400000);
  const dateOf = (ms) => new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  function usedWhen(r) {
    const used = Date.parse(r.lastUsedAt || ""), added = Date.parse(r.linkedAt || "");
    if (!isNaN(used)) return dayOf(used) === dayOf(Date.now()) ? "used today" : `used ${dateOf(used)}`;
    return isNaN(added) ? "" : `added ${dateOf(added)}, not used since`;
  }
  const deviceOf = (r) => r.device || r.place || (r.client === "ios" ? "iPhone or iPad" : r.client === "android" ? "Android" : "web");
  function showApps(box) {
    box.replaceChildren(h("p", { class: "gp-label", text: "Linked to this account" }), h("p", { class: "gp-empty", text: "Loading\u2026" }));
    session.myApps().then((rows) => {
      if (!box.isConnected) return;
      const list = rows.slice().sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || seenAt(b) - seenAt(a)).map((r) => {
        const sign = isSignIn(r), name = APP_NAMES[r.app] || r.app || "Another app";
        const line = [sign ? (r.app ? `first used in ${name}` : "") : deviceOf(r), usedWhen(r)].filter(Boolean).join(" \u00b7 ");
        const end = r.current ? h("span", { class: "gp-out", text: "This app" })
          : sign || r.canUnlink === false ? h("span", { class: "gp-out", text: "Stays" })
          : h("button", { type: "button", class: "gp-quiet", "aria-label": `Unlink ${name} (${deviceOf(r)})`, onclick: () => unlinkApp(r, name), text: "Unlink" });
        return h("div", { class: "gp-app" }, [h("span", {}, [h("b", { text: sign ? SIGN_IN_NAMES[r.provider] || "Sign-in" : name }), line ? h("small", { text: line }) : null]), end]);
      });
      // No sign-in row: leave the line out (replaceChildren would write a null as the text "null")
      box.replaceChildren(...[h("p", { class: "gp-label", text: "Linked to this account" }),
        list.length ? h("div", { class: "gp-links gp-apps" }, list) : h("p", { class: "gp-empty", text: "Only this app so far." }),
        rows.some(isSignIn) ? note("Your email sign-in stays on this account, so it always opens these points.") : null].filter(Boolean));
    }, (e) => { if (box.isConnected) box.replaceChildren(h("p", { class: "gp-label", text: "Linked to this account" }), h("p", { class: "gp-empty", text: e && e.status === 0 ? "Couldn\u2019t load the linked apps. Check your connection." : fail(e) })); });
  }
  function unlinkApp(r, name) {
    const v = step(ctx.left, [
      title(`Unlink ${name}?`),
      note(`${name} on ${deviceOf(r)} starts again as a new, empty account. Your points, unlocks and cards stay on this account.`),
      button("Unlink", () => v.run(() => session.unlinkApp(r.id).then(() => { ctx.back(ctx.left); linkStep(); }, (e) => v.say(e.code === "sign_in_method" ? "That is how this account signs in, so it stays on the account." : fail(e)))), true),
      button("Keep it", () => ctx.back(ctx.left)),
    ]);
  }

  // ---------- Settings' steps ----------
  function unlinkWallet(address) {
    const v = step(ctx.right, [
      title("Unlink this wallet?"),
      note(`Wallet ${short(address)} stays yours. Cards it holds leave your collection here until you link it again.`),
      button("Unlink", () => v.run(() => session.unlinkWallet(address).then(() => done(ctx.right))), true),
      button("Keep it", () => ctx.back(ctx.right)),
    ]);
  }
  function awardStep() {
    const now = me().awardWallet || "";
    const address = field({ maxlength: "44", autocapitalize: "off", autocorrect: "off", placeholder: "Wallet address", "aria-label": "Award wallet address", value: now });
    const v = step(ctx.right, [
      title("Award wallet"),
      note("Paste your Solana wallet address. Originals you find in a round are sent here by themselves. Check it carefully: a wrong address can\u2019t be undone. Leave it empty to remove it."),
      h("form", { class: "gp-form", onsubmit: (e) => { e.preventDefault(); save(); } }, [address, button("Save", save, true)]),
    ]);
    function save() {
      v.run(() => session.setAwardWallet(address.value.trim()).then(() => done(ctx.right), (e) => v.say(e.status === 400 ? "That isn\u2019t a Solana wallet address. Check it and try again." : fail(e))));
    }
  }
  function shareRank() {
    session.shareCard("giddys", "week").then((c) => {
      const text = (c.rank ? `${c.name} is #${c.rank} on the ${c.board || "Giddy\u2019s"} board this week with ${Number(c.points || 0).toLocaleString("en-US")} points.`
        : `${c.name} is level ${c.level || 1} in Giddy\u2019s apps.`) + " Giddy\u2019s Shop: https://shop.giddys.ca";
      return (ctx.host.share || webShare)(text);
    }).catch((e) => { if (!e || e.name !== "AbortError") step(ctx.right, [title("Share my rank"), note(fail(e))]); });
  }
  function deleteStep() {
    const v = step(ctx.right, [
      title("Delete your account?"),
      note("This removes your points, unlocks and place on the leaderboards from our server, in every Giddy\u2019s app. It cannot be undone."),
      button("Delete", () => v.run(() => session.deleteAccount().then(() => done(ctx.right))), true),
      button("Keep it", () => ctx.back(ctx.right)),
    ]);
  }
  function signOutStep() {
    const v = step(ctx.right, [
      title("Sign out on this phone?"),
      note(hasEmail() ? "Your points stay on your account. Sign in with your email to get them back." : "This phone\u2019s points have no email on them yet, so signing out loses them. Save your progress with email first."),
      button("Sign out", () => { session.forget(); done(ctx.right); }, true),
      button("Stay signed in", () => ctx.back(ctx.right)),
    ]);
    return v;
  }

  return { left, right, signInView: emailStep };
}

// The phone's share sheet where the browser has one, else the clipboard
function webShare(text) {
  const nav = navigator;
  if (nav.share) return nav.share({ title: "Giddy\u2019s points", text });
  if (nav.clipboard?.writeText) return nav.clipboard.writeText(text);
  return Promise.reject({ status: -1, message: text });
}
