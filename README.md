# Coco Nails — Nail Artist Website

A Spanish-language portfolio site for a nail artist (Orem, UT), self-hosted on a home PC and published through Cloudflare Tunnel.

- **Stack:** Astro 6 (SSR) + `@astrojs/node` + Cloudflare Tunnel + PM2.
- **Admin:** password + TOTP (Google Authenticator / 1Password / Authy), drag-to-reorder, upload/replace/delete.
- **Storage:** uploaded images live on the home PC's disk; a script snapshots them to a private GitHub repo (cron install pending).
- **Networking:** Cloudflare Tunnel publishes the site, so no inbound 80/443 ports or DDNS updater are needed.

## Project layout

```
.
├── astro.config.mjs            SSR config (Node adapter, localhost-only)
├── src/
│   ├── middleware.ts           Security headers, rate limit, auth gate, CSRF
│   ├── env.d.ts                Locals typing
│   ├── pages/
│   │   ├── index.astro         Home (slideshow)
│   │   ├── gallery.astro       Gallery (legacy static images)
│   │   ├── services.astro      Services + price estimator
│   │   ├── press-on.astro      Press-on nails
│   │   ├── admin/index.astro   Admin login + image manager
│   │   ├── api/auth/           login, totp, logout, setup-totp
│   │   ├── api/images/         GET/POST/DELETE/PUT (order)
│   │   ├── api/uploads/[file]  Stream uploaded files
│   │   └── api/healthz
│   ├── server/lib/             auth, session, csrf, storage, image, audit, rate-limit
│   ├── components/             existing components (HomeSlideshow rewritten to read manifest)
│   ├── data/                   services.ts, press-on.ts (still static)
│   └── styles/
├── deploy/                     Operational scripts and config
│   ├── status.sh               Print host, DNS, PM2, tunnel, deploy, backup status
│   ├── backup-to-github.sh     Snapshot uploads to private repo
│   ├── install-runner.sh       Install GitHub self-hosted runner (currently absent)
│   ├── setup-server.sh         One-time OS setup (legacy: Caddy/Porkbun era)
│   ├── Caddyfile               Legacy Caddy config (installed but inactive)
│   ├── caddy.env.example       Legacy Porkbun API env template
│   └── install-caddy.sh        Legacy Caddy build script
├── scripts/hash-password.mjs   Bcrypt password hasher
├── scripts/mirror-to-dev.mjs   One-way production → development mirror
└── .github/workflows/deploy.yml  Build + restart on push to main (needs a runner)
```

## Local development

```bash
nvm use 22    # or: nvm install 22
npm ci
cp .env.example .env
# generate session secret: openssl rand -base64 32 → SESSION_SECRET
# generate password hash: npm run hash-password -- "your-password" → ADMIN_PASSWORD_HASH
chmod 600 .env
npm run dev   # http://127.0.0.1:4321
```

`.env` is auto-loaded from the current working directory by `dotenv/config` (imported at the top of `src/middleware.ts`). No shell incantation needed.

Visit `http://127.0.0.1:4321/admin` to log in.

## Production deployment

Run `npm run deploy:status` on the production host to verify every layer below.

Current hosting:

- Home PC, Linux user `kainny`, checkout at `/home/kainny/Desktop/Nail Server`.
- PM2 process `nail` runs `npm start` (`node --env-file=.env ./dist/server/entry.mjs`) on `127.0.0.1:4321`.
- PM2 is supervised by the user systemd unit `pm2-kainny.service` (linger enabled).
- Cloudflare Tunnel (`cloudflared.service`, config `/etc/cloudflared/config.yml`) publishes `coconailsut.com`, `www.coconailsut.com`, and `bareformbysh.com` to `http://localhost:4321`.
- DNS and TLS are handled by Cloudflare (proxied), so no inbound ports or DDNS updater are required.
- `src/middleware.ts` redirects `www.coconailsut.com` and `bareformbysh.com` to `https://coconailsut.com`.
- Caddy is installed but inactive. `deploy/Caddyfile` and the Porkbun scripts are legacy and not part of the current path.

