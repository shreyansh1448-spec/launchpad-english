# Launch Pad English

The website for Launch Pad English (spoken English / IELTS / PTE coaching in
South Delhi) - React frontend, running entirely on Cloudflare Pages with
Pages Functions as the API and D1 as the database.

## What's included

- **Home** - hero slider, about section, services, separate Learn Online /
  Learn Offline course sections,
  database-driven photo gallery, combined Google Maps + Google reviews
  section, and site-wide verified-purchase reviews.
- **Online Courses** (`/online-courses`) and **Offline Courses**
  (`/offline-courses`) - two completely separate catalogs. Each lists only
  the courses offered in that mode, with only that mode's price.
- **One page per course per mode** - `/online-courses/<slug>` and
  `/offline-courses/<slug>` (e.g. `/online-courses/ielts-preparation`), all
  rendered from the database through one template (`CourseDetailView`):
  hero with price/discount/CTAs, curriculum, features, course details, batch
  timings, gallery, FAQs, reviews and related courses in the same mode.
- **SEO** - course and listing pages get their own `<title>`, meta
  description, canonical, Open Graph tags and Course / FAQPage /
  BreadcrumbList JSON-LD injected server-side (`functions/lib/seoPage.js`),
  plus a dynamic `/sitemap.xml` and `/robots.txt`. Renamed slugs 301 to the
  new URL automatically.
