# artizt

A fast, beautiful profile site for artists – with a built-in **CMS** (edit your content in the browser) and a simple **CRM** (contact form → leads, statuses, notes, follow-ups, CSV export).

Deploy your own copy in one click. No coding needed.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FLehtoPro%2Fartizt&project-name=my-artist-profile&repository-name=my-artist-profile&env=ADMIN_PASSWORD&envDescription=Password%20for%20the%20CRM%20at%20%2Fadmin%2Fcrm&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22upstash%22%2C%22productSlug%22%3A%22upstash-kv%22%2C%22protocol%22%3A%22storage%22%7D%5D)
[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/LehtoPro/artizt)
[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/LehtoPro/artizt)

Or start at **[artizt.net](https://artizt.net)**.

## What you get

| | |
|---|---|
| **Profile site** | Bio, works gallery, upcoming events, links, contact form. Light/dark mode, mobile-friendly, no tracking. |
| **CMS** – `/admin/cms` | [Sveltia CMS](https://github.com/sveltia/sveltia-cms). Edits are committed to your GitHub repo and your host rebuilds the site automatically. |
| **CRM** – `/admin/crm` | Every contact-form message becomes a contact. Track status (new → contacted → negotiating → booked → done), deal value, follow-up date, tags and notes. Add contacts manually, export CSV. |

## Templates

Pick a look in the CMS under *Profile → Template* (or set `"template"` in `content/profile.json`):

| Template | Look |
|---|---|
| `classic` (default) | Warm paper tones, serif headings, round portrait. |
| `canvas` | A full-width hero image behind your name, gallery-style works. Set *Profile → Hero image* (wide, 2000 px+); without one, your first work is used. |
| `studio` | A modern take on Classic: bold sans-serif type, sticky menu, card layout with a featured first work. |

All templates support light and dark mode and use your accent colour. Try one locally with `TEMPLATE=canvas npm run dev`.

## After deploying

1. **Open `/admin/`** on your new site.
2. **Content:** go to *Content*, choose *Sign in with token*, and paste a GitHub
   [fine-grained personal access token](https://github.com/settings/personal-access-tokens/new)
   with access to *only your new repository* and **Contents: Read and write**.
3. **Contacts:** go to *Contacts* and sign in with the `ADMIN_PASSWORD` you chose during deploy.

### Where CRM data is stored

| Host | Storage | Setup |
|---|---|---|
| Vercel | Upstash Redis (Vercel Marketplace, free tier) | Created by the deploy button. If you skipped it: *Project → Storage → Upstash → Redis → Connect*, then redeploy. |
| Netlify | Netlify Blobs | Automatic. |
| Cloudflare | Workers KV (`CRM` binding) | Created by the deploy button. |

CRM data never goes into your Git repository.

### Optional settings (environment variables)

| Variable | Purpose |
|---|---|
| `ADMIN_PASSWORD` | **Required** for the CRM. Use a long, unique password. |
| `NOTIFY_WEBHOOK_URL` | Slack or Discord webhook – get a message for every new enquiry. |
| `GITHUB_REPO` | `owner/name` – only needed if the CMS can't detect your repo automatically. |
| `CMS_BRANCH` | Branch the CMS commits to (default: the deployed branch). |

On Cloudflare, add variables under *Worker → Settings → Variables and Secrets* (use *Secret* for `ADMIN_PASSWORD`); `GITHUB_REPO` / `CMS_BRANCH` go under *Settings → Build → Variables*.

## Editing locally

```bash
npm run dev        # http://localhost:8787  (CRM password: dev, in-memory data)
npm test           # API tests
```

Content lives in `content/` as JSON, images in `public/uploads/`. Shared styles are in `public/style.css`, each template's in `public/templates/`. The build (`scripts/build.mjs`) has no dependencies.

## This repository

The repo root is the **profile template** – that's what the deploy buttons copy.
The **artizt.net** landing page lives in [`www/`](www/) (plain static HTML, no build step).

To deploy artizt.net itself: create a project on any host from this repo and set
**Root / Base directory = `www`**, no build command. The template repo URL used by the
buttons is set in `www/deploy.js`.

If you deployed your own profile from the template, you can delete the `www/` folder – your site doesn't use it.

## How it's built

```
content/            profile.json, works/*.json, events/*.json  ← edited by the CMS
public/             static assets, /admin (hub, CMS, CRM UI)
scripts/build.mjs   renders dist/ and writes the CMS config
src/core.js         contact + CRM API (Web standard Request/Response)
src/adapters/       Upstash (Vercel), Netlify Blobs, Cloudflare KV, memory
api/index.js        Vercel entry      netlify/functions/api.mjs  Netlify entry
worker.js           Cloudflare entry  vercel.json · netlify.toml · wrangler.jsonc
www/                artizt.net landing page (not part of your profile site)
```

## Security notes

- The CRM API requires `Authorization: Bearer <ADMIN_PASSWORD>`; without a password set the CRM is disabled.
- The contact form has a honeypot field and input limits. For heavy spam, add your host's bot protection (Vercel Firewall, Netlify, Cloudflare Turnstile/WAF).
- `/admin` pages are `noindex`. The CMS token is stored only in your browser.

MIT licensed.