Manual rebuild and restart (used until the CI runner is restored):

```bash
git pull
npm ci
npm run build
pm2 restart nail
curl -fsS http://127.0.0.1:4321/api/healthz
```

First-time or disaster-recovery tunnel setup:

```bash
sudo apt install cloudflared
cloudflared tunnel login
cloudflared tunnel create <name>
# Write tunnel id, credentials-file, and ingress for the three hostnames
# (service: http://localhost:4321) to /etc/cloudflared/config.yml.
sudo systemctl enable --now cloudflared
cloudflared tunnel route dns <name> coconailsut.com
cloudflared tunnel route dns <name> www.coconailsut.com
cloudflared tunnel route dns <name> bareformbysh.com
```

App env and first build:

```bash
cp .env.example .env  # .env.example is not yet in the repo; create .env manually
$EDITOR .env          # fill SESSION_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD_HASH
npm ci && npm run build
pm2 start ./dist/server/entry.mjs --name nail
pm2 startup systemd   # run the printed sudo command
pm2 save
```

Open `https://coconailsut.com/admin` and complete TOTP enrollment.

Known operational gaps:

- **No GitHub Actions runner is currently registered.** Push-triggered `Deploy` runs stay queued; deploy manually or re-register the runner with `deploy/install-runner.sh`.
- **The 4-hour backup cron is not installed.** `deploy/backup-to-github.sh` works but must be scheduled; it logs to `~/log/backup.log`.
- The development mirror cron is installed at 03:00 daily (`~/nail-dev-log/mirror.log`).

## Security model

| Layer      | Control                                                                                                                                              |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Network    | Cloudflare Tunnel: no inbound 80/443 ports exposed. SSH on port 2222, key-only, fail2ban, unattended-upgrades.                                       |
| TLS        | Cloudflare edge certificates; the origin only listens on `127.0.0.1:4321`.                                                                           |
| Process    | PM2 process `nail` under user `kainny`, supervised by `pm2-kainny.service`. App binds to `127.0.0.1:4321` only.                                      |
| App        | helmet-style headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy).                                      |
| Auth       | Single admin. Bcrypt password (cost 12) + TOTP (RFC 6238, ±1 step). Session in signed cookies.                                                       |
| CSRF       | Double-submit cookie on every mutating API request.                                                                                                  |
| Rate limit | 10 / 15 min on `/api/auth/*`; 60 / min on other mutating API.                                                                                        |
| Image      | Magic-byte validation, 8 MB cap, `sharp` re-encode to 1600 px WebP, EXIF strip, no metadata kept.                                                    |
| Files      | `~/nail-uploads/` and `~/nail-data/` are `chmod 700`. `manifest.json`, `totp.json`, `audit.log` are `chmod 600`.                                     |
| Backups    | `deploy/backup-to-github.sh` snapshots uploads + manifest to `Kainny2000/nail-website-backups`. The 4-hour cron is **not installed yet**.            |
| Audit      | Every admin action appended to `~/log/audit.log`.                                                                                                    |
| Recovery   | If password lost: edit `ADMIN_PASSWORD_HASH` in `.env`, `pm2 restart nail`. If 2FA lost: delete `~/nail-data/totp.json` and re-enroll on next login. |

## ⚠ Trade-offs you accepted

- **Cloudflare is on the request path.** DNS resolves to Cloudflare proxy IPs, not the home IP. The origin IP is not published, but Cloudflare sees decrypted traffic unless end-to-end encryption is configured.
- **No WAF rules beyond Cloudflare defaults.** Strong rate limits + auth gates are the primary protection; review Cloudflare security settings if traffic grows.

## Operations

| Task             | Command                                                   |
| ---------------- | --------------------------------------------------------- |
| Full status      | `npm run deploy:status`                                   |
| View app logs    | `pm2 logs nail`                                           |
| Restart app      | `pm2 restart nail`                                        |
| View audit log   | `tail -f ~/log/audit.log`                                 |
| View tunnel logs | `journalctl -u cloudflared -n 50 --no-pager`              |
| Manual deploy    | `git pull && npm ci && npm run build && pm2 restart nail` |
| Manual backup    | `bash deploy/backup-to-github.sh`                         |
| Add a new admin  | edit `ADMIN_PASSWORD_HASH` in `.env`, `pm2 restart nail`  |
| Reset 2FA        | `rm ~/nail-data/totp.json` and re-enroll at `/admin`      |

