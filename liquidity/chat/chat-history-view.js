/* Ask Giddy's History and Email views, inside the chat drawer (liquidity/chat/site-panel.js), so no second drawer opens over it.
   The chat's own log and text box step aside while a view shows, and come back with Back. Data: ./chat-history.js (the keeper).

     const view = mountHistoryView({ box, keeper, line, onContinue });
       box          the drawer's element: the view goes in its own .askg-view, after the header
       line(item)   the panel's bubble maker, so a kept chat reads the same as the live one
       onContinue(lines)  a kept chat was made this tab's chat (Continue here): the panel shows its lines
     view.history()   the list of kept chats (or the sign-in line for a guest)
     view.email()     the email form for this tab's chat
     view.close(), view.isOpen()

   Look: site-panel.css (.askg-view and the rows). Times read as the wallet's history does (liquidity/history/rows.js whenText). */
import { el, whenText } from "../history/rows.js";

const PLACES = { blinko: "Blinko", "blinko-family": "Blinko", site: "Shop" };
const SIGN_IN_LEAD = "Sign in to keep your chats with Giddy across pages, see past chats and email yourself a copy. Blinko and the shop work without an account.";

export function mountHistoryView({ box, keeper, line, onContinue }) {
  const view = el("section", "askg-view");
  view.hidden = true;
  view.setAttribute("aria-live", "polite");
  box.querySelector("header").after(view);
  const parts = [box.querySelector(".askg-log"), box.querySelector(".askg-check"), box.querySelector(".askg-form")].filter(Boolean);
  const show = (on) => { view.hidden = !on; parts.forEach((p) => { p.hidden = on; }); box.classList.toggle("askg-viewing", on); };

  /** The view's frame: Back, a heading, then the body. */
  function frame(title, back = close) {
    const top = el("div", "askg-view-top");
    const b = el("button", "askg-back askg-link", "Back");
    b.type = "button"; b.addEventListener("click", back);
    top.append(b, el("h3", "", title));
    const body = el("div", "askg-view-body");
    view.replaceChildren(top, body);
    show(true);
    return body;
  }
  const say = (body, text, cls = "askg-view-note") => { const p = el("p", cls, text); body.append(p); return p; };
  const button = (text, cls, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };

  /** A guest: why History and Email need an account, and the page's own sign-in card where it has one (the website). */
  function signIn(title) {
    const body = frame(title);
    say(body, SIGN_IN_LEAD);
    const card = keeper.signInCard;
    if (card) {
      const slot = el("div", "lq-panel askg-signin");
      body.append(slot);
      card(slot, { title: "Sign in", lead: "Use the email you sign in with on Giddy\u2019s, Blinko or the shop app.", onDone: () => history() });
    } else {
      say(body, "Sign in from the Points tab, then come back here.");
    }
  }

  async function history() {
    if (!keeper.account().signedIn) return signIn("Chat history");
    const body = frame("Chat history");
    const wait = say(body, "Loading\u2026");
    let chats;
    try { chats = await keeper.list(); } catch (e) { wait.textContent = e.message; return; }
    wait.remove();
    if (!chats.length) { say(body, "No kept chats yet. Ask Giddy something and it's kept here for 90 days."); return; }
    const list = el("div", "askg-chats");
    for (const c of chats) {
      const row = button("", "askg-chat", () => open(c.id));
      row.append(el("b", "", c.title), el("span", "", `${whenText(c.updatedAt)} \u00b7 ${c.lines} messages${PLACES[c.place] ? ` \u00b7 ${PLACES[c.place]}` : ""}${c.id === keeper.current() ? " \u00b7 This chat" : ""}`));
      list.append(row);
    }
    body.append(list);
    const foot = el("div", "askg-view-foot");
    foot.append(el("span", "", `Kept ${chats.length === 1 ? "is 1 chat" : `are ${chats.length} chats`}, each for 90 days.`),
      button("Delete all", "askg-link askg-danger", () => confirmThen(foot, "Delete every kept chat?", async () => { await keeper.removeAll(); history(); })));
    body.append(foot);
  }

  /** One kept chat: its lines, then Continue here, Email transcript and Delete. */
  async function open(id) {
    const body = frame("Chat", history);
    const wait = say(body, "Loading\u2026");
    let chat;
    try { chat = await keeper.read(id); } catch (e) { wait.textContent = e.message; return; }
    wait.remove();
    const log = el("div", "askg-log askg-kept");
    for (const l of chat.said) log.append(line({ who: l.who, text: l.text }));
    body.append(log);
    const acts = el("div", "askg-acts");
    if (id !== keeper.current()) {
      acts.append(button("Continue here", "askg-act primary", async () => { try { onContinue(await keeper.use(id)); close(); } catch (e) { note.textContent = e.message; } }));
    }
    acts.append(button("Email transcript", "askg-act", () => email(id, () => open(id))),
      button("Delete", "askg-link askg-danger", () => confirmThen(acts, "Delete this chat?", async () => { await keeper.remove(id); history(); })));
    const note = el("p", "askg-view-note");
    body.append(acts, note);
  }

  /** The transcript form: the address is typed each time, because it is never kept (the account service checks it). */
  function email(id = keeper.current(), back = close) {
    if (!keeper.account().signedIn) return signIn("Email transcript");
    const body = frame("Email transcript", back);
    if (!id) { say(body, "Ask Giddy something first, then you can email this chat to yourself."); return; }
    say(body, "We send it only to the email you sign in with, and we don't keep the address.");
    const form = el("form", "askg-form askg-mail");
    const input = el("input"); input.type = "email"; input.autocomplete = "email"; input.placeholder = "you@example.com"; input.setAttribute("aria-label", "Your sign-in email");
    const send = el("button", "", "Send"); send.type = "submit";
    form.append(input, send);
    const note = el("p", "askg-view-note");
    body.append(form, note);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      send.disabled = true; note.textContent = "Sending\u2026";
      try { await keeper.email(id, input.value); note.textContent = "Sent. Check your inbox for \u201cYour chat with Giddy\u201d."; input.value = ""; }
      catch (err) { note.textContent = err.message; }
      send.disabled = false;
    });
  }

  /** A second tap to delete, in place: the line asks, with Delete and Keep beside it. */
  function confirmThen(where, question, fn) {
    if (where.querySelector(".askg-confirm")) return;
    const ask = el("div", "askg-confirm");
    const err = el("span", "askg-view-note");
    ask.append(el("span", "", question),
      button("Delete", "askg-act askg-danger", async () => { try { await fn(); } catch (e) { err.textContent = e.message; } }),
      button("Keep", "askg-act", () => ask.remove()), err);
    where.after(ask);
  }

  function close() { view.replaceChildren(); show(false); }
  return { history, email: () => email(), close, isOpen: () => !view.hidden };
}
