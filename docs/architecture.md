# Project Architecture

Coco Nails is a Spanish-language nail artist website built with Astro 6 in SSR
mode. It combines a public portfolio and price estimator with a protected admin
area for managing uploads and press-on cards.

## Pages

| Route                       | Purpose                                                                                                                                                                                               |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                         | Home page with a manifest-driven slideshow, navigation buttons, and short bio.                                                                                                                        |
| `/gallery`                  | Responsive image gallery built from the `gallery` section of the image manifest.                                                                                                                      |
| `/services`                 | Service and price estimator. Card text and fields come from runtime overrides merged over static defaults. Totals are calculated client-side and used to build a WhatsApp booking message.            |
| `/press-on`                 | Press-on nail cards loaded from the runtime press-on store.                                                                                                                                           |
| `/admin`                    | Password + TOTP login, image upload, image manager, drag-to-reorder, section assignment, press-on CRUD, service card editing, and category management. Card create/edit forms open in styled dialogs. |
| `/api/auth/*`               | Login, TOTP verification, TOTP setup, and logout endpoints.                                                                                                                                           |
| `/api/images/*`             | Image listing, upload, metadata updates, deletion, and ordering.                                                                                                                                      |
| `/api/uploads/[file]`       | Streams processed images from the upload directory with immutable caching.                                                                                                                            |
| `/api/press-on/*`           | Press-on card listing, creation, update, deletion, and ordering.                                                                                                                                      |
| `/api/services/*`           | Service card listing, per-card updates, and reset-to-default.                                                                                                                                         |
| `/api/service-categories/*` | Editable service category listing, creation, update, deletion, and ordering.                                                                                                                          |
| `/api/healthz`              | Plain-text health check used by the deploy workflow.                                                                                                                                                  |

Pages are server-rendered. Public image pages read the manifest and verify that
files exist before rendering.

## Components

