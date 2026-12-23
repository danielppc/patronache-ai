// Subscribes an email to the MailerLite "Homepage form" (EYQS9u) from the server.
//
// Why this exists: the browser widget submits via MailerLite's script on
// assets.mailerlite.com, which mobile content blockers strip — so on many phones
// the signup box silently dies. This function makes the SAME public form request
// (account + form id + anticsrf flag, no API key) from Netlify's server instead,
// where no content blocker can interfere. The browser only ever talks to our own
// domain (/.netlify/functions/subscribe), which is never blocked.
//
// The subscriber lands in the form's group, which triggers the existing
// "Simple welcome email" automation that delivers the 50-prompts PDF. No API key,
// no env vars, no account config required.

const ACCOUNT = '1152344';
const FORM_ID = '188984409690474468';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const BROWSERISH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept': '*/*',
  'Referer': 'https://invata-ai.com/',
  'Accept-Language': 'ro-RO,ro;q=0.9,en;q=0.8'
};

function uuid() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0, v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// MailerLite answers in JSONP: /**/mlWebformSubmitted({...}); — pull out the JSON.
function parseJsonp(text) {
  const m = text.match(/\(([\s\S]*)\)\s*;?\s*$/);
  if (!m) return null;
  try { return JSON.parse(m[1]); } catch (e) { return null; }
}

// Anti-spam layer (see also: MailerLite double opt-in, which is the real backbone).
const ALLOWED_HOSTS = ['invata-ai.com', 'www.invata-ai.com'];
function originAllowed(event) {
  const h = event.headers || {};
  const src = h.origin || h.referer || '';
  if (!src) return false; // browsers send Origin on same-origin POST; missing = not a real form submit
  try {
    const host = new URL(src).hostname;
    return ALLOWED_HOSTS.includes(host) || host.endsWith('.netlify.app') || host === 'localhost' || host === '127.0.0.1';
  } catch (e) { return false; }
}
// Cloudflare Turnstile — only enforced if TURNSTILE_SECRET is configured (otherwise skipped).
async function turnstileReject(event, body, headers) {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) return null;
  const token = (body.turnstileToken || '').trim();
  if (!token) return { statusCode: 400, headers, body: JSON.stringify({ error: 'Verificare anti-robot lipsă.' }) };
  try {
    const h = event.headers || {};
    const ip = String(h['x-nf-client-connection-ip'] || h['x-forwarded-for'] || '').split(',')[0].trim();
    const form = new URLSearchParams({ secret, response: token });
    if (ip) form.set('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const d = await r.json();
    if (d && d.success) return null;
  } catch (e) { /* fall through to reject */ }
  return { statusCode: 403, headers, body: JSON.stringify({ error: 'Verificarea anti-robot a eșuat. Reîncearcă.' }) };
}

exports.handler = async (event) => {
  const headers = { 'Content-Type': 'application/json' };

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch (e) { /* handled below */ }

  // 1) Honeypot: a filled hidden field means a bot. Pretend success, do nothing.
  if (String(body.website || '').trim() !== '') {
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }
  // 2) Origin allowlist: block direct hits that don't come from our own pages.
  if (!originAllowed(event)) {
    return { statusCode: 403, headers, body: JSON.stringify({ error: 'Forbidden' }) };
  }
  // 3) Optional Turnstile check (inert until TURNSTILE_SECRET is set).
  const ts = await turnstileReject(event, body, headers);
  if (ts) return ts;

  const email = String(body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Adresă de email invalidă.' }) };
  }

  const base = `https://assets.mailerlite.com/jsonp/${ACCOUNT}/forms/${FORM_ID}`;

  // Best-effort: register a form "view" so MailerLite's form stats stay sane.
  // Never let this block the actual signup.
  try {
    await fetch(`${base}/takel?cache=${Date.now()}${Math.floor(Math.random() * 1e6)}`, { headers: BROWSERISH_HEADERS });
  } catch (e) { /* ignore */ }

  const params = new URLSearchParams({
    callback: 'mlWebformSubmitted',
    'fields[email]': email,
    'ml-submit': '1',
    anticsrf: 'true',
    ajax: '1',
    guid: uuid(),
    _: String(Date.now())
  });

  try {
    const r = await fetch(`${base}/subscribe?${params.toString()}`, { headers: BROWSERISH_HEADERS });
    const data = parseJsonp(await r.text());

    if (data && data.success === true) {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    }

    // Surface MailerLite's own validation message if there is one.
    let msg = 'Nu am putut să te abonez. Mai încearcă o dată.';
    const fieldErr = data && data.errors && data.errors.fields && data.errors.fields.email;
    if (Array.isArray(fieldErr) && fieldErr.length) msg = 'Adresă de email invalidă.';
    console.error('MailerLite subscribe not successful', r.status, JSON.stringify(data));
    return { statusCode: 422, headers, body: JSON.stringify({ error: msg }) };
  } catch (err) {
    console.error('Subscribe request failed', err);
    return { statusCode: 502, headers, body: JSON.stringify({ error: 'Nu am putut să te abonez. Mai încearcă o dată.' }) };
  }
};
