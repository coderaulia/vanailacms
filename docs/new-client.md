# Start A New Client Site

From this repo to a live client website. Every client gets their own copy, their own database and their own passwords.

## 1. Copy The Repo

```bash
git clone https://github.com/coderaulia/vanailacms.git client-name
cd client-name
rm -rf .git
git init -b main
npm install
cp .env.example .env.local
npm run dev
```

The site runs at `http://localhost:3000` with sample content. Removing `.git` starts the client project with its own history, so nothing can be pushed back to this repo by accident. Create an empty private repo for the client and push to that one.

On GitHub you can do the same without the command line: turn on **Settings → General → Template repository** here once, then press **Use this template** for each client.

## 2. Make It The Client's

| What | Where |
| --- | --- |
| Name in the admin, contact form topics | `src/config/site-profile.ts` |
| Colours, type, spacing | variables at the top of `src/app/site.css` |
| Browser icon, default share picture | `public/icon.svg`, `public/favicon.ico`, `public/og-default.jpg` |
| Buttons and small labels | `messages/en.json`, `messages/id.json` |
| Contact form topics in both languages | `contact.topics` in the same two files |
| Texts, menus, logo, posts, projects | the admin, once the site is live |
| Indonesian version of the texts | `messages/content.id.json` |

Run `npm run check` afterwards. It fails when a translation, picture or link in the sample content is missing.

## 3. Create The Database

Use a new project for every client. Both of these have a free plan.

**Supabase** (database and picture storage in one place)

1. Create a project. Open **Connect** and copy two addresses:
   - for `DATABASE_URL`: the *transaction pooler* (port 6543) on Vercel, or the *session pooler* (port 5432) on a normal server
   - for `DATABASE_URL_MIGRATION`: the *session pooler* (port 5432)
2. Create a public storage bucket called `cms-media`.
3. Copy the project URL and the service role key from the API settings.

**Neon** (database only): copy the pooled address for `DATABASE_URL` and the direct one for `DATABASE_URL_MIGRATION`. Pictures then need Cloudflare R2 or Supabase Storage.

## 4. Fill In The Settings

Put these in `.env.local` for the next step, and later in the hosting panel. Never commit them.

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | the real address, such as `https://client.com` |
| `DATABASE_URL` | from step 3 |
| `DATABASE_URL_MIGRATION` | from step 3 |
| `CMS_ADMIN_EMAIL`, `CMS_ADMIN_PASSWORD`, `CMS_ADMIN_NAME` | the first admin account |
| `PASSWORD_PEPPER` | a new random text: `openssl rand -hex 32` |
| `TRUSTED_PROXY_COUNT` | `1` on Vercel, or behind Cloudflare or nginx |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | from step 3 |
| `CMS_DB_POOL_MAX` | `1` on Vercel, `2` on small hosting |

Keep `PASSWORD_PEPPER` somewhere safe. When it changes, nobody can sign in with their old password.

## 5. Set Up The Tables

With the values from step 4 in `.env.local`:

```bash
npm run db:migrate
npm run db:seed:file
npm run db:enable-rls   # Supabase only
```

The first command creates the tables, the second fills in the sample content with the address from `NEXT_PUBLIC_SITE_URL`. The third closes Supabase's public API to these tables; without it, anyone with the public key could read messages and accounts.

The sample content comes from `data/default-content.json`. If you ran the site without a database before, your local copy in `data/content.json` is used instead, with the changes you made there. Delete that file to start from the samples again.

`db:seed:file` replaces all content. Run it only once, before the client starts editing.

## 6. Put It Online

**Vercel**

1. **Add New → Project**, and import the client's repo. Next.js is recognised by itself.
2. Add the values from step 4 under **Environment Variables**, then deploy.
3. Add the client's domain under **Settings → Domains** and set the DNS records it shows.

Good to know:

- The free Hobby plan is only for personal, non-commercial sites. It suits a demo; a client's business site needs Pro.
- Vercel does not keep files written by the site, so the database and picture storage are required.
- Uploads through Vercel stop at 4.5 MB by default, although the CMS allows 10 MB. Make pictures smaller first.

**A server or Hostinger**: build with `npm install && npm run build`, start with `npm run start`, Node 22.23.4 or newer. See [Supabase + Hostinger setup](./supabase-hostinger-setup.md).

## 7. Before You Hand Over

- [ ] Sign in at `/admin/login` and change the first password
- [ ] **Settings**: name, address, email, logo and menus are the client's
- [ ] Sample posts, projects and pages are rewritten or deleted
- [ ] Privacy policy and terms are the client's own, and checked
- [ ] A message sent with the contact form shows up under **Contact Leads**
- [ ] A picture can be uploaded in **Media Library**, and is still there after a new deploy
- [ ] `/sitemap.xml` and `/robots.txt` show the real address
- [ ] The client has their own account with the `editor` or `admin` role
- [ ] One backup is downloaded from **Data & Backup**

## Updating The Database Later

After a change in `src/db/schema.ts`, run `npm run db:generate`, commit the new file in `drizzle/`, and run `npm run db:migrate` for each client.

`npm run db:reseed` deletes everything and starts over. Never run it for a live client.
