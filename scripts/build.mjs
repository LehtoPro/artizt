// Zero-dependency static build: content/*.json -> dist/
import { readFileSync, readdirSync, writeFileSync, mkdirSync, cpSync, rmSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const readDir = (d) => existsSync(d)
  ? readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => ({ slug: f.slice(0, -5), ...readJson(join(d, f)) }))
  : [];

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeUrl = (u) => (/^(https?:|mailto:|tel:|\/)/i.test(String(u || '').trim()) ? esc(u) : '#');
const paragraphs = (t) => String(t || '').split(/\n\s*\n/).map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
const safeColor = (c) => (/^#[0-9a-f]{3,8}$/i.test(c || '') ? c : '#e4572e');

const profile = readJson(join(root, 'content/profile.json'));
const works = readDir(join(root, 'content/works')).sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || String(b.year).localeCompare(String(a.year)));
const today = new Date().toISOString().slice(0, 10);
const events = readDir(join(root, 'content/events')).filter((e) => (e.date || '') >= today).sort((a, b) => a.date.localeCompare(b.date));

// ---- Detect the GitHub repo for the CMS backend ----
function detectRepo() {
  const env = process.env;
  if (env.GITHUB_REPO) return env.GITHUB_REPO;
  if (env.VERCEL_GIT_REPO_OWNER && env.VERCEL_GIT_REPO_SLUG) return `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}`;
  const fromUrl = (u) => (u || '').match(/github\.com[/:]([^/]+\/[^/.]+?)(?:\.git)?\/?$/)?.[1];
  const r = fromUrl(env.REPOSITORY_URL); // Netlify
  if (r) return r;
  try { return fromUrl(execSync('git remote get-url origin', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()); } catch { return null; }
}
function detectBranch() {
  const env = process.env;
  const b = env.CMS_BRANCH || env.VERCEL_GIT_COMMIT_REF || env.HEAD || env.WORKERS_CI_BRANCH;
  if (b) return b;
  try { return execSync('git rev-parse --abbrev-ref HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return 'main'; }
}
const repo = detectRepo() || 'OWNER/REPO';
const branch = detectBranch() || 'main';

// ---- Render ----
const accent = safeColor(profile.accent);
const name = esc(profile.name);
const desc = esc(profile.tagline || profile.role || '');

const worksHtml = works.length ? `
<section id="works" class="section">
  <h2>Works</h2>
  <div class="grid">
    ${works.map((w) => `<figure class="work">
      <img src="${safeUrl(w.image)}" alt="${esc(w.title)}" loading="lazy">
      <figcaption><strong>${esc(w.title)}</strong>${w.year ? ` <span>${esc(w.year)}</span>` : ''}${w.description ? `<small>${esc(w.description)}</small>` : ''}</figcaption>
    </figure>`).join('\n    ')}
  </div>
</section>` : '';

const fmtDate = (d) => { try { return new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return esc(d); } };
const eventsHtml = events.length ? `
<section id="events" class="section">
  <h2>Upcoming</h2>
  <ul class="events">
    ${events.map((e) => `<li><time datetime="${esc(e.date)}">${esc(fmtDate(e.date))}</time><div><strong>${e.url ? `<a href="${safeUrl(e.url)}">${esc(e.title)}</a>` : esc(e.title)}</strong><span>${esc(e.venue)}</span></div></li>`).join('\n    ')}
  </ul>
</section>` : '';

const linksHtml = (profile.links || []).filter((l) => l.url).map((l) => `<a class="pill" href="${safeUrl(l.url)}" rel="me noopener" target="_blank">${esc(l.label || l.url)}</a>`).join('');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${name}${profile.role ? ' – ' + esc(profile.role) : ''}</title>
<meta name="description" content="${desc}">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${desc}">
${profile.avatar ? `<meta property="og:image" content="${safeUrl(profile.avatar)}">` : ''}
<link rel="stylesheet" href="/style.css">
<style>:root{--accent:${accent}}</style>
</head>
<body>
<header class="hero">
  ${profile.avatar ? `<img class="avatar" src="${safeUrl(profile.avatar)}" alt="${name}">` : ''}
  <div>
    <p class="eyebrow">${esc(profile.role)}${profile.location ? ' · ' + esc(profile.location) : ''}</p>
    <h1>${name}</h1>
    <p class="tagline">${esc(profile.tagline)}</p>
    <nav class="links">${linksHtml}<a class="pill solid" href="#contact">Contact</a></nav>
  </div>
</header>
<main>
<section id="about" class="section about">${paragraphs(profile.bio)}</section>
${worksHtml}
${eventsHtml}
<section id="contact" class="section contact">
  <h2>${esc(profile.contact_title || 'Contact')}</h2>
  <p>${esc(profile.contact_text || '')}</p>
  <form id="contact-form" method="post" action="/api/contact">
    <div class="row">
      <label>Name<input name="name" required maxlength="120" autocomplete="name"></label>
      <label>Email<input name="email" type="email" required maxlength="200" autocomplete="email"></label>
    </div>
    <label>Message<textarea name="message" rows="5" required maxlength="5000"></textarea></label>
    <label class="hp" aria-hidden="true">Website<input name="website" tabindex="-1" autocomplete="off"></label>
    <button type="submit">Send message</button>
    <p class="status" role="status"></p>
  </form>
  ${profile.email ? `<p class="small">Or email <a href="mailto:${esc(profile.email)}">${esc(profile.email)}</a></p>` : ''}
</section>
</main>
<footer><span>© ${new Date().getFullYear()} ${name}</span><a href="https://artizt.net">Made with artizt</a></footer>
<script src="/contact.js" defer></script>
</body>
</html>`;

// ---- Write ----
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'public'), out, { recursive: true });
writeFileSync(join(out, 'index.html'), html);

const cmsConfig = readFileSync(join(root, 'cms.config.yml'), 'utf8')
  .replace('repo: __REPO__', `repo: ${repo}`)
  .replace('branch: __BRANCH__', `branch: ${branch}`);
writeFileSync(join(out, 'admin/cms/config.yml'), cmsConfig);

console.log(`✓ Built ${works.length} works, ${events.length} upcoming events → dist/  (CMS repo: ${repo}@${branch})`);
if (repo === 'OWNER/REPO') console.warn('! Could not detect GitHub repo. Set GITHUB_REPO=owner/name to enable the CMS.');
