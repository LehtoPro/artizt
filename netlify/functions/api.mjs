// Netlify Function entry
import { handleApi } from '../../src/core.js';
import { blobsStore } from '../../src/adapters/netlify-blobs.js';

export default async (request) => {
  const url = new URL(request.url);
  return handleApi(request, url.pathname.replace(/^\/api\/?/, ''), blobsStore(), {
    ADMIN_PASSWORD: Netlify.env.get('ADMIN_PASSWORD'),
    NOTIFY_WEBHOOK_URL: Netlify.env.get('NOTIFY_WEBHOOK_URL'),
  });
};

export const config = { path: '/api/*' };
