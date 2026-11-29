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
- `src/data/` contains static service and category data.
- `src/server/lib/` contains server-side auth, storage, session, CSRF, image, audit, rate-limit, and path logic.
- `src/styles/` contains global, page, component, and admin CSS.
- `public/` contains static assets, including the admin client script.
- `deploy/` contains Caddy, server setup, runner, and backup scripts.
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

The site is self-hosted on a home PC with a dynamic public IP.

- **Caddy** terminates TLS with Let's Encrypt via Porkbun DNS-01 and reverse-proxies to the Node app on `127.0.0.1:4321`.
- **PM2** runs `dist/server/entry.mjs`.
- **GitHub Actions** uses a self-hosted runner on the home PC. Pushes to `main` install, build, reload PM2, and run a health check.
- Uploaded content and manifests are backed up to a private GitHub repository every 4 hours.
- The canonical domain is `coconailsut.com`; `bareformbysh.com` redirects to it.

Notes:

- The current working branch is `development-branch`, but the deploy workflow only triggers on `main`.
- README references to `deploy/install-crons.sh` and `deploy/update-ddns.sh` are currently stale because those files are not present in the repository. Verify the DDNS setup before relying on it.
