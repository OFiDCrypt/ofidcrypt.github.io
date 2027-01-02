/* Ask Giddy chats kept for an account: carried across pages, History, the restore prompt and the email transcript.
   Madden, Jan 2, 2027: "Giddys chats should carry over accross pages for each account. It can be cleared on a new session but with a
   restore prompt", a History button "same as transaction history button" and "an email transcript button"; "An account is required
   for these features. It's not required to play blinko or shop".

   Where the chats live: the points engine (GIDDYS_SERVERS.points, /v1/me/chats, its src/chatLogs.js), under the signed-in account,
   only for an account with an email sign-in. A guest's chat stays exactly as before: on screen and in the chat server's memory for
   2 hours, never saved. Kept 90 days after a chat's newest line, 30 chats an account; Delete and Delete all are in History.
   The transcript goes only to the address the person signs in with: they type it, and the account service checks it against the
   account's (it keeps only a hash of the address, so nothing here or on the engine ever holds it).

   The account comes from the page's one points session, whichever the page has (nothing else is asked):
     the website   LiquiditySiteSession (liquidity/points/site-session.js, loaded by liquidity/core.js on every page)
     the Shop app  GiddysShopPoints (native/points-session.js, the app's one session on liquidity/points/session.js)

   Carrying over: this tab keeps the id of the chat it is on (sessionStorage CURRENT), so the next page of the same site opens the
   chat where it was. A new visit (a new tab, or another of our sites) starts clear and offers the newest kept chat once (OFFERED).

     const keeper = createChatKeeper({ place });
     keeper.account()                  -> { signedIn }  what the page's session says now; keeper.signInCard: the site's sign-in card or null
     keeper.onAccount(fn)              fn() after a sign-in or sign-out
     await keeper.resume()             -> lines of this tab's chat, or null (then keeper.offer may hold the newest kept chat)
     await keeper.save(question, item) the question and Giddy's answer, after each answer (notes such as "resting" are not kept)
     keeper.list(), keeper.read(id), keeper.remove(id), keeper.removeAll(), keeper.email(id, address), keeper.use(chat), keeper.clear()
   Every call resolves, or rejects { status, code, message } with words a person can read. No libraries. */

const CURRENT = "giddy-chat.current";   // this tab's chat id (sessionStorage)
const OFFERED = "giddy-chat.offered";   // the restore prompt was answered in this tab
// The chat core's own key for the chat server's session id (apps/giddys-blinko/src/chat/chatCore.js SESSION_KEY). Setting it when a
// chat is restored lets the server go on with that conversation while it still remembers it (2 hours). core: export SESSION_KEY.
const CORE_SESSION = "giddy-chat.session";

const WORDS = {
  sign_in_needed: "Sign in to keep your chats with Giddy.",
  wrong_email: "That isn't the email you sign in with. Try the address you use for your sign-in code.",
  bad_email: "Type the email address you sign in with.",
  email_off: "Emailing a chat isn't switched on yet.",
  rate_limited: "That's a lot for now. Try again a little later.",
  network: "No connection. Try again when you're online.",
  other: "That didn't work just now. Try again in a moment.",
};

const tab = {
  get: (k) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* private mode: nothing carries over */ } },
  remove: (k) => { try { sessionStorage.removeItem(k); } catch { /* nothing kept */ } },
};

/** The page's points session, as one small shape: { call, signedIn, onChange, card } or null when the page has none. */
function pageSession() {
  const app = globalThis.GiddysShopPoints, site = globalThis.LiquiditySiteSession;
  if (app && typeof app.call === "function") {
    const hasEmail = () => { const m = app.me && app.me(); return !!(m && Array.isArray(m.apps) && m.apps.some((a) => a && a.provider === "account")); };
    return { call: app.call, signedIn: hasEmail, onChange: (fn) => app.subscribe && app.subscribe(() => fn()), card: null };
  }
  if (site && typeof site.call === "function") {
    return { call: site.call, signedIn: site.signedIn, onChange: (fn) => site.onChange(fn), card: site.card };
  }
  return null;
}

