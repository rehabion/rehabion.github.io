#!/usr/bin/env bash
# Danisa phone line — one-command Dograh install on a fresh Ubuntu server
# (made for Oracle Cloud "Always Free" Ampere A1: 4 OCPU / 24 GB, arm64; works on any Ubuntu 22.04/24.04 VPS).
#
#   curl -fsSLO https://rehabion.github.io/voice-gateway/setup-oracle.sh   (or copy it over)
#   sudo bash setup-oracle.sh               # install Dograh, print the dashboard URL
#   sudo bash setup-oracle.sh lock          # after you've made YOUR account: close sign-up to everyone else
#   sudo bash setup-oracle.sh update        # pull the newest Dograh images
#   sudo bash setup-oracle.sh status        # is everything running?
set -euo pipefail
DIR=/opt/dograh
say() { printf '\n\033[1;32m▶ %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
[[ $EUID -eq 0 ]] || die "Run with sudo:  sudo bash $0 ${1:-}"

compose() { (cd "$DIR/dograh" 2>/dev/null || cd "$DIR"; docker compose --profile remote "$@"); }

case "${1:-install}" in
lock)
  cd "$DIR/dograh" 2>/dev/null || cd "$DIR"
  grep -q '^ENABLE_SIGNUP=' .env && sed -i 's/^ENABLE_SIGNUP=.*/ENABLE_SIGNUP=false/' .env || echo 'ENABLE_SIGNUP=false' >> .env
  compose up -d
  say "Sign-up is closed. Only existing accounts can log in."; exit 0 ;;
update)
  compose pull && compose up -d && docker image prune -f >/dev/null
  say "Updated."; exit 0 ;;
status)
  compose ps; exit 0 ;;
install) ;;
*) die "Unknown command: $1 (use install, lock, update or status)" ;;
esac

# ── 1. checks ──
. /etc/os-release
[[ "${ID:-}" == "ubuntu" ]] || die "This script expects Ubuntu (found ${ID:-unknown})."
MEM=$(awk '/MemTotal/ {print int($2/1024/1024)}' /proc/meminfo)
CPUS=$(nproc)
(( MEM >= 7 && CPUS >= 2 )) || die "Dograh needs about 8 GB RAM and 4 CPUs (this server: ${MEM} GB, ${CPUS} CPUs). On Oracle, pick VM.Standard.A1.Flex with 4 OCPU / 24 GB."
IP=$(curl -fsS4 --max-time 10 https://api.ipify.org || curl -fsS4 --max-time 10 https://ifconfig.me || true)
[[ "$IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "Couldn't find this server's public IP. Is it reachable from the internet?"
say "Server: ${PRETTY_NAME}, $(uname -m), ${CPUS} CPUs, ${MEM} GB RAM, public IP ${IP}"

# ── 2. swap (Docker builds and pulls are kinder with some) ──
if ! swapon --show | grep -q .; then
  say "Adding 4 GB swap"
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# ── 3. firewall: Oracle's Ubuntu image blocks everything but SSH with iptables, even after you open the ports in the cloud console ──
say "Opening ports 80, 443 (web), 3478, 5349 (TURN) and 49152–49200/udp (call audio)"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq iptables-persistent curl openssl >/dev/null
allow() {   # insert before Oracle's catch-all REJECT rule
  iptables -C INPUT -p "$1" --dport "$2" -m state --state NEW -j ACCEPT 2>/dev/null && return
  local pos; pos=$(iptables -L INPUT --line-numbers -n | awk '/REJECT/ {print $1; exit}')
  iptables -I INPUT "${pos:-1}" -p "$1" --dport "$2" -m state --state NEW -j ACCEPT
}
for p in 80 443 3478 5349; do allow tcp $p; done
for p in 3478 5349 49152:49200; do allow udp $p; done
netfilter-persistent save >/dev/null
command -v ufw >/dev/null && ufw status | grep -q active && { for p in 80 443 3478 5349; do ufw allow $p/tcp; done; for p in 3478 5349 49152:49200; do ufw allow $p/udp; done; } || true

# ── 4. Docker (official script) ──
if ! command -v docker >/dev/null; then
  say "Installing Docker"
  curl -fsSL https://get.docker.com | sh >/dev/null
fi
systemctl enable --now docker >/dev/null
docker compose version >/dev/null || die "docker compose is missing — install the docker-compose-plugin package and re-run."

# ── 5. Dograh (their own remote installer: HTTPS via sslip.io + Let's Encrypt, TURN, nginx) ──
say "Installing Dograh in $DIR (2–5 minutes)"
mkdir -p "$DIR" && cd "$DIR"
curl -fsSL -o setup_remote.sh https://raw.githubusercontent.com/dograh-hq/dograh/main/scripts/setup_remote.sh
chmod +x setup_remote.sh
SERVER_IP="$IP" DEPLOY_MODE=prebuilt ENABLE_TELEMETRY=false FASTAPI_WORKERS="${FASTAPI_WORKERS:-2}" \
  TURN_SECRET="${TURN_SECRET:-$(openssl rand -hex 32)}" LETSENCRYPT_EMAIL="${LETSENCRYPT_EMAIL:-}" ./setup_remote.sh </dev/null

URL="https://${IP//./-}.sslip.io"
say "Done. Open ${URL}"
cat <<EOF

Next (see voice-gateway/README.md in the REHABION repo):
  1. Open ${URL} and create YOUR account.
  2. Close sign-up:            sudo bash $0 lock
  3. In Dograh: add the Gemini key, create the Danisa agent (voice-gateway/danisa-agent.md),
     make an API key, connect a phone/WhatsApp number.
  4. On your laptop, in ai-worker/:
       npx wrangler secret put DOGRAH_URL        → ${URL}
       npx wrangler secret put DOGRAH_API_KEY    → the Dograh API key
       npx wrangler secret put DOGRAH_AGENT      → the agent's UUID
       npx wrangler secret put PHONE_KEY         → a long random password (the same one goes into Dograh's tools)
EOF
