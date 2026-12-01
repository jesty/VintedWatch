#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${PUBLIC_URL:?Set PUBLIC_URL to your HTTPS domain, pointing to this server}"
[[ "$PUBLIC_URL" =~ ^https://[a-zA-Z0-9][a-zA-Z0-9.-]+$ ]] || { echo 'PUBLIC_URL must be an HTTPS hostname without a path' >&2; exit 1; }
[[ "$(id -u)" == 0 ]] || { echo 'Run as root' >&2; exit 1; }
command -v docker >/dev/null && docker compose version >/dev/null || { echo 'Use a DigitalOcean Docker Marketplace Droplet with Compose installed' >&2; exit 1; }
command -v git >/dev/null || { apt-get update && apt-get install -y git; }
command -v openssl >/dev/null || { apt-get update && apt-get install -y openssl; }
dir=/opt/secondwatch
if [[ ! -d "$dir/.git" ]]; then git clone --branch main https://github.com/jesty/VintedWatch.git "$dir"; fi
cd "$dir"
if [[ ! -f .env ]]; then
 printf 'PUBLIC_URL=%s\nSESSION_SECRET=%s\n' "$PUBLIC_URL" "$(openssl rand -hex 32)" > .env
fi
chmod 600 .env
if ! grep -Fxq "PUBLIC_URL=$PUBLIC_URL" .env; then echo 'Existing PUBLIC_URL differs; refusing to invalidate existing passkeys' >&2; exit 1; fi
cat > compose.digitalocean.yaml <<'YAML'
services:
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
      - "443:443/udp"
    environment:
      PUBLIC_URL: ${PUBLIC_URL}
    volumes:
      - ./deploy/digitalocean/Caddyfile:/etc/caddy/Caddyfile:ro
      - caddy-data:/data
      - caddy-config:/config
volumes:
  caddy-data:
  caddy-config:
YAML
docker compose -f compose.yaml -f compose.digitalocean.yaml up -d --build
echo "SecondWatch: $PUBLIC_URL (ensure DNS and ports 80/443 are reachable)"
