// Cloudflare Pages: POST /api/more-info
//
// The site's contact forms (liquidity/contact/more-info.js) send { name, email, business, message, website, startedAt }
// here, and this emails them to Madden. Which inbox goes by the site the form is on (its Origin), never by anything the
// visitor sends (BRAND_FOR_HOST below):
//   www.ofidcrypt.com  "Get more info" on Merchant Services  -> me@ofidcrypt.com  (Madden, Dec 29; confirmed 17:14 UTC)
//   giddys.ca          "Say hello" on the Giddy's home page   -> hello@giddys.ca   (Madden, Dec 30: "add the Giddy's form")
// A form may also say what it's about with a topic from TOPICS, which only names the mail's subject and first line,
// never the inbox: "Want a store when it opens?" on the Commerce page sends topic commerce (Madden, Jan 2: "the commerce
// email interest should be a web form"); the Contact page (pages/contact.html) lets the visitor pick one; Blinko's
// "Ask to join the test" sends blinko-test (Madden, Jan 1: change the forms that open an email to web forms).
// The Worker holds the two addresses; this only says which brand.
//
// How the mail goes out: Pages Functions can't hold a send-email binding themselves, so this checks the form and hands
// it to the small Worker in cloudflare/workers/more-info-mail/ through a service binding (MORE_INFO_MAIL). That Worker's
// send-email binding is locked to the one address, so nothing sent here can mail anyone else. Cloudflare Email Service
// sends to a verified address free of charge; no outside mail service or account.
//
// Spam, with no puzzle for the visitor to solve:
//   - website: a field people never see (hidden in pages.css); a filled one is a bot. It gets a normal "sent" answer, so
//     the bot learns nothing, and no mail goes out.
//   - startedAt: when the form was opened. Under 3 seconds, or older than a day, is refused the same quiet way.
//   - only from our own sites (Origin), only JSON, short fields, one address, no links counted beyond 3.
//   - the Worker adds a per-visitor limit (its ratelimit binding: 3 a minute).
//
// Pages settings (project giddys-ofidcrypt), once Madden says yes:
//   MORE_INFO_MAIL    service binding to the Worker "more-info-mail" (added by Madden Dec 30 ~01:40 UTC; a binding only
//                     reaches deployments made after it is saved). Not set: every send answers 503 with
//                     fallback: true and the page shows the email address to write to instead (fails closed).
//   MORE_INFO_ORIGINS optional, comma separated: extra sites the form may be sent from (a preview address).
// GitHub Pages never runs this file.

export const DEFAULT_ORIGINS = ['https://www.ofidcrypt.com', 'https://ofidcrypt.com', 'https://giddys.ca', 'https://www.giddys.ca'];
// The inbox each site's forms go to: a brand key the Worker turns into its own fixed address. Anything else is OFiDCrypt.
export const BRAND_FOR_HOST = { 'giddys.ca': 'giddys', 'www.giddys.ca': 'giddys' };
export const brandFor = (origin) => { try { return BRAND_FOR_HOST[new URL(origin).hostname] || 'ofidcrypt'; } catch { return 'ofidcrypt'; } };
// The topics a form may name: the mail's subject and first line for each. Any other value is ignored.
export const TOPICS = {
  commerce: { subject: 'Commerce interest', lead: 'Someone would like a store on OFiDCrypt Commerce when it opens.' },
  build: { subject: 'Build request', lead: 'Someone asked about a site or app for their business.' },
  partner: { subject: 'Partnership', lead: 'Someone asked about a partnership or collaboration.' },
  listing: { subject: 'Patrons stores listing', lead: 'Someone would like their business listed in Patrons stores.' },
  link: { subject: 'Broken link', lead: 'Someone reported a broken link or a page problem.' },
  'blinko-test': { subject: 'Blinko Android test', lead: "Someone asked to join the Giddy's Blinko Android test. Add the Google account below as a tester in the Play Console." },
};
export const LIMITS = { name: 80, email: 120, business: 120, message: 2000 };
export const MIN_SECONDS = 3;
export const MAX_AGE_SECONDS = 24 * 60 * 60;
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]+\.[a-z]{2,}$/i;

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
});

