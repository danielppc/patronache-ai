// Acces curs gratuit — capturează emailul (MailerLite, best-effort) și emite cookie-ul de acces.
// Env: GATE_SECRET (secret, semnează cookie-ul), MAILERLITE_API_KEY (opțional, pentru captură),
//      MAILERLITE_COURSE_GROUP_ID (opțional, altfel caută grupul după nume).
const crypto = require('crypto');

const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 an
const ML_API = 'https://connect.mailerlite.com/api';
const GROUP_NAME = 'Curs - acces gratuit';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function sign(exp, secret) {
  return crypto.createHmac('sha256', secret).update(String(exp)).digest('hex');
}
function accessCookie(secret) {
  const exp = Date.now() + COOKIE_MAX_AGE * 1000;
  return `ia_access=${exp}.${sign(exp, secret)}; Path=/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Lax`;
}
function json(statusCode, body, cookie) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers['Set-Cookie'] = cookie;
  return { statusCode, headers, body: JSON.stringify(body) };
}

// Best-effort: adaugă emailul în MailerLite. Nu blochează accesul dacă eșuează.
async function captureEmail(email) {
  const key = process.env.MAILERLITE_API_KEY;
  if (!key) return;
  const H = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json' };
  try {
    let groupId = process.env.MAILERLITE_COURSE_GROUP_ID;
    if (!groupId) {
      const gr = await fetch(ML_API + '/groups?limit=100', { headers: H });
      if (gr.ok) {
        const gd = await gr.json();
        const norm = (s) => (s || '').toLowerCase().replace(/[‒-―−]/g, '-').replace(/\s+/g, ' ').trim();
        const g =
          (gd.data || []).find((x) => norm(x.name) === norm(GROUP_NAME)) ||
          (gd.data || []).find((x) => norm(x.name).includes('curs'));
        if (g) groupId = g.id;
      }
    }
    const body = groupId ? { email, groups: [groupId] } : { email };
    await fetch(ML_API + '/subscribers', { method: 'POST', headers: H, body: JSON.stringify(body) });
  } catch (e) {
    /* captura e secundară — ignorăm erorile ca să nu blocăm accesul */
  }
}

// Anti-spam layer (MailerLite double opt-in is the real backbone; these are defense-in-depth).
const ALLOWED_HOSTS = ['invata-ai.com', 'www.invata-ai.com'];
function originAllowed(event) {
  const h = event.headers || {};
  const src = h.origin || h.referer || '';
  if (!src) return false;
  try {
    const host = new URL(src).hostname;
    return ALLOWED_HOSTS.includes(host) || host.endsWith('.netlify.app') || host === 'localhost' || host === '127.0.0.1';
  } catch (e) { return false; }
}
// Cloudflare Turnstile — only enforced if TURNSTILE_SECRET is configured (otherwise skipped).
async function turnstileReject(event, body) {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) return null;
  const token = String(body.turnstileToken || '').trim();
  if (!token) return json(400, { ok: false, error: 'Verificare anti-robot lipsă.' });
  try {
    const h = event.headers || {};
    const ip = String(h['x-nf-client-connection-ip'] || h['x-forwarded-for'] || '').split(',')[0].trim();
    const form = new URLSearchParams({ secret, response: token });
    if (ip) form.set('remoteip', ip);
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
    const d = await r.json();
    if (d && d.success) return null;
  } catch (e) { /* fall through */ }
  return json(403, { ok: false, error: 'Verificarea anti-robot a eșuat. Reîncearcă.' });
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  const GATE_SECRET = process.env.GATE_SECRET;
  if (!GATE_SECRET) return json(500, { ok: false, error: 'Serverul nu e configurat. Scrie-ne la hello@invata-ai.com.' });

  let body = {};
  try { body = JSON.parse(event.body || '{}'); } catch (e) { /* body invalid */ }

  // Honeypot: filled hidden field = bot. Grant the cookie (harmless) but skip MailerLite capture.
  if (String(body.website || '').trim() !== '') {
    return json(200, { ok: true }, accessCookie(GATE_SECRET));
  }
  // Origin allowlist: block direct hits that don't come from our own pages.
  if (!originAllowed(event)) return json(403, { ok: false, error: 'Forbidden' });
  // Optional Turnstile check (inert until TURNSTILE_SECRET is set).
  const ts = await turnstileReject(event, body);
  if (ts) return ts;

  const email = String(body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return json(400, { ok: false, error: 'Introdu o adresă de email validă.' });

  await captureEmail(email);
  return json(200, { ok: true }, accessCookie(GATE_SECRET));
};
