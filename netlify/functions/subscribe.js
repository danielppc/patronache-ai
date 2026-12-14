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

exports.handler = async (event) => {
  const headers = { 'Content-Type': 'application/json' };

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  let email = '';
  try {
    email = (JSON.parse(event.body || '{}').email || '').trim().toLowerCase();
  } catch (e) { /* handled below */ }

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
