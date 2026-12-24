/* Cloudflare Turnstile for the site's Ask Giddy panel: a removable plug-in, no other libraries.
   Used only when team 2's GET /api/chat/config says turnstile.required is true; until then this file loads nothing.
   One token per question: get() runs the check and resolves a fresh token, then the widget is reset for the next one.
   The widget stays out of sight unless Cloudflare needs the visitor to tick it (appearance "interaction-only"). */
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading = null;

function load() {
  if (globalThis.turnstile) return Promise.resolve(globalThis.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT; s.async = true;
    s.onload = () => (globalThis.turnstile ? resolve(globalThis.turnstile) : reject(new Error("turnstile missing")));
    s.onerror = () => { loading = null; reject(new Error("turnstile failed to load")); };
    document.head.append(s);
  });
  return loading;
}

/** box: where the widget sits (shown only when the visitor has to tick it). siteKey and action come from the server's config. */
export function createCheck(box, { siteKey, action = "ask-giddy" }) {
  let id = null, pending = null;
  async function ready() {
    const ts = await load();
    if (id === null) {
      id = ts.render(box, {
        sitekey: siteKey, action, execution: "execute", appearance: "interaction-only",
        callback: (token) => { pending?.resolve(token); pending = null; },
        "error-callback": () => { pending?.reject(new Error("check failed")); pending = null; },
        "expired-callback": () => ts.reset(id),
      });
    }
    return ts;
  }
  return {
    /** A fresh token for one question. */
    async get() {
      const ts = await ready();
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        ts.execute(id);
        setTimeout(() => { if (pending) { pending.reject(new Error("check timed out")); pending = null; } }, 30000);
      });
    },
    /** After each answer: ready for the next question's token. */
    reset() { if (id !== null) globalThis.turnstile?.reset(id); },
  };
}
