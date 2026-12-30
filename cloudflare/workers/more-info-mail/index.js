// Worker "more-info-mail": sends the more-info form's email (functions/api/more-info.js checks the form and calls this
// through the Pages service binding MORE_INFO_MAIL). It has no public route: only the Pages project can call it.
//
// It mails only Madden's two form inboxes, picked by brand (the Pages function sets it from the site the form is on):
// OFiDCrypt -> me@ofidcrypt.com (Dec 29), Giddy's -> hello@giddys.ca (Dec 30). Its send-email binding (MAIL, in
// wrangler.jsonc) allows only these two, so even a bad call can't mail anyone else. LIMIT (optional) is a ratelimit
// binding: 3 sends a minute per visitor. Deployed by Madden from the Cloudflare dashboard (paste this file), Dec 30.

export const TO_BY_BRAND = { ofidcrypt: 'me@ofidcrypt.com', giddys: 'hello@giddys.ca' };
export const TO = TO_BY_BRAND.ofidcrypt;   // unknown brand: OFiDCrypt's inbox
export const FROM = { email: 'forms@ofidcrypt.com', name: 'OFiDCrypt website' };   // the onboarded sending domain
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
    try {
      const brand = Object.hasOwn(TO_BY_BRAND, mail.brand) ? mail.brand : 'ofidcrypt';
      await env.MAIL.send({ from: { ...FROM, name: FROM_NAME[brand] }, to: TO_BY_BRAND[brand], subject, text, ...(replyTo ? { replyTo } : {}) });
    } catch (e) {
      console.log('more-info send failed', e && e.code);
      return new Response('not sent', { status: 502 });
    }
    return new Response('sent');
  },
};
