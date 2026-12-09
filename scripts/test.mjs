import assert from 'node:assert/strict';
import { handleApi } from '../src/core.js';
import { memoryStore } from '../src/adapters/memory.js';

const env = { ADMIN_PASSWORD: 's3cret' };
const store = memoryStore();
const req = (method, body, headers = {}) => new Request('http://x/api', {
  method, headers: { 'content-type': 'application/json', accept: 'application/json', ...headers },
  body: body ? JSON.stringify(body) : undefined,
});
const auth = { authorization: 'Bearer s3cret' };
const call = async (path, method = 'GET', body, headers) => {
  const r = await handleApi(req(method, body, headers), path, store, env);
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, data: ct.includes('json') ? await r.json() : await r.text() };
};

let r = await call('contact', 'POST', { name: 'Maija', email: 'bad', message: 'hi' });
assert.equal(r.status, 400, 'invalid email rejected');
r = await call('contact', 'POST', { name: 'Bot', email: 'b@b.co', message: 'spam', website: 'x' });
assert.equal(r.status, 200); assert.equal((await store.all()).length, 0, 'honeypot drops');
r = await call('contact', 'POST', { name: 'Maija', email: 'maija@example.com', message: 'Commission?' });
assert.equal(r.status, 200);
r = await call('crm/contacts');
assert.equal(r.status, 401, 'auth required');
r = await call('crm/contacts', 'GET', null, { authorization: 'Bearer wrong' });
assert.equal(r.status, 401);
r = await call('crm/contacts', 'GET', null, auth);
assert.equal(r.data.contacts.length, 1);
const id = r.data.contacts[0].id;
r = await call(`crm/contacts/${id}`, 'PATCH', { status: 'booked', tags: ['vip', 'vip', 'gallery'], value: '1200', id: 'hack' }, auth);
assert.equal(r.data.contact.status, 'booked'); assert.deepEqual(r.data.contact.tags, ['vip', 'gallery']);
assert.equal(r.data.contact.value, 1200); assert.equal(r.data.contact.id, id, 'id immutable');
r = await call(`crm/contacts/${id}`, 'PATCH', { status: 'bogus' }, auth);
assert.equal(r.data.contact.status, 'booked', 'invalid status ignored');
r = await call(`crm/contacts/${id}/notes`, 'POST', { text: 'Called, sent quote' }, auth);
assert.equal(r.data.contact.notes.length, 1);
r = await call('crm/contacts', 'POST', { name: 'Gallery X', email: 'g@x.fi' }, auth);
assert.equal(r.status, 201); assert.equal(r.data.contact.source, 'manual');
r = await call('crm/contacts/export.csv', 'GET', null, auth);
assert.match(r.data, /Maija.*booked/s);
r = await call(`crm/contacts/${id}`, 'DELETE', null, auth);
assert.equal((await store.all()).length, 1);
r = await handleApi(req('POST', { name: 'a', email: 'a@b.co', message: 'x' }), 'contact', null, env);
assert.equal(r.status, 503, 'no storage → 503');
r = await handleApi(req('GET', null, auth), 'crm/contacts', store, {});
assert.equal(r.status, 503, 'no password → CRM disabled');
// HTML form fallback redirects
const form = new Request('http://x/api', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'name=A&email=a%40b.co&message=hi' });
r = await handleApi(form, 'contact', store, env);
assert.equal(r.status, 303);
// GitHub sign-in (OAuth) for the CMS
const get = (path, headers = {}) => handleApi(new Request(`https://site.example/api/${path}`, { headers }), path.split('?')[0], null, oauthEnv);
let oauthEnv = {};
r = await get('auth?provider=github&scope=repo,user');
assert.equal(r.status, 200); assert.match(await r.text(), /not set up/, 'no OAuth app → explains token sign-in');
oauthEnv = { GITHUB_CLIENT_ID: 'cid', GITHUB_CLIENT_SECRET: 'sec' };
r = await get('auth?provider=github&scope=repo,user,admin:org');
assert.equal(r.status, 302);
const loc = new URL(r.headers.get('location'));
assert.equal(loc.origin + loc.pathname, 'https://github.com/login/oauth/authorize');
assert.equal(loc.searchParams.get('client_id'), 'cid');
assert.equal(loc.searchParams.get('redirect_uri'), 'https://site.example/api/callback');
assert.equal(loc.searchParams.get('scope'), 'repo,user', 'unknown scopes dropped');
const state = loc.searchParams.get('state');
assert.match(r.headers.get('set-cookie'), new RegExp(`artizt_oauth_state=${state};.*HttpOnly.*Secure`));
r = await get(`callback?code=abc&state=${state}`, { cookie: 'artizt_oauth_state=other' });
const bad = await r.text();
assert.match(bad, /authorization:github:error/, 'state mismatch rejected'); assert.doesNotMatch(bad, /success/);
const realFetch = globalThis.fetch;
globalThis.fetch = async (u, o) => {
  assert.equal(u, 'https://github.com/login/oauth/access_token');
  assert.equal(JSON.parse(o.body).code, 'abc');
  return new Response(JSON.stringify({ access_token: 'gho_</script>x' }), { headers: { 'content-type': 'application/json' } });
};
r = await get(`callback?code=abc&state=${state}`, { cookie: `x=1; artizt_oauth_state=${state}` });
const ok = await r.text();
globalThis.fetch = realFetch;
assert.match(ok, /authorization:github:success/); assert.match(ok, /gho_\\u003c\/script>x/, 'token escaped in HTML');
assert.doesNotMatch(ok, /postMessage\([^)]*'\*'/, 'never posts to any origin');
console.log('✓ all API tests passed');
