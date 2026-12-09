// Platform-agnostic API: contact form + CRM.
// Each platform adapter supplies a `store` with get/put/del/all and an `env` object.

const STATUSES = ['new', 'contacted', 'negotiating', 'booked', 'done', 'archived'];
const MAX = { name: 120, email: 200, phone: 50, message: 5000, note: 2000, tag: 40, company: 120 };

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const newId = () => Date.now().toString(36) + '-' + crypto.randomUUID().slice(0, 8);

async function readBody(request) {
  const type = request.headers.get('content-type') || '';
  if (type.includes('application/json')) return (await request.json().catch(() => ({}))) || {};
  if (type.includes('form')) return Object.fromEntries(await request.formData());
  return {};
}

// Constant-time-ish string compare.
function safeEqual(a, b) {
  const enc = new TextEncoder();
  const x = enc.encode(String(a)), y = enc.encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

function authorized(request, env) {
  const pw = env.ADMIN_PASSWORD;
  if (!pw) return false;
  const h = request.headers.get('authorization') || '';
  return h.startsWith('Bearer ') && safeEqual(h.slice(7), pw);
}

function sanitizeContact(input, existing = {}) {
  const c = { ...existing };
  for (const k of ['name', 'email', 'phone', 'company', 'message', 'source']) {
    if (input[k] !== undefined) c[k] = clip(input[k], MAX[k] || 200);
  }
  if (input.status !== undefined && STATUSES.includes(input.status)) c.status = input.status;
  if (Array.isArray(input.tags)) c.tags = [...new Set(input.tags.map((t) => clip(t, MAX.tag)).filter(Boolean))].slice(0, 20);
  if (input.value !== undefined) c.value = Number(input.value) || 0;
  if (input.followUp !== undefined) c.followUp = clip(input.followUp, 10);
  return c;
}

async function notify(env, contact) {
  if (!env.NOTIFY_WEBHOOK_URL) return;
  const text = `New enquiry from ${contact.name} <${contact.email}>:\n${contact.message}`;
  try {
    await fetch(env.NOTIFY_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // `text` works for Slack, `content` for Discord.
      body: JSON.stringify({ text, content: text.slice(0, 1900) }),
    });
  } catch (e) {
    console.error('notify failed', e);
  }
}

const toCsv = (rows) => {
  const cols = ['createdAt', 'name', 'email', 'phone', 'company', 'status', 'value', 'followUp', 'tags', 'message', 'notes'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return [cols.join(','), ...rows.map((r) => cols.map((c) =>
    esc(c === 'tags' ? (r.tags || []).join(' ') : c === 'notes' ? (r.notes || []).map((n) => n.text).join(' | ') : r[c])
  ).join(','))].join('\n');
};

// ---- GitHub sign-in for the CMS (OAuth, Decap/Sveltia popup protocol) ----
// Needs GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET from a GitHub OAuth app whose
// callback URL is https://<your site>/api/callback.
const SCOPES = new Set(['repo', 'public_repo', 'user', 'read:user', 'user:email']);

const html = (body, status = 200, headers = {}) =>
  new Response(`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex"><title>Sign in</title>${body}`, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const getCookie = (request, name) =>
  (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(name + '='))?.slice(name.length + 1) || '';

// Sends the result to the CMS window that opened this popup, same origin only.
function popupResult(status, payload, extraHeaders = {}) {
  const msg = JSON.stringify(`authorization:github:${status}:${JSON.stringify(payload)}`).replace(/</g, '\\u003c');
  const text = status === 'success' ? 'Signed in. You can close this window.' : String(payload.error || 'Sign-in failed.');
  return html(`<p>${text.replace(/[<>&]/g, '')}</p><script>
(() => {
  const o = window.opener; if (!o) return;
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.data !== 'authorizing:github') return;
    o.postMessage(${msg}, location.origin);
  });
  o.postMessage('authorizing:github', location.origin);
})();
</script>`, 200, extraHeaders);
}

async function handleOAuth(request, step, env) {
  const url = new URL(request.url);
  const id = env.GITHUB_CLIENT_ID, secret = env.GITHUB_CLIENT_SECRET;
  if (!id || !secret) {
    return popupResult('error', { provider: 'github', error: 'GitHub sign-in is not set up for this site. Close this window and use "Sign In Using Access Token", or see README → "GitHub sign-in".' });
  }
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  const cookie = 'artizt_oauth_state';

  if (step === 'auth') {
    const scope = (url.searchParams.get('scope') || 'repo').split(/[\s,]+/).filter((s) => SCOPES.has(s)).join(',') || 'repo';
    const state = crypto.randomUUID();
    const target = new URL('https://github.com/login/oauth/authorize');
    target.searchParams.set('client_id', id);
    target.searchParams.set('redirect_uri', `${url.origin}/api/callback`);
    target.searchParams.set('scope', scope);
    target.searchParams.set('state', state);
    return new Response(null, {
      status: 302,
      headers: {
        location: target.toString(),
        'cache-control': 'no-store',
        'set-cookie': `${cookie}=${state}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=600${secure}`,
      },
    });
  }

  // step === 'callback'
  const clear = { 'set-cookie': `${cookie}=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0${secure}` };
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  if (!code || !state || !safeEqual(state, getCookie(request, cookie))) {
    return popupResult('error', { provider: 'github', error: 'Sign-in expired or was tampered with. Please try again.' }, clear);
  }
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: id, client_secret: secret, code, redirect_uri: `${url.origin}/api/callback` }),
  }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!data.access_token) {
    return popupResult('error', { provider: 'github', error: `GitHub refused the sign-in${data.error ? ` (${data.error})` : ''}.` }, clear);
  }
  return popupResult('success', { token: data.access_token, provider: 'github' }, clear);
}

