# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Dev
npm run dev           # Start dev server (localhost:3000)
npm run build         # Production build
npm run check         # lint + typecheck + test (run before committing)
npm run lint          # ESLint
npm run typecheck     # TypeScript strict check

# Testing
npm run test                                              # Vitest (run once)
npx vitest run src/tests/contentStore.test.ts             # Single test file
npx vitest run --watch                                    # Watch mode

# Database (Drizzle ORM)
npm run db:generate   # Generate migration from schema changes
npm run db:migrate    # Apply migrations
npm run db:push       # Push schema directly (dev, no migration file)
npm run db:studio     # Drizzle Studio UI
npm run db:reseed     # Deletes everything, then migrate + seed
npm run db:enable-rls # Supabase: close its public API to the CMS tables
npm run db:seed:file  # Fill the database with data/content.json or the sample content

# Media
npm run media:migrate:supabase:dry   # Preview local→Supabase media migration
npm run media:migrate:supabase       # Execute local→Supabase media migration

# Bundle / size auditing
npm run analyze       # Bundle analyzer (sets ANALYZE=true)
npm run audit:src     # Report src/ file sizes with gzip estimates
npm run audit:size    # Report build output sizes (raw + gzip)
npm run build:audit   # build + audit:size in one pass
```

## Architecture

Next.js 16 App Router, TypeScript strict, React 19, Drizzle ORM, next-intl, Vitest. Plain CSS on the public site, Tailwind CSS 3.4 in the admin only.

**Two ways to store content**, chosen in `src/features/cms/storeAdapter.ts`:
- `DATABASE_URL` set → PostgreSQL via Drizzle (`dbStore.ts`)
- `DATABASE_URL` not set → local JSON file `data/content.json` (`fileStore.ts`), first filled from `data/default-content.json`

All reads and writes go through `contentStore.ts`. The admin, contact messages, team accounts and analytics need the database; without it the public site still works and the sign-in page says what is missing.

### Key directories

```
src/
  app/
    [locale]/         # Public site: home, [slug] (every CMS page), blog, portfolio
    admin/            # Admin pages
    api/admin/        # REST API (requires auth)
    api/contact/      # Contact form
    site.css          # All public styles
  components/
    site/             # Public components
    admin/ forms/     # Admin interface and editors
  features/cms/       # Core CMS logic: start here for any data or content work
    contentStore.ts   # Read/write API
    publicApi.ts      # Published content only (public pages use this)
    publicCache.ts    # Revalidation after a change
    adminAuth.ts      # Sessions, password hashing, audit logs, lockouts
    validators.ts     # Input validation, null on failure
    types.ts          # Core types
  db/schema.ts        # Tables. After a change: npm run db:generate, and commit drizzle/
  i18n/               # Languages and localize()
  services/           # Env vars, media storage, request security
  config/site-profile.ts  # Name in the admin, contact topics, reserved addresses
```

### Data flow

**Public page:** `app/[locale]/[slug]/page.tsx` → `publicApi` → store → `localize()` → components in `components/site`

**Admin change:** admin page → `fetch('/api/admin/...')` → `assertAdminPermission()` → validator → `contentStore` → revalidation

### Pages

`app/[locale]/[slug]/page.tsx` shows every CMS page: the first section is the page top, the others follow as sections. Some pages get an extra part: service cards on `services`, the form on `contact`, related projects on service pages. A page built by hand can be registered in `src/config/custom-pages.ts`.

The home page is made of blocks (`homeBlocks`): `hero | value_triplet | solutions_grid | why_split | logo_cloud | primary_cta`, each with a theme `light | soft | tint | dark`. They are drawn in `components/site/HomeBlocks.tsx` and edited in `components/forms/HomeBlockFields.tsx`. A new field goes in `types.ts`, `validators.ts` and both of these.

### Public design

- `src/app/site.css`: colours and sizes are variables at the top; classes start with `v-`
- Every call to action uses `components/site/Action.tsx`, which counts the click
- Check changes at 1440, 960 and 390 px wide, in both languages

### Languages

English has no prefix, Indonesian lives under `/id`.

- Fixed words: `messages/en.json` and `messages/id.json`, with the same keys
- CMS content: written in English; `messages/content.id.json` maps each English text (or paragraph) to Indonesian. A text without a translation shows in English
- `src/tests/defaultContent.test.ts` fails when the sample content has a missing translation, a dead link or a missing picture

### Search engines

- `src/features/cms/seo.ts` (titles, canonical, language links), `structuredData.ts` (schema.org), `app/sitemap.ts`, `app/robots.ts`
- `tracking.ts` + `components/GoogleTag.tsx`: Google Ads and Analytics, set in Admin → Settings. Without an id nothing loads. With one, visitors are asked first

Admin styles are in `src/app/globals.css` and `src/app/admin/admin.css`. Below 900px admin tables turn into cards: give each `td` a `data-label` with its column name (`data-actions` for the buttons), and none for the title cell.

### Auth

- Cookie-based sessions (`cms_admin_session`, httpOnly, 7-day TTL)
- scrypt password hashing (100k iterations)
- Roles: `super_admin | admin | editor | analyst` with action-gated permissions (`content:edit`, `settings:manage`, `team:manage`)
- Login lockout after 5 failures (15-min window). Only a successful sign-in, a password reset or the end of a lockout resets the count
- Two-step login: after a correct password, `loginAdminUser` throws `TwoFactorRequiredError` until a code from `features/cms/twoFactor.ts` passes; wrong codes count towards the lockout
- Forgot password: `features/cms/passwordReset.ts`, emailed through Resend (`services/email.ts`, `RESEND_API_KEY` + `EMAIL_FROM`). Without email: `npm run admin:reset-password -- someone@site.com`
- CSRF: token in cookie, must be sent as header on POST/PUT/DELETE
- First-run bootstrap: if `admin_users` table empty, creates admin from `CMS_ADMIN_EMAIL` + `CMS_ADMIN_PASSWORD` env vars

### Validator pattern

Validators return `null` on invalid input (never throw). Always check null before using:

```ts
const validated = validateBlogPost(body);
if (!validated) return NextResponse.json({ error: 'Invalid' }, { status: 400 });
```

### Testing

Tests live in `src/tests/`. Uses jsdom environment. `vitest.setup.ts` mocks `IntersectionObserver`. Test the store layer directly; no database needed for file store tests.

# RTK (Rust Token Killer) - Token-Optimized Commands

## Golden Rule

**Always prefix commands with `rtk`**. If RTK has a dedicated filter, it uses it. If not, it passes through unchanged. This means RTK is always safe to use.

**Important**: Even in command chains with `&&`, use `rtk`:
```bash
# ❌ Wrong
git add . && git commit -m "msg" && git push

