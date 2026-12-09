// Vercel Function entry. vercel.json rewrites /api/:path* -> /api?__path=:path*
import { handleApi } from '../src/core.js';
import { upstashStore } from '../src/adapters/upstash.js';

async function handler(request) {
  const url = new URL(request.url);
  const path = url.searchParams.get('__path') ?? url.pathname.replace(/^\/api\/?/, '');
  return handleApi(request, path, upstashStore(process.env), process.env);
}

export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const PUT = handler;
export const DELETE = handler;
