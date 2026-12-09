// Upstash Redis over REST (used on Vercel via the Marketplace integration).
export function upstashStore(env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  const KEY = 'artizt:contacts';
  const cmd = async (...args) => {
    const r = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(args),
    });
    const data = await r.json();
    if (data.error) throw new Error(data.error);
    return data.result;
  };
  return {
    get: async (id) => { const v = await cmd('HGET', KEY, id); return v ? JSON.parse(v) : null; },
    put: (id, v) => cmd('HSET', KEY, id, JSON.stringify(v)),
    del: (id) => cmd('HDEL', KEY, id),
    async all() {
      const flat = (await cmd('HGETALL', KEY)) || [];
      const out = [];
      for (let i = 1; i < flat.length; i += 2) out.push(JSON.parse(flat[i]));
      return out;
    },
  };
}
