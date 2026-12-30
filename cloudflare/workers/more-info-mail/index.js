// Worker "more-info-mail": sends the more-info form's email (functions/api/more-info.js checks the form and calls this
// through the Pages service binding MORE_INFO_MAIL). It has no public route: only the Pages project can call it.
//
// It mails only Madden's two form inboxes, picked by brand (the Pages function sets it from the site the form is on):
//   OFiDCrypt forms -> INBOX_OFIDCRYPT   (the inbox behind me@ofidcrypt.com)
//   Giddy's forms   -> INBOX_GIDDYS      (the inbox behind hello@giddys.ca)
// The two addresses are Worker variables set in the Cloudflare dashboard (Settings > Variables and Secrets), NOT in
// this file: this repo is public, and Madden's personal inboxes stay off anything public (Madden, Dec 30). They must be
// verified destination addresses in Email Routing, because the MAIL send-email binding can only send to verified
// addresses (team 1 found this Dec 30: the forwarding addresses me@ofidcrypt.com and hello@giddys.ca can't be used).
// If a variable is missing the Worker answers 503 and the form shows its email fallback; it never guesses an inbox.
// LIMIT (optional) is a ratelimit binding: 3 sends a minute per visitor. Deployed by Madden or team 1 from the
// Cloudflare dashboard (paste this file, then Deploy). Live since Dec 30 08:10 UTC is team 1's copy of this file with
// the two inboxes typed into the code; before pasting this version, add the two variables or the forms answer 503.

// brand -> the Worker variable holding that brand's inbox. Unknown brands go to OFiDCrypt's.
export const INBOX_VAR = { ofidcrypt: 'INBOX_OFIDCRYPT', giddys: 'INBOX_GIDDYS' };
export const inboxFor = (env, brand) => String((env && env[INBOX_VAR[brand]]) || '').trim();
export const FROM = { email: 'me@ofidcrypt.com', name: 'OFiDCrypt website' };   // sender Madden picked Dec 30 (was forms@)
export const FROM_NAME = { ofidcrypt: 'OFiDCrypt website', giddys: "Giddy's website" };

export default {
  async fetch(request, env) {
    if (request.method !== 'POST' || new URL(request.url).pathname !== '/send') return new Response('not found', { status: 404 });
    const visitor = request.headers.get('X-Visitor') || 'unknown';
    if (env.LIMIT) {
      const { success } = await env.LIMIT.limit({ key: visitor });
      if (!success) return new Response('slow down', { status: 429 });
    }
    let mail;
    try { mail = await request.json(); } catch { return new Response('bad request', { status: 400 }); }
    const subject = String(mail.subject || '').slice(0, 140);
    const text = String(mail.text || '').slice(0, 6000);
    const replyTo = String(mail.replyTo || '');
    if (!subject || !text) return new Response('bad request', { status: 400 });
    const brand = Object.hasOwn(INBOX_VAR, mail.brand) ? mail.brand : 'ofidcrypt';
    const to = inboxFor(env, brand);
    if (!to) {
      console.log('more-info inbox not set', INBOX_VAR[brand]);
      return new Response('no inbox', { status: 503 });
    }
    try {
      await env.MAIL.send({ from: { ...FROM, name: FROM_NAME[brand] }, to, subject, text, ...(replyTo ? { replyTo } : {}) });
    } catch (e) {
      console.log('more-info send failed', e && e.code);
      return new Response('not sent', { status: 502 });
    }
    return new Response('sent');
  },
};