const failure = (r) => {
  const code = r?.body?.error?.code || (r?.status === 0 ? "network" : "other");
  return { status: r?.status || 0, code, message: WORDS[code] || WORDS.other };
};

export function createChatKeeper({ place = "site" } = {}) {
  const session = pageSession();
  let current = tab.get(CURRENT);
  const keeper = {
    offer: null,   // the newest kept chat, offered once in a new visit: { id, title, updatedAt, lines }

    account: () => ({ signedIn: !!(session && session.signedIn()) }),
    signInCard: session && session.card ? session.card : null,   // the website's email sign-in card (the app signs in on its Points tab)
    onAccount(fn) { if (session) session.onChange(fn); },

    async ask(method, path, body) {
      if (!session) throw failure({ status: 403, body: { error: { code: "sign_in_needed" } } });
      const r = await session.call(method, path, body);
      if (r.status >= 200 && r.status < 300) return r.body || {};
      if (r.status === 403 || r.status === 401) { current = null; tab.remove(CURRENT); }
      throw failure(r);
    },

    /** This tab's chat, to show again on a new page; or, in a new visit, the newest kept chat to offer (keeper.offer). */
    async resume() {
      if (!keeper.account().signedIn) return null;
      if (current) {
        try { return (await keeper.ask("GET", `/v1/me/chats/${encodeURIComponent(current)}`)).chat.said; }
        catch { current = null; tab.remove(CURRENT); return null; }   // deleted on another page, or past its 90 days
      }
      if (tab.get(OFFERED)) return null;
      try { keeper.offer = (await keeper.list())[0] || null; } catch { keeper.offer = null; }
      return null;
    },

    /** The restore prompt was answered (or a chat was started): it isn't offered again in this tab. */
    answered() { keeper.offer = null; tab.set(OFFERED, "1"); },

    /** Makes a kept chat this tab's chat (Restore, or Continue in History) and hands back its lines. */
    async use(id) {
      const chat = (await keeper.ask("GET", `/v1/me/chats/${encodeURIComponent(id)}`)).chat;
      current = chat.id; tab.set(CURRENT, chat.id);
      if (chat.session) tab.set(CORE_SESSION, chat.session);
      keeper.answered();
      return chat.said;
    },

    /** After each answer: the question and Giddy's answer join this tab's chat (a new one the first time, or when one is full). */
    async save(question, item) {
      if (!keeper.account().signedIn || !item || item.note || item.who !== "giddy") return;
      const lines = [{ who: "me", text: question, at: item.at || Date.now() }, { who: "giddy", text: item.text, at: item.at || Date.now() }];
      if (current) {
        try { await keeper.ask("POST", `/v1/me/chats/${encodeURIComponent(current)}/lines`, { lines }); return; }
        catch (e) { if (e.code !== "chat_full" && e.code !== "unknown_chat") return; }
      }
      try {
        const made = await keeper.ask("POST", "/v1/me/chats", { place, session: tab.get(CORE_SESSION) || undefined, lines });
        current = made.chat.id; tab.set(CURRENT, current);
        keeper.answered();
      } catch { /* not kept this time; the chat on screen is unchanged */ }
    },

    current: () => current,
    async list() { return (await keeper.ask("GET", "/v1/me/chats")).chats || []; },
    async read(id) { return (await keeper.ask("GET", `/v1/me/chats/${encodeURIComponent(id)}`)).chat; },
    async remove(id) { await keeper.ask("DELETE", `/v1/me/chats/${encodeURIComponent(id)}`); if (id === current) keeper.clear(); },
    async removeAll() { await keeper.ask("DELETE", "/v1/me/chats"); keeper.clear(); },
    async email(id, address) { await keeper.ask("POST", `/v1/me/chats/${encodeURIComponent(id)}/email`, { email: String(address || "").trim() }); },
    /** Forgets this tab's chat (signed out, deleted, or a fresh start): the next answer starts a new kept chat. */
    clear() { current = null; tab.remove(CURRENT); },
    words: WORDS,
  };
  return keeper;
}
