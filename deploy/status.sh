#!/usr/bin/env bash
# Report where the production site is hosted and whether each layer is healthy.
#
# Usage:
#   bash deploy/status.sh
#   npm run deploy:status
#
# Run this on the production host for the local checks to be meaningful.
# The script is read-only and never prints secrets.

set -uo pipefail

DOMAIN="${DOMAIN:-coconailsut.com}"
APP_URL="${APP_URL:-http://127.0.0.1:4321}"
PM2_APP="${PM2_APP:-nail}"
PM2_DEV_APP="${PM2_DEV_APP:-nail-dev}"
BACKUP_REPO="${BACKUP_REPO:-Kainny2000/nail-website-backups}"
BACKUP_LOG="${BACKUP_LOG:-$HOME/log/backup.log}"
MIRROR_LOG="${MIRROR_LOG:-$HOME/nail-dev-log/mirror.log}"
REPO_SLUG="${REPO_SLUG:-Kainny2000/nail-website}"

section() {
  printf '\n== %s ==\n' "$1"
}

value() {
  local label="$1"
  shift
  printf '%-22s %s\n' "$label" "${*:-unknown}"
}

section "Host"
value "machine:" "$(hostname)"
value "repo:" "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
value "time:" "$(date -Iseconds)"
if command -v curl >/dev/null 2>&1; then
  value "public IP:" "$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || echo unreachable)"
fi

section "Public site"
if command -v curl >/dev/null 2>&1; then
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 8 "https://$DOMAIN/" 2>/dev/null || true)"
  value "https://$DOMAIN:" "${code:-unreachable}"
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "$APP_URL/api/healthz" 2>/dev/null || true)"
  value "local healthz:" "${code:-unreachable}"
else
  value "public check:" "curl not installed"
fi

section "DNS"
if command -v dig >/dev/null 2>&1; then
  value "$DOMAIN A:" "$(dig +short A "$DOMAIN" 2>/dev/null | tr '\n' ' ' | sed 's/ $//')"
  value "$DOMAIN AAAA:" "$(dig +short AAAA "$DOMAIN" 2>/dev/null | tr '\n' ' ' | sed 's/ $//')"
elif command -v getent >/dev/null 2>&1; then
  value "$DOMAIN:" "$(getent ahosts "$DOMAIN" 2>/dev/null | awk 'NR==1 {print $1}')"
else
  value "DNS lookup:" "dig/getent not installed"
fi
value "note:" "Cloudflare-proxied addresses, not the origin IP"

section "App process (PM2)"
if command -v pm2 >/dev/null 2>&1; then
  pm2 describe "$PM2_APP" 2>/dev/null |
    grep -E 'status|uptime|restarts|exec cwd|script path|script args' |
    sed 's/\x1B\[[0-9;]*[mK]//g; s/│//g; s/^ *//'
  if pm2 describe "$PM2_DEV_APP" >/dev/null 2>&1; then
    printf '\n(development instance)\n'
    pm2 describe "$PM2_DEV_APP" 2>/dev/null |
      grep -E 'status|uptime|restarts|exec cwd' |
      sed 's/\x1B\[[0-9;]*[mK]//g; s/│//g; s/^ *//'
  fi
else
  value "pm2:" "not installed or not on PATH"
fi

section "Public edge (Cloudflare Tunnel)"
if command -v systemctl >/dev/null 2>&1; then
  value "cloudflared.service:" "$(systemctl is-active cloudflared 2>/dev/null || echo unknown)"
fi
if [[ -r /etc/cloudflared/config.yml ]]; then
  printf 'ingress:\n'
  grep -E 'hostname:|service:' /etc/cloudflared/config.yml | sed 's/^ *//'
else
  value "tunnel config:" "/etc/cloudflared/config.yml not readable (try sudo)"
fi
value "dashboard:" "Cloudflare Zero Trust > Networks > Tunnels"

section "Deploys (GitHub Actions)"
if command -v gh >/dev/null 2>&1; then
  gh run list --repo "$REPO_SLUG" --limit 3 \
    --json status,conclusion,headBranch,displayTitle,createdAt \
    --jq '.[] | "\(.status)/\(.conclusion // "-") \(.headBranch) \(.createdAt) \(.displayTitle)"' 2>/dev/null ||
    value "runs:" "unavailable (gh auth?)"
  runners="$(gh api "repos/$REPO_SLUG/actions/runners" --jq '.total_count' 2>/dev/null || true)"
  value "registered runners:" "${runners:-unknown}"
  if [[ "$runners" == "0" ]]; then
    value "warning:" "no self-hosted runner; push-triggered deploys will stay queued"
  fi
else
  value "gh:" "not installed"
fi

section "Backups"
if [[ -f "$BACKUP_LOG" ]]; then
  tail -n 3 "$BACKUP_LOG"
else
  value "backup log:" "missing ($BACKUP_LOG) - backup cron may not be installed"
fi
value "target repo:" "$BACKUP_REPO"

section "Development mirror"
if [[ -f "$MIRROR_LOG" ]]; then
  tail -n 3 "$MIRROR_LOG"
else
  value "mirror log:" "missing ($MIRROR_LOG)"
fi