(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (d) => (d ? new Date(d).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');
  const KEY = 'artizt-crm-pw';
  let pw = sessionStorage.getItem(KEY) || '';
  let contacts = [], statuses = [], selected = null, filter = '';

  async function api(path, opts = {}) {
    const res = await fetch('/api/crm/' + path, {
      ...opts,
      headers: { authorization: 'Bearer ' + pw, 'content-type': 'application/json', accept: 'application/json', ...(opts.headers || {}) },
    });
    if (res.status === 401) { logout('Wrong password.'); throw new Error('Unauthorized'); }
    const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
    if (!res.ok) throw new Error(data.error || res.statusText);
    return data;
  }

  function logout(msg = '') {
    pw = ''; sessionStorage.removeItem(KEY);
    $('#app').hidden = true; $('#login').hidden = false; $('#login-err').textContent = msg;
  }

  async function load() {
    const data = await api('contacts');
    contacts = data.contacts; statuses = data.statuses;
    $('#login').hidden = true; $('#app').hidden = false;
    renderList();
    if (selected) renderDetail(contacts.find((c) => c.id === selected));
  }

  function renderList() {
    const q = $('#q').value.trim().toLowerCase();
    const counts = Object.fromEntries(statuses.map((s) => [s, 0]));
    contacts.forEach((c) => counts[c.status] !== undefined && counts[c.status]++);
    $('#stats').innerHTML = `<button class="chip ${!filter ? 'on' : ''}" data-f="">All ${contacts.length}</button>` +
      statuses.map((s) => `<button class="chip ${filter === s ? 'on' : ''}" data-f="${s}">${s} ${counts[s]}</button>`).join('');
    const list = contacts.filter((c) => (!filter || c.status === filter) &&
      (!q || [c.name, c.email, c.company, c.message, ...(c.tags || [])].join(' ').toLowerCase().includes(q)));
    $('#items').innerHTML = list.map((c) => `
      <button class="item ${c.id === selected ? 'sel' : ''}" data-id="${esc(c.id)}">
        <div class="row1"><strong>${esc(c.name || c.email)}</strong><span class="badge s-${esc(c.status)}">${esc(c.status)}</span></div>
        <small>${esc(fmt(c.createdAt))}${c.followUp ? ' · follow up ' + esc(c.followUp) : ''}</small>
        <p>${esc(c.message)}</p>
      </button>`).join('') || '<p style="padding:14px;color:var(--muted)">No contacts yet.</p>';
  }

  function renderDetail(c) {
    if (!c) { $('#detail').innerHTML = '<p class="empty">Select a contact</p>'; return; }
    $('#detail').innerHTML = `
      <h2>${esc(c.name || '(no name)')}</h2>
      <div><a href="mailto:${esc(c.email)}">${esc(c.email)}</a>${c.phone ? ' · ' + esc(c.phone) : ''}</div>
      <small style="color:var(--muted)">Added ${esc(fmt(c.createdAt))} via ${esc(c.source)}</small>
      ${c.message ? `<div class="msg">${esc(c.message)}</div>` : ''}
      <form id="edit" class="grid2">
        <label>Status<select name="status">${statuses.map((s) => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label>Follow-up date<input type="date" name="followUp" value="${esc(c.followUp)}"></label>
        <label>Name<input name="name" value="${esc(c.name)}"></label>
        <label>Email<input name="email" value="${esc(c.email)}"></label>
        <label>Phone<input name="phone" value="${esc(c.phone)}"></label>
        <label>Company<input name="company" value="${esc(c.company)}"></label>
        <label>Deal value (€)<input type="number" name="value" value="${esc(c.value || 0)}"></label>
        <label>Tags (comma separated)<input name="tags" value="${esc((c.tags || []).join(', '))}"></label>
        <div class="actions"><button class="primary">Save changes</button>
          <a class="btn" href="mailto:${esc(c.email)}?subject=${encodeURIComponent('Re: your enquiry')}">Reply by email</a></div>
      </form>
      <h3>Notes</h3>
      <form id="note" style="display:grid;gap:8px"><textarea name="text" rows="2" placeholder="Add a note (call, meeting, quote sent…)"></textarea><button style="justify-self:start">Add note</button></form>
      <ul class="notes">${(c.notes || []).slice().reverse().map((n) => `<li><time>${esc(fmt(n.at))}</time>${esc(n.text)}</li>`).join('')}</ul>
      <div class="actions"><button class="danger" id="del">Delete contact</button></div>`;

    $('#edit').onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      f.tags = f.tags.split(',').map((t) => t.trim()).filter(Boolean);
      await api('contacts/' + c.id, { method: 'PATCH', body: JSON.stringify(f) });
      await load();
    };
    $('#note').onsubmit = async (e) => {
      e.preventDefault();
      const text = e.target.text.value.trim();
      if (!text) return;
      await api(`contacts/${c.id}/notes`, { method: 'POST', body: JSON.stringify({ text }) });
      await load();
    };
    $('#del').onclick = async () => {
      if (!confirm(`Delete ${c.name || c.email}? This cannot be undone.`)) return;
      await api('contacts/' + c.id, { method: 'DELETE' });
      selected = null; renderDetail(null); await load();
    };
  }

  $('#login').onsubmit = async (e) => {
    e.preventDefault();
    pw = $('#pw').value; sessionStorage.setItem(KEY, pw);
    try { await load(); } catch (err) { if (err.message !== 'Unauthorized') $('#login-err').textContent = err.message; }
  };
  $('#logout').onclick = () => logout();
  $('#q').oninput = renderList;
  $('#stats').onclick = (e) => { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; renderList(); } };
  $('#items').onclick = (e) => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    selected = b.dataset.id; renderList(); renderDetail(contacts.find((c) => c.id === selected));
  };
  $('#add').onclick = () => { $('#add-form').reset(); $('#dlg').showModal(); };
  $('#dlg').onclose = async () => {
    if ($('#dlg').returnValue !== 'save') return;
    const body = Object.fromEntries(new FormData($('#add-form')));
    try { const { contact } = await api('contacts', { method: 'POST', body: JSON.stringify(body) }); selected = contact.id; await load(); }
    catch (err) { alert(err.message); }
  };
  $('#export').onclick = async () => {
    const csv = await api('contacts/export.csv');
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: 'contacts.csv' });
    a.click();
  };

  if (pw) load().catch((err) => logout(err.message === 'Unauthorized' ? '' : err.message)); else logout();
})();