## Type check (optional)

```bash
npx astro check
```

Reports 80+ stylistic warnings (mostly implicit `any` in JSDoc-style TS) under the strict tsconfig that `astro/tsconfigs/strict` enables. None affect the build or runtime; they can be addressed by adding explicit types to the server-side library parameters when convenient.

---

# Coco Nails — Sitio de manicurista

Sitio de portafolio en español para una manicurista (Orem, UT), auto-alojado en un PC de casa y publicado mediante Cloudflare Tunnel.

- **Stack:** Astro 6 (SSR) + `@astrojs/node` + Cloudflare Tunnel + PM2.
- **Admin:** contraseña + TOTP (Google Authenticator / 1Password / Authy), arrastrar para reordenar, subir/reemplazar/eliminar.
- **Almacenamiento:** las imágenes subidas viven en el disco del PC; un script las respalda en un repositorio privado de GitHub (falta instalar el cron).
- **Red:** Cloudflare Tunnel publica el sitio, así que no hacen falta puertos 80/443 entrantes ni actualizador DDNS.

## Estructura del proyecto

(Ver sección en inglés arriba — la estructura es la misma.)

## Desarrollo local

```bash
nvm use 22
npm ci
cp .env.example .env
# genera un secret: openssl rand -base64 32 → SESSION_SECRET
# genera hash de contraseña: npm run hash-password -- "tu-contraseña" → ADMIN_PASSWORD_HASH
chmod 600 .env
npm run dev   # http://127.0.0.1:4321
```

`.env` se carga automáticamente desde el directorio de trabajo gracias a `dotenv/config` (importado al inicio de `src/middleware.ts`). No hace falta ningún truco de shell.

Visita `http://127.0.0.1:4321/admin` para iniciar sesión.

## Despliegue a producción

Ejecuta `npm run deploy:status` en el host de producción para verificar cada capa.

Alojamiento actual:

- PC de casa, usuario Linux `kainny`, checkout en `/home/kainny/Desktop/Nail Server`.
- El proceso PM2 `nail` ejecuta `npm start` (`node --env-file=.env ./dist/server/entry.mjs`) en `127.0.0.1:4321`.
- PM2 es supervisado por la unidad de usuario systemd `pm2-kainny.service` (linger activado).
- Cloudflare Tunnel (`cloudflared.service`, configuración `/etc/cloudflared/config.yml`) publica `coconailsut.com`, `www.coconailsut.com` y `bareformbysh.com` hacia `http://localhost:4321`.
- DNS y TLS los maneja Cloudflare (proxificado), así que no hacen falta puertos entrantes ni DDNS.
- `src/middleware.ts` redirige `www.coconailsut.com` y `bareformbysh.com` a `https://coconailsut.com`.
- Caddy está instalado pero inactivo. `deploy/Caddyfile` y los scripts de Porkbun son legado y no forman parte del flujo actual.

Reconstrucción y reinicio manual (mientras no haya runner de CI):

```bash
git pull
npm ci
npm run build
pm2 restart nail
curl -fsS http://127.0.0.1:4321/api/healthz
```

Creación inicial o recuperación del túnel:

```bash
sudo apt install cloudflared
cloudflared tunnel login
cloudflared tunnel create <name>
# Escribe tunnel id, credentials-file e ingress para los tres hostnames
# (service: http://localhost:4321) en /etc/cloudflared/config.yml.
sudo systemctl enable --now cloudflared
cloudflared tunnel route dns <name> coconailsut.com
cloudflared tunnel route dns <name> www.coconailsut.com
cloudflared tunnel route dns <name> bareformbysh.com
```

Variables de entorno y primer build:

