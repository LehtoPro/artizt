// Single place to configure the template repository.
const REPO = 'https://github.com/laurilehto/artizt';

const enc = encodeURIComponent;
const links = {
  vercel: 'https://vercel.com/new/clone?' + [
    'repository-url=' + enc(REPO),
    'project-name=my-artist-profile',
    'repository-name=my-artist-profile',
    'env=ADMIN_PASSWORD',
    'envDescription=' + enc('Password for the CRM at /admin/crm'),
    'envLink=' + enc(REPO + '#after-deploying'),
    'stores=' + enc(JSON.stringify([{ type: 'integration', integrationSlug: 'upstash', productSlug: 'upstash-kv', protocol: 'storage' }])),
  ].join('&'),
  netlify: 'https://app.netlify.com/start/deploy?repository=' + REPO,
  cloudflare: 'https://deploy.workers.cloudflare.com/?url=' + REPO,
};

document.querySelectorAll('[data-host]').forEach((a) => { a.href = links[a.dataset.host]; a.target = '_blank'; a.rel = 'noopener'; });
document.querySelectorAll('[data-repo-link]').forEach((a) => { a.href = REPO; });
