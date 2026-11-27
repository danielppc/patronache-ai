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

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  const GATE_SECRET = process.env.GATE_SECRET;
  if (!GATE_SECRET) return json(500, { ok: false, error: 'Serverul nu e configurat. Scrie-ne la hello@invata-ai.com.' });

  let email = '';
  try {
    email = String(JSON.parse(event.body || '{}').email || '').trim().toLowerCase();
  } catch (e) { /* body invalid */ }

  if (!EMAIL_RE.test(email)) return json(400, { ok: false, error: 'Introdu o adresă de email validă.' });

  await captureEmail(email);
  return json(200, { ok: true }, accessCookie(GATE_SECRET));
};