| Component                  | Responsibility                                                                                                                                      |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/layouts/Layout.astro` | Shared HTML shell, Google Fonts, header, footer, and page slot.                                                                                     |
| `Header.astro`             | Fixed navigation bar with logo and links to gallery, services, and press-on pages.                                                                  |
| `Footer.astro`             | Location, service disclaimers, and copyright.                                                                                                       |
| `HomeSlideshow.astro`      | Reads `slideshow` images, renders slides, and rotates them every 5 seconds.                                                                         |
| `PicturesGrid.astro`       | Reads `gallery` images and renders the gallery grid or an empty state. Cards align to their own height so mixed aspect ratios do not leave gaps.    |
| `PictureCard.astro`        | Individual gallery image with a toggle-to-expand interaction and a loading skeleton cleared after the image loads or fails.                         |
| `PressOnGrid.astro`        | Loads active press-on cards, resolves their image references, and renders a grid.                                                                   |
| `PressOnCard.astro`        | Individual press-on card with optional description and price.                                                                                       |
| `PriceEstimator.astro`     | Loads services (static defaults merged with runtime overrides), renders them by category, tracks selections, calculates totals, and opens WhatsApp. |
| `ServiceCard.astro`        | Service display card. Currently unused.                                                                                                             |
| `OnTheWorks.astro`         | Placeholder "under construction" component. Currently unused.                                                                                       |

## Data

Runtime content is stored on the server, outside Git, under paths configured in
`src/server/lib/paths.ts`:

- `UPLOAD_DIR` (default `~/nail-uploads/`) stores processed WebP images.
- `DATA_DIR` (default `~/nail-data/`) stores `manifest.json`, `press-on.json`, `services.json`, `service-categories.json`, and `totp.json`.
- `LOG_DIR` (default `~/log/`) stores `audit.log`.

Production can optionally mirror runtime content into a separate development
instance by setting `MIRROR_UPLOAD_DIR` and `MIRROR_DATA_DIR`. Mirroring is
one-way (production is the source of truth): uploads, deletes, manifest edits,
reorders, press-on changes, service overrides, and service category definitions
are copied after the primary write, and files or manifests that already match
are skipped. Mirror paths that overlap primary
storage are rejected, and `totp.json`, sessions, and audit logs are never
mirrored. `npm run mirror:dev` performs an incremental reconcile; add
`-- --delete` to remove mirror-only uploads or `-- --dry-run` to preview.

Event hooks mirror content immediately on every production change. A daily
reconcile acts only as a safety net for drift (manual file changes, missed
writes, crashes), so a mismatch can persist for up to 24 hours. Schedule it at
03:00 server-local time (`America/Denver`) on the production machine:

```cron
0 3 * * * cd "/home/kainny/Desktop/Nail Server" && /usr/bin/node --env-file=.env scripts/mirror-to-dev.mjs --delete >> /home/kainny/nail-dev-log/mirror.log 2>&1
```

Run `npm run mirror:dev:dry -- --delete` manually before installing the cron to
verify the paths and scope.

The image manifest contains an ID, filename, alt text, added timestamp, and
section list. Valid sections are `slideshow`, `gallery`, and `presson`. Manifest
order drives the public gallery and home slideshow order, so reordering in the
Image Manager (persisted via `PUT /api/images/order`) reorders both. Press-on
cards keep their own order, persisted via `PUT /api/press-on/order`.

Press-on cards are stored separately in `press-on.json` with name,
description, price, image ID, active flag, order, and timestamps. Card images
reference entries in the image manifest.

Service card defaults (title, body, price, icon, category, and add-on flag) live
in `src/data/services.ts`. Admin edits are stored as per-service overrides in
`services.json`, keyed by service id and merged over the static defaults at
render time. Resetting a card removes its override, restoring the code-defined
values. Icons are stored in `public/icons/` and updates are limited to those
existing files.

Service categories are also editable at runtime. `service-categories.json`
holds the full ordered category list and is seeded from the default categories
in `src/data/services.ts` when absent. Each category has a stable internal id,
editable display name and description, and a `showPricePlus` flag that controls
the "+" price suffix formerly hardcoded to the `nails` category. Category ids
are generated from the name on creation and stay fixed when the display name is
renamed. Deletion is blocked while any service still uses the category. The
public price estimator reads runtime categories and groups services under them,
so custom categories render without code changes.

The following data files are not currently consumed:

- `src/data/favorite-slideshow.json`
- `src/data/press-on.ts`

## Styling

Styles are plain global CSS. There is no Tailwind, CSS-in-JS, or component-scoped
CSS framework.

- `src/styles/styles.css` contains the global reset, design tokens, base
  typography, navigation, and layout rules.
- `src/styles/pages/` contains page-level styles for home and services.
- `src/styles/components/` contains styles imported by individual components.
- `src/styles/admin.css` contains a separate dark admin theme and responsive
  rules.
- Typography uses the Outfit font from Google Fonts.
- Responsive breakpoints are primarily `1200px`, `968px`, `768px`, and `480px`.
  Some components also use hover/pointer media queries for touch devices.

The public identity uses warm off-white and dark brown tones. Admin styles use
a dark surface palette. Preserve these systems when making UI changes.

Gallery cards use `align-self: start` (via the grid alignment rules) so walls
with mixed portrait and landscape images do not stretch a shorter card to the
tallest row item. The skeleton loader fills only the card wrapper and is hidden
once the image fires `load` or `error`, preventing a persistent loading strip
below loaded images on mobile and tablet layouts.

## Authentication

The site has a single admin account.

1. The admin signs in at `/admin` with a username and bcrypt password.
2. If TOTP is not enrolled, the admin scans a QR code and confirms a 6-digit code.
3. If TOTP is enrolled, the admin enters the current code after the password step.
4. A signed session cookie is issued after successful TOTP verification.

Sessions and pre-auth tokens are HMAC-signed with `SESSION_SECRET`. CSRF uses a
double-submit cookie: a token cookie is issued to the admin page and must be
sent back in the `X-CSRF-Token` header or form field on mutating requests.

`src/middleware.ts` adds security headers, redirects legacy domains to
`coconailsut.com`, rate-limits auth and mutating API requests, reads session
cookies into `Astro.locals`, and gates admin routes.

Other safeguards:

- Image uploads are limited to 8 MB and validated by magic bytes.
- Images are re-encoded to WebP at 1600 px wide with metadata stripped.
- Uploaded filenames are validated to prevent path traversal.
- Admin actions are appended to the audit log.
- Rate limiting is in-memory and resets when the process restarts.

## Admin

`src/pages/admin/index.astro` handles login, TOTP setup, and dashboard markup.
`public/admin.js` provides the dashboard behavior:

- Uploading one or more images with section and alt-text assignment.
- Browsing images, changing sections, deleting images, and editing alt text.
- Drag-to-reorder images; order auto-saves on drop (mouse and touch).
- Creating, editing, activating, and deleting press-on cards; create and edit
  forms open in a styled modal dialog over the card list, with drag-to-reorder
  auto-saving on drop (mouse and touch).
- Selecting an existing image for a press-on card inside the edit dialog.
- Editing service card title, body, price, icon, category, and add-on flag in a
  styled modal dialog, with reset-to-default for each card.
- Managing service categories: adding, renaming, changing descriptions,
  toggling the price "+" marker, reordering, and deleting unused categories.

## Booking

There is no calendar or appointment backend. The price estimator builds a
plain-text summary of selected services and opens a prefilled WhatsApp chat
using `https://wa.me/...`. Booking happens entirely in WhatsApp.

## Tooling

- **Prettier** formats Astro, TypeScript, JavaScript, CSS, JSON, Markdown, and
  YAML. `prettier-plugin-astro` is configured in `.prettierrc.json`, and
  generated/runtime paths are excluded in `.prettierignore`.