# ✅ Correct
rtk git add . && rtk git commit -m "msg" && rtk git push
```

## RTK Commands by Workflow

### Build & Compile (80-90% savings)
```bash
rtk cargo build         # Cargo build output
rtk cargo check         # Cargo check output
rtk cargo clippy        # Clippy warnings grouped by file (80%)
rtk tsc                 # TypeScript errors grouped by file/code (83%)
rtk lint                # ESLint/Biome violations grouped (84%)
rtk prettier --check    # Files needing format only (70%)
rtk next build          # Next.js build with route metrics (87%)
```

### Test (60-99% savings)
```bash
rtk cargo test          # Cargo test failures only (90%)
rtk go test             # Go test failures only (90%)
rtk jest                # Jest failures only (99.5%)
rtk vitest              # Vitest failures only (99.5%)
rtk playwright test     # Playwright failures only (94%)
rtk pytest              # Python test failures only (90%)
rtk rake test           # Ruby test failures only (90%)
rtk rspec               # RSpec test failures only (60%)
rtk test <cmd>          # Generic test wrapper - failures only
```

### Git (59-80% savings)
```bash
rtk git status          # Compact status
rtk git log             # Compact log (works with all git flags)
rtk git diff            # Compact diff (80%)
rtk git show            # Compact show (80%)
rtk git add             # Ultra-compact confirmations (59%)
rtk git commit          # Ultra-compact confirmations (59%)
rtk git push            # Ultra-compact confirmations
rtk git pull            # Ultra-compact confirmations
rtk git branch          # Compact branch list
rtk git fetch           # Compact fetch
rtk git stash           # Compact stash
rtk git worktree        # Compact worktree
```

Note: Git passthrough works for ALL subcommands, even those not explicitly listed.

### GitHub (26-87% savings)
```bash
rtk gh pr view <num>    # Compact PR view (87%)
rtk gh pr checks        # Compact PR checks (79%)
rtk gh run list         # Compact workflow runs (82%)
rtk gh issue list       # Compact issue list (80%)
rtk gh api              # Compact API responses (26%)
```

### JavaScript/TypeScript Tooling (70-90% savings)
```bash
rtk pnpm list           # Compact dependency tree (70%)
rtk pnpm outdated       # Compact outdated packages (80%)
rtk pnpm install        # Compact install output (90%)
rtk npm run <script>    # Compact npm script output
rtk npx <cmd>           # Compact npx command output
rtk prisma              # Prisma without ASCII art (88%)
```

### Files & Search (60-75% savings)
```bash
rtk ls <path>           # Tree format, compact (65%)
rtk read <file>         # Code reading with filtering (60%)
rtk grep <pattern>      # Search grouped by file (75%)
rtk find <pattern>      # Find grouped by directory (70%)
```

### Analysis & Debug (70-90% savings)
```bash
rtk err <cmd>           # Filter errors only from any command
rtk log <file>          # Deduplicated logs with counts
rtk json <file>         # JSON structure without values
rtk deps                # Dependency overview
rtk env                 # Environment variables compact
rtk summary <cmd>       # Smart summary of command output
rtk diff                # Ultra-compact diffs
```

### Infrastructure (85% savings)
```bash
rtk docker ps           # Compact container list
rtk docker images       # Compact image list
rtk docker logs <c>     # Deduplicated logs
rtk kubectl get         # Compact resource list
rtk kubectl logs        # Deduplicated pod logs
```

### Network (65-70% savings)
```bash
rtk curl <url>          # Compact HTTP responses (70%)
rtk wget <url>          # Compact download output (65%)
```

### Meta Commands
```bash
rtk gain                # View token savings statistics
rtk gain --history      # View command history with savings
rtk discover            # Analyze Claude Code sessions for missed RTK usage
rtk proxy <cmd>         # Run command without filtering (for debugging)
rtk init                # Add RTK instructions to CLAUDE.md
rtk init --global       # Add RTK to ~/.claude/CLAUDE.md
```

## Token Savings Overview

| Category | Commands | Typical Savings |
|----------|----------|-----------------|
| Tests | vitest, playwright, cargo test | 90-99% |
| Build | next, tsc, lint, prettier | 70-87% |
| Git | status, log, diff, add, commit | 59-80% |
| GitHub | gh pr, gh run, gh issue | 26-87% |
| Package Managers | pnpm, npm, npx | 70-90% |
| Files | ls, read, grep, find | 60-75% |
| Infrastructure | docker, kubectl | 85% |
| Network | curl, wget | 65-70% |

Overall average: **60-90% token reduction** on common development operations.
<!-- /rtk-instructions -->