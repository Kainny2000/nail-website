# Coco Nails Website

## Project

This is the Coco Nails nail artist website: a Spanish-language portfolio and
pricing site for a nail artist in Orem, UT. It includes a public gallery,
service price estimator, press-on nail listings, and a password + TOTP
protected admin area for managing images and press-on cards.

## Framework

- Astro 6 with SSR (`output: "server"`)
- `@astrojs/node` standalone adapter
- TypeScript with Astro's strict config
- Plain CSS with CSS custom properties
- Vanilla JavaScript (no UI framework)
- Node.js 22 in production (package requires Node >= 20.19)
- `sharp` and `heic-decode` for image processing
- `bcryptjs`, `otplib`, `qrcode`, `cookie`, `zod`, and `dotenv` for auth and server utilities
- Prettier with `prettier-plugin-astro` for formatting
- ESLint with Astro and TypeScript support for linting

## Current structure

- `src/pages/` contains public pages, the admin page, and API routes.
- `src/components/` contains reusable Astro components.
- `src/layouts/` contains the shared page layout.
- `src/data/` contains static service and category defaults. Admin service edits are stored at runtime in `DATA_DIR/services.json` as per-service overrides merged over these defaults; editable category definitions are stored in `DATA_DIR/service-categories.json` with the static categories as the fallback.
- `src/server/lib/` contains server-side auth, storage, session, CSRF, image, audit, rate-limit, and path logic.
- `src/styles/` contains global, page, component, and admin CSS.
- `public/` contains static assets, including the admin client script.
- `deploy/` contains status, backup, runner, and legacy Caddy/server setup scripts.
- `.github/workflows/deploy.yml` contains the production deploy workflow.
- `eslint.config.js`, `.prettierrc.json`, and `.prettierignore` contain tooling configuration.
- `docs/` contains project architecture documentation.

## Development

Run the development server with:

`npm run dev`

Build with:

`npm run build`

Preview the production build with:

`npm run preview`

Run the built server locally with:

`npm run start`

Generate an admin password hash with:

`npm run hash-password -- "your-password"`

Check types with:

`npx astro check`

Lint with:

`npm run lint`

Fix lint issues automatically with:

`npm run lint:fix`

Format with Prettier:

`npm run format`

Verify formatting without changing files:

`npm run format:check`

Report the deployment state with:

`npm run deploy:status`

There is currently no test script in `package.json`.

Local development requires a `.env` file with `SESSION_SECRET`,
`ADMIN_USERNAME`, and `ADMIN_PASSWORD_HASH`. Development storage paths may be
set with `DATA_DIR`, `UPLOAD_DIR`, and `LOG_DIR`.

Production may set `MIRROR_UPLOAD_DIR` and `MIRROR_DATA_DIR` to copy content
one-way into a development instance. Leave these unset in development so dev
writes never touch production. Changes mirror immediately; run
`npm run mirror:dev` for the incremental reconcile, and schedule it on
production daily at 03:00 server-local (`0 3 * * *`) with `-- --delete` as a
drift safety net (`-- --dry-run` to preview).

## Important rules

- Do not rewrite existing working components unnecessarily.
- Reuse existing components before creating new ones.
- Do not install dependencies unless necessary.
- Do not change the site's existing design system unless explicitly requested.
- Do not restructure folders unless explicitly requested.
- Keep changes focused on the requested task.
- Preserve mobile responsiveness.
- Run the build after significant changes.
- Keep public-facing copy in Spanish unless the task says otherwise.
- Never commit `.env`, uploaded images, runtime data, TOTP secrets, audit logs, or other secrets.
- Preserve the existing authentication, CSRF, session, and image-validation behavior when changing admin or API code.
- Runtime content belongs in the data/upload directories configured in `src/server/lib/paths.ts`, not in Git.
- Update `docs/architecture.md` when significant pages, components, data flows, or deployment behavior change.

## Deployment

The site is self-hosted on a home PC under Linux user `kainny`, with the
production checkout at `/home/kainny/Desktop/Nail Server`.

- **Cloudflare Tunnel** (`cloudflared.service`, config `/etc/cloudflared/config.yml`) publishes `coconailsut.com`, `www.coconailsut.com`, and `bareformbysh.com` to `http://localhost:4321`. DNS and TLS are handled by Cloudflare; no inbound 80/443 ports or DDNS updater are needed.
- **PM2** process `nail` runs `npm start` (`node --env-file=.env ./dist/server/entry.mjs`) on `127.0.0.1:4321`, supervised by the user systemd unit `pm2-kainny.service`.
- **Development instance** is PM2 process `nail-dev` at `/home/kainny/Desktop/Development Nail Server`; production content mirrors into the `~/nail-dev-*` directories.
- **GitHub Actions** (`.github/workflows/deploy.yml`) targets `self-hosted, linux, x64, home`. No runner is currently registered, so push-triggered runs stay queued; deploy manually with `git pull && npm ci && npm run build && pm2 restart nail`.
- Uploaded content and manifests are supposed to be backed up to `Kainny2000/nail-website-backups` every 4 hours, but that cron is not installed yet.
- The canonical domain is `coconailsut.com`. `src/middleware.ts` redirects `www.coconailsut.com` and `bareformbysh.com` to it.
- Caddy is installed but inactive; `deploy/Caddyfile`, `deploy/caddy.env.example`, `deploy/install-caddy.sh`, and `deploy/setup-server.sh` are legacy Caddy/Porkbun-era files and are not in the serving path.
- `npm run deploy:status` (backed by `deploy/status.sh`) reports host, public health, DNS, PM2, tunnel ingress, recent deploy runs, runner count, and backup/mirror logs.

Notes:

- The current working branch is `development-branch`, but the deploy workflow only triggers on `main`.
- The README references `.env.example`, which is not present in the repository.
