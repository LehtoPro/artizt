// Cloudflare Workers KV store
export function kvStore(kv) {
  if (!kv) return null;
  const P = 'contact:';
  return {
    get: (id) => kv.get(P + id, 'json'),
    put: (id, v) => kv.put(P + id, JSON.stringify(v)),
    del: (id) => kv.delete(P + id),
    async all() {
      const out = [];
      let cursor;
      do {
        const res = await kv.list({ prefix: P, cursor });
        const vals = await Promise.all(res.keys.map((k) => kv.get(k.name, 'json')));
        out.push(...vals.filter(Boolean));
        cursor = res.list_complete ? null : res.cursor;
      } while (cursor);
      return out;
    },
  };
}