```bash
cp .env.example .env  # .env.example aún no existe en el repo; crea .env manualmente
$EDITOR .env          # rellena SESSION_SECRET, ADMIN_USERNAME, ADMIN_PASSWORD_HASH
npm ci && npm run build
pm2 start ./dist/server/entry.mjs --name nail
pm2 startup systemd   # ejecuta el comando sudo que imprime
pm2 save
```

Abre `https://coconailsut.com/admin` y completa la inscripción de TOTP.

Brechas operativas conocidas:

- **No hay runner de GitHub Actions registrado.** Los despliegues por push quedan en cola; despliega manualmente o registra el runner con `deploy/install-runner.sh`.
- **El cron de respaldo cada 4 horas no está instalado.** `deploy/backup-to-github.sh` funciona pero debe programarse; escribe en `~/log/backup.log`.
- El cron del espejo a desarrollo está instalado a las 03:00 diarias (`~/nail-dev-log/mirror.log`).

## Modelo de seguridad

| Capa         | Control                                                                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Red          | Cloudflare Tunnel: sin puertos 80/443 entrantes expuestos. SSH en puerto 2222, solo llave, fail2ban, unattended-upgrades.                                 |
| TLS          | Certificados en el borde de Cloudflare; el origen solo escucha en `127.0.0.1:4321`.                                                                       |
| Proceso      | Proceso PM2 `nail` bajo el usuario `kainny`, supervisado por `pm2-kainny.service`. La app escucha solo en `127.0.0.1:4321`.                               |
| App          | Cabeceras tipo helmet (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy).                                          |
| Auth         | Un solo admin. Contraseña con Bcrypt (coste 12) + TOTP (RFC 6238, ±1 paso). Sesión en cookies firmadas.                                                   |
| CSRF         | Cookie double-submit en cada petición API que modifica estado.                                                                                            |
| Rate limit   | 10 / 15 min en `/api/auth/*`; 60 / min en el resto de API que modifica.                                                                                   |
| Imágenes     | Validación de magic bytes, tope 8 MB, re-codificación con `sharp` a WebP 1600 px, EXIF eliminado.                                                         |
| Archivos     | `~/nail-uploads/` y `~/nail-data/` en `chmod 700`. `manifest.json`, `totp.json`, `audit.log` en `chmod 600`.                                              |
| Respaldos    | `deploy/backup-to-github.sh` copia uploads + manifest a `Kainny2000/nail-website-backups`. El cron cada 4h **aún no está instalado**.                     |
| Auditoría    | Cada acción admin se agrega a `~/log/audit.log`.                                                                                                          |
| Recuperación | Si pierdes la contraseña: edita `ADMIN_PASSWORD_HASH` en `.env` y `pm2 restart nail`. Si pierdes 2FA: borra `~/nail-data/totp.json` y vuelve a inscribir. |

## ⚠ Trade-offs que aceptaste

- **Cloudflare está en la ruta de las peticiones.** El DNS resuelve a IPs proxificadas de Cloudflare, no a la IP de casa. La IP de origen no se publica, pero Cloudflare ve el tráfico descifrado salvo que configures cifrado de extremo a extremo.
- **Sin reglas WAF más allá de las de Cloudflare.** Los rate limits estrictos y la auth son la protección principal; revisa la configuración de seguridad de Cloudflare si el tráfico crece.

## Operaciones

| Tarea                    | Comando                                                     |
| ------------------------ | ----------------------------------------------------------- |
| Estado completo          | `npm run deploy:status`                                     |
| Ver logs de la app       | `pm2 logs nail`                                             |
| Reiniciar la app         | `pm2 restart nail`                                          |
| Ver log de auditoría     | `tail -f ~/log/audit.log`                                   |
| Ver logs del túnel       | `journalctl -u cloudflared -n 50 --no-pager`                |
| Despliegue manual        | `git pull && npm ci && npm run build && pm2 restart nail`   |
| Respaldo manual          | `bash deploy/backup-to-github.sh`                           |
| Cambiar contraseña admin | edita `ADMIN_PASSWORD_HASH` en `.env`, `pm2 restart nail`   |
| Resetear 2FA             | `rm ~/nail-data/totp.json` y vuelve a inscribir en `/admin` |
