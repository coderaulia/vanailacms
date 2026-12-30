# Vanaila CMS

A company website with its own admin, built with Next.js App Router, TypeScript and Drizzle ORM. Install it, change the sample texts, and it is yours.

The front end has a home page made of blocks, about, services, portfolio, blog, contact and legal pages, in English and Indonesian. All sample texts and pictures are made up; replace them before you publish.

The app ships with editable public pages, blog, portfolio/case studies, media management, SEO controls, contact leads, analytics, audit logs, revision restore, scheduled publishing, and role-based admin access.

## Production Stack

- Next.js 16.2 App Router and React 19
- TypeScript strict mode
- Drizzle ORM with PostgreSQL-compatible databases
- Local JSON persistence for development fallback
- Managed media storage through Cloudflare R2 or Supabase Storage
- Plain CSS for the public site, Tailwind CSS 3.4 for the admin
- Vitest for the test baseline

## Production Requirements

Use managed services for production:

- PostgreSQL-compatible database, recommended Supabase Postgres
- Managed object storage, recommended Cloudflare R2 or Supabase Storage
- Node.js >= 22.23.4 (LTS) or >= 24.22.1 (Node 20 is EOL and unpatched against CVE-2026-111497)
- HTTPS public site URL

Required environment variables:

```bash
NEXT_PUBLIC_SITE_URL=https://your-domain.com
CMS_ADMIN_EMAIL=admin@example.com
CMS_ADMIN_PASSWORD=strong-password
CMS_ADMIN_NAME=Administrator
PASSWORD_PEPPER=long-random-secret-32-plus-chars
DATABASE_URL=postgres-runtime-url
```

Recommended production variables:

```bash
DATABASE_URL_MIGRATION=postgres-migration-url
CMS_DB_POOL_MAX=2
CMS_STORAGE_QUOTA_MB=10000
TRUSTED_PROXY_COUNT=1
```

For media storage, configure either R2 or Supabase. R2 is preferred when bandwidth cost matters.

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open:

- Public site: `http://localhost:3000`
- Admin login: `http://localhost:3000/admin/login`

File mode works when `DATABASE_URL` is not set: the public site runs from a local file. The admin needs a database, because the accounts are stored there. Without one, the sign-in page says so. Use file mode to look around only; production should use database mode.

## Signing In

- **Forgot password:** the sign-in page emails a link that works once, for 30 minutes. Set `RESEND_API_KEY` and `EMAIL_FROM` (a sender on a domain verified in [Resend](https://resend.com)). The link uses `NEXT_PUBLIC_SITE_URL`, so set that to the real address of the site.
- **Without email:** run this where `DATABASE_URL` and `PASSWORD_PEPPER` match the site. It prints a new password once and signs the account out everywhere.

  ```bash
  npm run admin:reset-password -- someone@site.com
  ```

  Add `--disable-2fa` if the person also lost their authenticator app and recovery codes.
- **Two-step login:** accounts that have it on are asked for a code after the password. A password reset does not turn it off.

## New Client

Follow [Start a new client site](./docs/new-client.md): copy the repo, make it the client's, create a database and put it online.

## Make It Yours

| What | Where |
| --- | --- |
| Name, logo, menus, contact details, search settings | Admin → Settings |
| Page texts and home page blocks | Admin → Pages |
| Colours, type and spacing | the variables at the top of `src/app/site.css` |
| Name in the admin, contact form topics | `src/config/site-profile.ts` |
| Buttons and small labels | `messages/en.json`, `messages/id.json` |
| Indonesian version of the page texts | `messages/content.id.json` |
| Browser icon and default share picture | `public/icon.svg`, `public/favicon.ico`, `public/og-default.jpg` |

`messages/content.id.json` pairs each English text with its Indonesian one. When you change a text in the admin, the Indonesian page shows the new text as you wrote it until you add its translation there.

## Database And Media Setup

For a new production environment:

```bash
npm run db:migrate
npm run db:seed:file
```

The admin, the contact form, team accounts and analytics need the database.

To move uploaded files from the server to Supabase Storage, preview first:

```bash
npm run media:migrate:supabase:dry
```

Run the real media migration only after the storage bucket and public URL are confirmed:

```bash
npm run media:migrate:supabase
```

For direct schema sync during development, use:

```bash
npm run db:push
```

## Verify A Release

Run the full local gate before deployment:

```bash
npm run check
npm run build
```

Optional size checks:

```bash
npm run audit:src
npm run build:audit
```

Expected production validation:

- ESLint passes
- TypeScript passes
- Vitest passes
- Next production build succeeds
- `/`, `/admin/login`, `/sitemap.xml`, and `/robots.txt` load correctly

## Deployment Checklist

1. Set production environment variables.
2. Run migrations against the production database.
3. Seed initial content if needed.
4. Configure R2 or Supabase Storage for uploads.
5. Rotate bootstrap admin credentials after first login.
6. Confirm at least one `super_admin` user exists.
7. Verify Dashboard, Settings, Media, Team, Analytics, and Audit Log.
8. Verify image uploads and revision restore.
9. Confirm sitemap, robots, metadata, and indexing settings.
10. Run a final `npm run check` and `npm run build`.

## Common Commands

```bash
npm run dev
npm run build
npm run start
npm run check
npm run test
npm run db:migrate
npm run db:seed:file
```

## Documentation

- [Docs index](./docs/README.md)
- [Start a new client site](./docs/new-client.md)
- [Deployment handoff](./docs/deployment-handoff.md)
- [Admin usage guide](./docs/admin-usage.md)
- [Technical reference](./docs/technical-reference.md)
- [Supabase + Hostinger setup](./docs/supabase-hostinger-setup.md)
- [Security hardening notes](./docs/security-hardening.md)

## Operational Notes

- Do not rely on local disk for long-term production uploads.
- Do not use local JSON persistence for client production; it is a development fallback only.
- Keep database and storage credentials least-privilege where possible.
- Add upstream WAF/CDN rate limiting for public launch.
- Back up database content and media references before major imports.
- Keep framework dependencies current and run `npm audit --omit=dev --audit-level=high` before handoff.
- SEO performance still depends on content quality, not only technical output.
