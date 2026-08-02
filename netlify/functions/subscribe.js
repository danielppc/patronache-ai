// Adds an email to the MailerLite "Lead magnet — 50 prompturi" group,
// which triggers the welcome+nurture automation (delivers the PDF).
// Env: MAILERLITE_API_KEY (required), MAILERLITE_GROUP_ID (optional — skips name lookup).
const API = 'https://connect.mailerlite.com/api';
const GROUP_NAME = 'Lead magnet — 50 prompturi';
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function json(code, body) {
  return { statusCode: code, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Method not allowed' });

  const key = process.env.MAILERLITE_API_KEY;
  if (!key) return json(500, { ok: false, error: 'Serviciu neconfigurat.' });

  let email;
  try {
    email = (JSON.parse(event.body || '{}').email || '').trim().toLowerCase();
  } catch (e) {
    return json(400, { ok: false, error: 'Cerere invalidă.' });
  }
  if (!EMAIL_RE.test(email)) return json(400, { ok: false, error: 'Adresă de email invalidă.' });

  const H = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json' };

  try {
    // Resolve the group id (env override, else look up by name — robust to dash/case)
    let groupId = process.env.MAILERLITE_GROUP_ID;
    if (!groupId) {
      const gr = await fetch(API + '/groups?limit=100', { headers: H });
      if (!gr.ok) return json(502, { ok: false, error: 'Nu am putut verifica grupul.' });
      const gd = await gr.json();
      const groups = gd.data || [];
      // normalize: lowercase, unify every dash variant to "-", collapse spaces
      const norm = (s) => (s || '').toLowerCase().replace(/[‒-―−]/g, '-').replace(/\s+/g, ' ').trim();
      const target = norm(GROUP_NAME);
      const g =
        groups.find((x) => norm(x.name) === target) ||
        groups.find((x) => norm(x.name).includes('prompturi')) ||
        groups.find((x) => norm(x.name).includes('lead magnet'));
      if (!g) return json(500, { ok: false, error: 'Grupul nu a fost găsit.', groups: groups.map((x) => x.name) });
      groupId = g.id;
    }

    // Upsert subscriber + assign to group (fires the "joins group" automation)
    const sr = await fetch(API + '/subscribers', {
      method: 'POST',
      headers: H,
      body: JSON.stringify({ email, groups: [groupId] }),
    });
    if (sr.status >= 200 && sr.status < 300) return json(200, { ok: true });

    const err = await sr.json().catch(() => ({}));
    return json(502, { ok: false, error: err.message || 'Nu am putut înregistra adresa.' });
  } catch (e) {
    return json(502, { ok: false, error: 'Eroare de rețea. Încearcă din nou.' });
  }
};