export function allowedOrigins(env = {}) {
  const extra = String(env.MORE_INFO_ORIGINS || '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  return [...DEFAULT_ORIGINS, ...extra];
}

// One line of text: no line breaks or control characters (they could add mail headers), trimmed, cut to size.
const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
// The message keeps its line breaks but no other control characters.
const block = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

/**
 * Checks what the form sent. Returns { ok: true, form } for a real visitor, { ok: true, quiet: true } for a bot
 * (answered as sent, nothing mailed), or { ok: false, status, error } with a sentence the page can show.
 */
export function checkForm(body, now = Date.now()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, status: 400, error: 'Something went wrong. Please try again.' };
  if (String(body.website || '').trim()) return { ok: true, quiet: true };   // the hidden field
  const started = Number(body.startedAt);
  const age = (now - started) / 1000;
  if (!Number.isFinite(started) || age < MIN_SECONDS || age > MAX_AGE_SECONDS) return { ok: true, quiet: true };
  const form = {
    name: line(body.name, LIMITS.name),
    email: line(body.email, LIMITS.email),
    business: line(body.business, LIMITS.business),
    message: block(body.message, LIMITS.message),
    topic: Object.hasOwn(TOPICS, body.topic) ? body.topic : '',
  };
  if (!form.name) return { ok: false, status: 400, error: 'Please add your name.' };
  if (!EMAIL.test(form.email)) return { ok: false, status: 400, error: 'Please check your email address.' };
  if (form.message.length < 10) return { ok: false, status: 400, error: 'Please tell us a little about what you need.' };
  if ((form.message.match(/https?:\/\//gi) || []).length > 3) return { ok: false, status: 400, error: 'Please keep it to three links or fewer.' };
  return { ok: true, form };
}

/** The plain-text email Madden gets. Reply goes to the visitor (reply-to), never to anyone in the message itself. */
export function mailFor(form, page = '', brand = 'ofidcrypt') {
  const giddys = brand === 'giddys';
  const topic = TOPICS[form.topic];
  return {
    brand,
    subject: `${topic?.subject || (giddys ? "Giddy's message" : 'More info request')}: ${form.business || form.name}`.slice(0, 140),
    replyTo: form.email,
    text: [
      topic?.lead || (giddys ? "Someone wrote to Giddy's from giddys.ca." : 'Someone asked for more information on the OFiDCrypt site.'),
      '',
      `Name: ${form.name}`,
      `Email: ${form.email}`,
      `Business: ${form.business || '(not given)'}`,
      page ? `Page: ${page}` : '',
      '',
      form.message,
      '',
      'Reply to this email to answer them.',
    ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n'),
  };
}

export async function onRequestPost({ request, env }) {
  const origin = (request.headers.get('Origin') || '').replace(/\/$/, '');
  if (!allowedOrigins(env).includes(origin)) return json(403, { ok: false, error: 'This form only works on the OFiDCrypt site.' });
  if (!/^application\/json\b/i.test(request.headers.get('Content-Type') || '')) return json(415, { ok: false, error: 'Something went wrong. Please try again.' });
  const raw = await request.text();
  if (raw.length > 8000) return json(413, { ok: false, error: 'That message is too long.' });
  let body;
  try { body = JSON.parse(raw); } catch { return json(400, { ok: false, error: 'Something went wrong. Please try again.' }); }

  const checked = checkForm(body);
  if (!checked.ok) return json(checked.status, { ok: false, error: checked.error });
  if (checked.quiet) return json(200, { ok: true });

  if (!env.MORE_INFO_MAIL) return json(503, { ok: false, fallback: true, error: 'The form isn’t sending right now.' });
  const page = line(request.headers.get('Referer'), 200);
  try {
    const res = await env.MORE_INFO_MAIL.fetch('https://more-info-mail/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Visitor': request.headers.get('CF-Connecting-IP') || '' },
      body: JSON.stringify(mailFor(checked.form, page, brandFor(origin))),
    });
    if (res.status === 429) return json(429, { ok: false, error: 'Too many messages at once. Please wait a minute and try again.' });
    if (!res.ok) return json(502, { ok: false, fallback: true, error: 'The message didn’t send.' });
  } catch {
    return json(502, { ok: false, fallback: true, error: 'The message didn’t send.' });
  }
  return json(200, { ok: true });
}

// Anything but POST: a plain refusal (the form never sends GET).
export const onRequest = () => json(405, { ok: false, error: 'Send the form to use this address.' });
