// Cloudflare Workers entry: static assets from ./dist, /api/* handled here.
import { handleApi } from './src/core.js';
import { kvStore } from './src/adapters/cloudflare-kv.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, url.pathname.slice(5), kvStore(env.CRM), env);
    }
    return env.ASSETS.fetch(request);
  },
};