- **ESLint** uses flat config in `eslint.config.js` with `@eslint/js`,
  `typescript-eslint`, `eslint-plugin-astro`, and `eslint-config-prettier`.
- Commands: `npm run lint`, `npm run lint:fix`, `npm run format`, and
  `npm run format:check`.
- There is still no automated test script.

## Deployment

The site is self-hosted on a home PC (`kainny-HP-Pavilion-Desktop-TP01-2xxx`)
under Linux user `kainny`. The checkout used in production is
`/home/kainny/Desktop/Nail Server`.

1. Cloudflare Tunnel (`cloudflared.service`, config `/etc/cloudflared/config.yml`)
   publishes `coconailsut.com`, `www.coconailsut.com`, and `bareformbysh.com` to
   `http://localhost:4321`. DNS and TLS are handled by Cloudflare, so no inbound
   ports or DDNS updater are required.
2. PM2 process `nail` runs `npm start`, which executes
   `node --env-file=.env ./dist/server/entry.mjs` on `127.0.0.1:4321`.
3. PM2 is supervised by the user systemd unit `pm2-kainny.service` (linger
   enabled).
4. `src/middleware.ts` redirects `www.coconailsut.com` and `bareformbysh.com`
   to `https://coconailsut.com`.
5. The development instance is PM2 process `nail-dev`, running from
   `/home/kainny/Desktop/Development Nail Server` with `DATA_DIR`, `UPLOAD_DIR`,
   and `LOG_DIR` pointed at the `~/nail-dev-*` directories.
6. Runtime content is mirrored one-way from production to development. Event
   hooks copy changes immediately; a daily 03:00 cron (`npm run mirror:dev`) is
   the drift safety net.
7. `deploy/backup-to-github.sh` snapshots uploads and the manifest into
   `Kainny2000/nail-website-backups`, but its 4-hour cron is **not currently
   installed**.

Caddy is installed on the host but inactive. `deploy/Caddyfile`,
`deploy/caddy.env.example`, `deploy/install-caddy.sh`, and
`deploy/setup-server.sh` are legacy from the Caddy/Porkbun setup and are not
part of the current serving path.

`npm run deploy:status` (backed by `deploy/status.sh`) reports host, public
health, DNS, PM2 processes, tunnel ingress, recent GitHub Actions runs, runner
count, and backup/mirror logs.

Operational files in `deploy/`:

- `status.sh` — read-only deployment status report.
- `backup-to-github.sh` — snapshots runtime content to the backup repository.
- `install-runner.sh` — installs the GitHub Actions runner (not currently
  registered on the host).
- `setup-server.sh`, `install-caddy.sh`, `Caddyfile`, `caddy.env.example` —
  legacy Caddy/Porkbun setup.

The GitHub Actions workflow (`.github/workflows/deploy.yml`) targets the labels
`self-hosted, linux, x64, home`. As of this writing no runner is registered, so
push-triggered deploy runs stay queued and deploys are done manually:

```bash
git pull && npm ci && npm run build && pm2 restart nail
```

Known documentation drift and gaps:

- The README references `.env.example`, which is not present in the repository.
- The backup cron is not installed, so offsite backups are not running yet.
- The CI runner is not registered, so automated deploys are not working.

## Future improvements

- Register the self-hosted GitHub Actions runner so push-triggered deploys work,
  or replace the workflow with a local systemd timer.
- Install and verify the 4-hour backup cron for `deploy/backup-to-github.sh`.
- Decide whether to delete the legacy Caddy/Porkbun files (`deploy/Caddyfile`,
  `deploy/caddy.env.example`, `deploy/install-caddy.sh`, and the Caddy parts of
  `deploy/setup-server.sh`) or move them to a clearly marked archive.
- Add `.env.example` with safe placeholder values.
- Remove unused files and dependencies, including `src/archived/`,
  `src/data/press-on.ts`, `src/data/favorite-slideshow.json`, unused components,
  and stray files such as `cloudflared-linux-amd64.deb`.
- Add a `typecheck` script and run typecheck, lint, and formatting checks in CI.
- Add automated tests for admin workflows and API routes.
- Add real per-page SEO metadata, Open Graph tags, canonical URLs, a sitemap,
  robots.txt, and local-business structured data. `Layout.astro` currently
  ignores page title props.
- Improve accessibility: replace clickable gallery `<div>` elements with
  keyboard-accessible controls, add focus states, and review alt text.
- Modularize `public/admin.js` into typed modules and add tests around admin
  workflows.
- Consider responsive image `srcset` output and pagination or lazy loading for
  large galleries.
- Add edge or process-level protections beyond in-memory rate limiting if
  traffic grows.
- Review whether public `GET /api/images` should remain unauthenticated.
- Document the DDNS setup or move to a different IP-update strategy.
