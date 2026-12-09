// Netlify Blobs store (zero config on Netlify)
import { getStore } from '@netlify/blobs';

export function blobsStore() {
  const s = getStore({ name: 'crm', consistency: 'strong' });
  return {
    get: (id) => s.get(id, { type: 'json' }),
    put: (id, v) => s.setJSON(id, v),
    del: (id) => s.delete(id),
    async all() {
      const { blobs } = await s.list();
      const vals = await Promise.all(blobs.map((b) => s.get(b.key, { type: 'json' })));
      return vals.filter(Boolean);
    },
  };
}