- **Blog**, **Counselling**, **FAQs**, **Contact** pages.
- Registration + payment modal: name, phone, email, address, then Razorpay
  Checkout (Razorpay's own flow handles RBI-mandated payment authentication,
  so there's no separate OTP step in the UI).
- Review system: 5-star rating, name, optional photo, text - gated so only
  someone with a verified (paid) purchase of that course can post.
- **Admin CMS** (`/admin`) - dashboard (courses, batches, enrollments,
  revenue), course table with Add / Edit / Duplicate / Preview / Publish /
  Unpublish / Delete, and a no-code course editor: course info, online and
  offline pricing (discount calculated automatically), rich-text
  description, features, drag-and-drop curriculum (modules + topics), image
  and video uploads, per-mode SEO, FAQs and batches. Also batch timings,
  students, orders (search + filters + CSV export), leads, home page, site
  content, gallery, blog and reviews. No redeploy is needed for any of it.
- **Payments** - the Razorpay amount is always looked up from the database
  on the server (never taken from the browser), along with the course, mode
  and chosen batch; seats go down on each paid enrollment and a confirmation
  email is sent via Resend.

## Project structure

```
frontend/
  src/               React (Vite) site
  functions/         Cloudflare Pages Functions API (Hono), served at /api/*
    routes/          courses, batches, media, dashboard, payment, gallery, reviews,
                     blog, otp, leads, adminAuth, siteContent
    online-courses/, offline-courses/   server-rendered SEO for course pages
    lib/             auth (JWT via jose), crypto, razorpay client, resend email
  shared/            course helpers used by both the app and the Functions
                     (URLs, pricing, SEO / JSON-LD)
  public/images/     self-hosted photos (testimonials, blog)
  wrangler.toml      Cloudflare Pages project config (D1 + KV bindings)
db/
  schema.sql         D1 (SQLite) schema (fresh installs)
  migrations/        one-off upgrades for an existing database
  blog_seed*.sql     WordPress blog import seed data
```

## 1. Prerequisites

- Node.js 18+
- A Cloudflare account with `wrangler` (installed as a frontend dev
  dependency) logged in: `npx wrangler login`
- A Razorpay account for the `key_id` / `key_secret`

## 2. First-time setup

From `frontend/`:

```bash
npm install
wrangler d1 create launchpad-english      # copy the printed database_id into wrangler.toml
wrangler kv namespace create OTP_KV       # copy the printed id into wrangler.toml
wrangler d1 execute launchpad-english --file=../db/schema.sql --local
wrangler d1 execute launchpad-english --file=../db/schema.sql --remote
```

### Upgrading an existing database

The course CMS (separate online/offline pages, batches table, image
uploads, new course fields) needs one migration on a database created from
the older schema. It keeps all existing courses, prices, orders, reviews and
gallery rows, and renames three course slugs to the new URLs (old URLs keep
working via 301):

```bash
wrangler d1 execute launchpad-english --file=../db/migrations/0002_course_cms.sql --remote
```

Run it once (use `--local` for your local dev database), **before** deploying
the new code.

The class-availability upgrade adds migration `0003` (Available/Unavailable
switch, start/end times, seat capacity, "updated by", an audit log table and
admin roles). Nothing is deleted and every existing batch starts out
Available, so the live site looks the same until an admin flips a switch:

```bash
wrangler d1 execute launchpad-english --file=../db/migrations/0003_class_availability.sql --remote
```

Optional Pages environment variables (Settings → Environment variables; no
redeploy of code needed, but a new deployment picks them up):

| Variable | Effect |
| --- | --- |
| `GSC_VERIFICATION` | Adds the Google Search Console `google-site-verification` meta tag to every page |
| `GA4_MEASUREMENT_ID` | `G-XXXXXXX` - adds a GA4 `config` call (gtag.js is already loaded for Google Ads / GTM) |

Set secrets (production):

```bash
wrangler pages secret put JWT_SECRET
wrangler pages secret put RAZORPAY_KEY_ID
wrangler pages secret put RAZORPAY_KEY_SECRET
wrangler pages secret put RESEND_API_KEY
wrangler pages secret put RESEND_FROM_EMAIL
```

For local dev, put the same values in `frontend/.dev.vars` (not committed).

## 3. Running locally

```bash
cd frontend
npm run pages:dev
```

This builds the frontend and serves it together with the Pages Functions API
and a local D1/KV emulator (Miniflare) at `http://localhost:8788` - the
closest match to production. Re-run after frontend source changes (no hot
reload on this path).

For frontend-only work with hot reload, `npm run dev` starts a plain Vite
dev server on `:5173`, but `/api/*` calls won't work since Functions aren't
served that way.

## 4. Deploying

```bash
cd frontend
npm run pages:deploy
```

This runs `vite build` then `wrangler pages deploy`, publishing a new
production deployment. **Cloudflare Pages secrets set via `wrangler pages
secret put` only take effect on the next deployment** - if you rotate a
secret, redeploy immediately after.

## 5. Content editing

Everything below is edited live from the admin panel at `/admin` (course
pricing, homepage content, gallery, reviews, blog, orders) - changes show up
immediately, no redeploy needed. Admin login uses a JWT session (`jose`,
Workers-compatible), verified by `requireAdmin` in
`frontend/functions/lib/auth.js`.

## 6. Class availability

Admin → **Catalog → Class Availability** (`/admin/class-availability`) lists
every class timing by course and mode with an Available / Unavailable switch,
seats left / capacity, and "last updated by". Timings are rows of the
`batches` table, so the enrolment batch picker, the automatic seat countdown
and the public status always agree. Every create / edit / toggle / delete is
written to `batch_audit_log` (shown under "Recent changes").

A slot shows **Available** on the website only when its switch is on, its
status is Open/Filling, and seats remain - computed in one place on the server
(`serializeBatch`); the browser never decides. Course pages re-check the API
when the tab regains focus and every 60 s, and `/api/payment/create-order`
refuses unavailable batches.

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/public/class-availability?course=<slug>&mode=online\|offline` | public, read-only, rate-limited | Slots + `isAvailable` for a course (own + shared slots); no `course` = shared timetable |
| `GET /api/admin/class-availability?course=<id\|slug\|shared>&mode=` | admin or viewer | All slots incl. hidden ones |
| `POST /api/admin/class-availability` | admin | Create a slot (`startTime`/`endTime` as `HH:MM`) |
| `PATCH /api/admin/class-availability/:slotId` | admin | Update any subset, e.g. `{ "isAvailable": false }` |
| `DELETE /api/admin/class-availability/:slotId` | admin | Delete a slot |
| `GET /api/admin/class-availability/audit?slotId=&limit=` | admin or viewer | Change history |

Roles live in `admins.role` (`admin` = full access, `viewer` = read-only).

**Deploying before the migration:** if the code is live but migration `0003`
has not been run, the site keeps working on the old schema (dashboard,
checkout, course pages and the availability API all fall back; every batch is
treated as available) and **Admin → Class Availability** shows a notice with
the command to run. Availability switches, seat capacity and the change log stay
off until the migration is applied - no redeploy is needed afterwards.
`GET /api/admin/class-availability/status` reports the current state and any
missing columns.

**Applying the migration from the admin panel:** Admin → Class Availability
shows an **Apply database update** button (admin role only, `POST
/api/admin/class-availability/migrate`). It runs through the site's own `DB`
binding, so it always targets the database the live site reads - useful when a
terminal or D1-console run landed in a different database. It is additive and
idempotent: it adds only the missing columns, fills empty start/end times from
the existing batch labels, creates the change-log table and `admins.role`, and
does nothing if everything is already in place.

## 7. SEO

- Every HTML URL gets its own server-rendered title, description, canonical,
  Open Graph/Twitter tags and JSON-LD before React loads:
  `functions/_middleware.js` (static pages, blog posts, 404s, redirects) and
  `functions/lib/seoPage.js` (course pages). Page copy lives in
  `frontend/shared/seo.js`; course defaults in `frontend/shared/course.js`
  (admin-entered SEO fields always win).
- Keyword targets: Home - "English speaking institute in Delhi"; Offline
  courses - "English speaking classes in Delhi"; each offline course - "<course>
  classes/coaching in Delhi"; online courses - "online English classes";
  About - "English language institute in Delhi"; Contact - "English coaching
  near Green Park".
- Structured data: EducationalOrganization + LocalBusiness (Home, About,
  Contact), WebSite, Course + BreadcrumbList (course pages), Article +
  BreadcrumbList (blog posts). No ratings, and no FAQPage (Google no longer
  shows FAQ results for this kind of site).
- 301s: http → https, www → apex, trailing slash, `/index.html`, old
  `/course/:mode/:slug` links, old WordPress post URLs (`/<slug>/`,
  `/2023/05/<slug>/`) and `/about-us`, `/contact-us`. Unknown URLs return a
  real 404 with `noindex`; `/admin` sends `X-Robots-Tag: noindex`.
- `/sitemap.xml` and `/robots.txt` are generated from the database.

## 8. Responsive layout & browser zoom

There is no custom zoom control - visitors use the browser's own zoom
(Ctrl/⌘ + and −). Zooming out makes the CSS viewport wider (a 1920px display
at 33% is 5818 CSS px), so the layout has to use whatever width it gets:

- **Fluid containers, no pixel cap** - `.container` is `calc(100% - 2 × gutter)`
  (92% of the screen on desktop, full width minus 16px on phones). The old
  `min(1280px, 92%)` filled only 22% of a 1920 screen at 33% zoom.
- **px → rem at build time** - `vite.config.js` (`pxToRem`) emits font sizes,
  padding, margins, gaps, readable widths and grid tracks as rem. Up to a
  1920 CSS px viewport the root stays at the browser default (16px), so
  normal screens look exactly as designed; wider viewports scale type and
  spacing up gradually (`html{font-size:clamp(100%, .5vw + 40%, 200%)}`) so
  cards and text fill the wider layout instead of floating in it. Zooming out
  still makes text smaller - just less steeply than the layout widens.
  Write new CSS in px as usual; the build converts it.
- **Capped auto-grids** - card grids use `--min` (narrowest card) and `--cols`
  (most columns); more columns appear on wide screens only when there are
  enough items to still fill two rows (5 courses = 3 + 2, never one strip).
- **Readable text** - paragraphs are limited to 75ch (section intros 65ch),
  so wide layouts never produce over-long lines.
- **Section backgrounds** - `.bg-white`, `.bg-soft`, `.bg-tint`, `.bg-mist`,
  `.bg-wash`, `.bg-brand`, decorative `.decor-*` shapes and `.curve-top` /
  `.curve-bottom` edges, all built from the existing colour tokens.

## 9. Known "demo mode" pieces

- **Phone OTP** (`frontend/functions/routes/otp.js`) - generates and stores
  the OTP in KV, but returns it directly in the API response (`devOtp`)
  since no SMS provider is wired in. Not currently used by the registration
  flow (Razorpay Checkout handles payment authentication instead), but the
  endpoint exists for future use - wire in a real SMS provider (MSG91,
  Twilio, 2Factor) before relying on it.
- **Google Reviews** - the Home/Contact pages show curated real testimonials
  styled like Google reviews (`frontend/src/components/GoogleMapReviews.jsx`)
  plus a live, keyless Google Maps embed, rather than a live Google Places
  API feed.