/**
 * @param {Request} request
 * @param {string} path  path after /api/, e.g. "contact" or "crm/contacts/abc"
 * @param {{get,put,del,all}|null} store
 * @param {Record<string,string>} env
 */
export async function handleApi(request, path, store, env = {}) {
  const method = request.method.toUpperCase();
  const parts = path.replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);

  if (parts[0] === 'health') {
    return json({ ok: true, storage: !!store, adminConfigured: !!env.ADMIN_PASSWORD });
  }

  if ((parts[0] === 'auth' || parts[0] === 'callback') && method === 'GET') {
    return handleOAuth(request, parts[0], env);
  }

  if (!store) {
    return json({ error: 'Storage is not configured. See README → "Storage".' }, 503);
  }

  // Public: contact form
  if (parts[0] === 'contact' && method === 'POST') {
    const body = await readBody(request);
    if (body.website) return json({ ok: true }); // honeypot – silently drop bots
    const name = clip(body.name, MAX.name);
    const email = clip(body.email, MAX.email);
    const message = clip(body.message, MAX.message);
    if (!name || !isEmail(email) || !message) {
      return json({ error: 'Please fill in name, a valid email and a message.' }, 400);
    }
    const now = new Date().toISOString();
    const contact = {
      id: newId(), name, email, message,
      phone: clip(body.phone, MAX.phone), company: clip(body.company, MAX.company),
      source: 'website', status: 'new', tags: [], notes: [], value: 0, followUp: '',
      createdAt: now, updatedAt: now,
    };
    await store.put(contact.id, contact);
    await notify(env, contact);
    // Plain HTML form fallback (no JS): redirect back.
    if (!(request.headers.get('accept') || '').includes('application/json')) {
      return new Response(null, { status: 303, headers: { location: '/?sent=1#contact' } });
    }
    return json({ ok: true });
  }

  // Admin: CRM
  if (parts[0] === 'crm') {
    if (!env.ADMIN_PASSWORD) return json({ error: 'ADMIN_PASSWORD is not set on the server.' }, 503);
    if (!authorized(request, env)) return json({ error: 'Unauthorized' }, 401);

    const [, resource, id, sub] = parts;
    if (resource === 'contacts') {
      if (!id && method === 'GET') {
        const all = (await store.all()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        return json({ contacts: all, statuses: STATUSES });
      }
      if (!id && method === 'POST') {
        const body = await readBody(request);
        const now = new Date().toISOString();
        const c = sanitizeContact(body, {
          id: newId(), status: 'new', tags: [], notes: [], value: 0, followUp: '', source: 'manual', createdAt: now,
        });
        if (!c.name && !c.email) return json({ error: 'Name or email is required.' }, 400);
        c.updatedAt = now;
        await store.put(c.id, c);
        return json({ contact: c }, 201);
      }
      if (id === 'export.csv' && method === 'GET') {
        return new Response(toCsv(await store.all()), {
          headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="contacts.csv"' },
        });
      }
      if (id) {
        const existing = await store.get(id);
        if (!existing) return json({ error: 'Not found' }, 404);
        if (method === 'GET') return json({ contact: existing });
        if (method === 'DELETE') { await store.del(id); return json({ ok: true }); }
        if (sub === 'notes' && method === 'POST') {
          const body = await readBody(request);
          const text = clip(body.text, MAX.note);
          if (!text) return json({ error: 'Empty note' }, 400);
          existing.notes = [...(existing.notes || []), { at: new Date().toISOString(), text }];
          existing.updatedAt = new Date().toISOString();
          await store.put(id, existing);
          return json({ contact: existing });
        }
        if (method === 'PATCH' || method === 'PUT') {
          const c = sanitizeContact(await readBody(request), existing);
          c.updatedAt = new Date().toISOString();
          await store.put(id, c);
          return json({ contact: c });
        }
      }
    }
  }

  return json({ error: 'Not found' }, 404);
}
