# Project Architecture

Coco Nails is a Spanish-language nail artist website built with Astro 6 in SSR
mode. It combines a public portfolio and price estimator with a protected admin
area for managing uploads and press-on cards.

## Pages

| Route                 | Purpose                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `/`                   | Home page with a manifest-driven slideshow, navigation buttons, and short bio.                               |
| `/gallery`            | Responsive image gallery built from the `gallery` section of the image manifest.                             |
| `/services`           | Service and price estimator. Totals are calculated client-side and used to build a WhatsApp booking message. |
| `/press-on`           | Press-on nail cards loaded from the runtime press-on store.                                                  |
| `/admin`              | Password + TOTP login, image upload, image manager, drag-to-reorder, section assignment, and press-on CRUD.  |
| `/api/auth/*`         | Login, TOTP verification, TOTP setup, and logout endpoints.                                                  |
| `/api/images/*`       | Image listing, upload, metadata updates, deletion, and ordering.                                             |
| `/api/uploads/[file]` | Streams processed images from the upload directory with immutable caching.                                   |
| `/api/press-on/*`     | Press-on card listing, creation, update, deletion, and ordering.                                             |
| `/api/healthz`        | Plain-text health check used by the deploy workflow.                                                         |

Pages are server-rendered. Public image pages read the manifest and verify that
files exist before rendering.

## Components

| Component                  | Responsibility                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------- |
| `src/layouts/Layout.astro` | Shared HTML shell, Google Fonts, header, footer, and page slot.                         |
| `Header.astro`             | Fixed navigation bar with logo and links to gallery, services, and press-on pages.      |
| `Footer.astro`             | Location, service disclaimers, and copyright.                                           |
| `HomeSlideshow.astro`      | Reads `slideshow` images, renders slides, and rotates them every 5 seconds.             |
| `PicturesGrid.astro`       | Reads `gallery` images and renders the gallery grid or an empty state.                  |
| `PictureCard.astro`        | Individual gallery image with a toggle-to-expand interaction.                           |
| `PressOnGrid.astro`        | Loads active press-on cards, resolves their image references, and renders a grid.       |
| `PressOnCard.astro`        | Individual press-on card with optional description and price.                           |
| `PriceEstimator.astro`     | Renders services by category, tracks selections, calculates totals, and opens WhatsApp. |
| `ServiceCard.astro`        | Service display card. Currently unused.                                                 |
| `OnTheWorks.astro`         | Placeholder "under construction" component. Currently unused.                           |

## Data

Runtime content is stored on the server, outside Git, under paths configured in
`src/server/lib/paths.ts`:

- `UPLOAD_DIR` (default `~/nail-uploads/`) stores processed WebP images.
- `DATA_DIR` (default `~/nail-data/`) stores `manifest.json`, `press-on.json`, and `totp.json`.
- `LOG_DIR` (default `~/log/`) stores `audit.log`.

Production can optionally mirror runtime content into a separate development
instance by setting `MIRROR_UPLOAD_DIR` and `MIRROR_DATA_DIR`. Mirroring is
one-way (production is the source of truth): uploads, deletes, manifest edits,
reorders, and press-on changes are copied after the primary write, and files or
manifests that already match are skipped. Mirror paths that overlap primary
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
section list. Valid sections are `slideshow`, `gallery`, and `presson`. The
manifest also determines gallery and slideshow ordering where applicable.

Press-on cards are stored separately in `press-on.json` with name,
description, price, image ID, active flag, order, and timestamps. Card images
reference entries in the image manifest.

Static service and category data lives in `src/data/services.ts`. Prices,
descriptions, icons, category assignments, and add-on flags are code-defined
there. Icons are stored in `public/icons/`.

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
- Drag-to-reorder images, with touch support.
- Creating, editing, activating, ordering, and deleting press-on cards.
- Selecting an existing image for a press-on card.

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

The site is self-hosted on a home PC with a dynamic public IP.

1. Caddy listens on ports 80 and 443 and obtains TLS certificates through
   Let's Encrypt using the Porkbun DNS-01 challenge.
2. Caddy reverse-proxies to the Astro Node server on `127.0.0.1:4321`.
3. PM2 runs `dist/server/entry.mjs`.
4. A self-hosted GitHub Actions runner deploys pushes to `main` by running
   `npm ci`, `npm run build`, reloading PM2, and checking `/api/healthz`.
5. A cron job backs up uploads and the manifest to a private GitHub repository
   every 4 hours.
6. `coconailsut.com` is canonical. `www.coconailsut.com` and
   `bareformbysh.com` redirect to it.

Operational files are in `deploy/`:

- `Caddyfile` — TLS, reverse proxy, security headers, and redirects.
- `caddy.env.example` — Porkbun API credentials template.
- `setup-server.sh` — Linux user, Node, PM2, UFW, SSH, and fail2ban setup.
- `install-caddy.sh` — builds Caddy with the Porkbun DNS module.
- `install-runner.sh` — installs the GitHub Actions runner.
- `backup-to-github.sh` — snapshots runtime content to the backup repository.

Known documentation drift:

- The README says Astro 5, but the project uses Astro 6.
- The README references `deploy/install-crons.sh` and
  `deploy/update-ddns.sh`, which are not present in the repository.
- The repository does not include a `.env.example` even though the README
  instructs users to copy one.

## Future improvements

- Reconcile the README with the actual Astro version and deployment scripts.
- Restore or remove the missing DDNS and cron installer scripts.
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
