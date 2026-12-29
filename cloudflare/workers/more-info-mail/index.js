// Worker "more-info-mail": sends the more-info form's email (functions/api/more-info.js checks the form and calls this
// through the Pages service binding MORE_INFO_MAIL). It has no public route: only the Pages project can call it.
//
// Its send-email binding (MAIL, in wrangler.jsonc) is locked to one destination, me@ofidcrypt.com (Madden, Dec 29),
// so even a bad call can't mail anyone else. LIMIT is a ratelimit binding: 3 sends a minute per visitor.
// Not deployed yet: deploying it, onboarding ofidcrypt.com for Email Sending and verifying the address wait for Madden's yes.

export const TO = 'me@ofidcrypt.com';
export const FROM = { email: 'forms@ofidcrypt.com', name: 'OFiDCrypt website' };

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
      await env.MAIL.send({ from: FROM, to: TO, subject, text, ...(replyTo ? { replyTo } : {}) });
    } catch (e) {
      console.log('more-info send failed', e && e.code);
      return new Response('not sent', { status: 502 });
    }
    return new Response('sent');
  },
};
