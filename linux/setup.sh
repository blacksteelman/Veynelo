#!/usr/bin/env bash
# VEYNELO server in one command (Debian/Ubuntu, also Fedora/RHEL-like):
#   sudo bash linux/setup.sh voice.example.com            — HTTPS via Caddy + built-in STUN
#   sudo bash linux/setup.sh voice.example.com --turn     — plus coturn for strict/mobile networks
# Safe to run again: existing settings in /etc/voxora/voxora.env and data in /var/lib/voxora are kept.
set -euo pipefail

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*"; }
fail() { printf '  \033[31m✗\033[0m %s\n' "$*"; exit 1; }

[[ ${EUID:-$(id -u)} -eq 0 ]] || fail "Запусти через sudo: sudo bash linux/setup.sh ваш-домен"
source_dir="$(cd -- "$(dirname -- "$0")/.." && pwd)"
domain="${1:-}"; want_turn=0
for arg in "$@"; do [[ "$arg" == "--turn" ]] && want_turn=1; done
[[ "$domain" == --* ]] && domain=""
if [[ -z "$domain" && -t 0 ]]; then
  read -r -p "Домен сервера (например voice.example.com или имя.duckdns.org): " domain
fi
domain="$(printf '%s' "$domain" | tr 'A-Z' 'a-z' | sed 's#^https\?://##; s#/.*$##')"
[[ "$domain" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || fail "Нужен домен (HTTPS обязателен для микрофона). Бесплатно: duckdns.org"

if command -v apt-get >/dev/null; then pm=apt; elif command -v dnf >/dev/null; then pm=dnf; else fail "Поддерживаются Debian/Ubuntu (apt) и Fedora/RHEL (dnf)"; fi
pkg() { if [[ $pm == apt ]]; then DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "$@" >/dev/null; else dnf install -y -q "$@" >/dev/null; fi; }

say "1/5 Node.js"
need_node=1
if command -v node >/dev/null && [[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ]]; then need_node=0; fi
if [[ $need_node == 1 ]]; then
  [[ $pm == apt ]] && { apt-get update -qq >/dev/null; pkg ca-certificates curl gnupg; }
  if [[ $pm == apt ]]; then curl -fsSL https://deb.nodesource.com/setup_22.x | bash - >/dev/null; else curl -fsSL https://rpm.nodesource.com/setup_22.x | bash - >/dev/null; fi
  pkg nodejs
fi
ok "Node.js $(node -v)"

say "2/5 Сервер VEYNELO"
bash "$source_dir/linux/install-systemd.sh" >/dev/null
env_file=/etc/voxora/voxora.env
set_env() { if grep -q "^$1=" "$env_file"; then sed -i "s#^$1=.*#$1=$2#" "$env_file"; else printf '%s=%s\n' "$1" "$2" >> "$env_file"; fi; }
set_env STUN_PUBLIC_HOST "$domain"
if [[ -d "$source_dir/updates" ]]; then rm -rf /opt/voxora/updates; cp -a "$source_dir/updates" /opt/voxora/updates; chmod -R a+rX /opt/voxora/updates; fi
ok "Служба voxora установлена, данные в /var/lib/voxora"

say "3/5 HTTPS (Caddy)"
if ! command -v caddy >/dev/null; then
  if [[ $pm == apt ]]; then
    pkg debian-keyring debian-archive-keyring apt-transport-https curl gnupg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
    curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
    apt-get update -qq >/dev/null; pkg caddy
  else dnf install -y -q 'dnf-command(copr)' >/dev/null; dnf copr enable -y @caddy/caddy >/dev/null; pkg caddy; fi
fi
if [[ -f /etc/caddy/Caddyfile ]] && grep -q "$domain" /etc/caddy/Caddyfile; then ok "Caddy уже настроен для $domain"
else
  [[ -f /etc/caddy/Caddyfile ]] && cp -a /etc/caddy/Caddyfile "/etc/caddy/Caddyfile.before-voxora.$(date +%s)"
  printf '%s {\n    reverse_proxy 127.0.0.1:8787\n    encode zstd gzip\n}\n' "$domain" > /etc/caddy/Caddyfile
fi
systemctl enable --now caddy >/dev/null 2>&1; systemctl reload caddy || systemctl restart caddy
ok "Caddy выпустит сертификат для https://$domain сам"

say "4/5 Голос через сложные сети (TURN)"
if [[ $want_turn == 1 ]]; then
  pkg coturn
  secret="$(grep -s '^static-auth-secret=' /etc/turnserver.conf | cut -d= -f2)"; [[ -n "$secret" ]] || secret="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
  cat > /etc/turnserver.conf <<EOF
listening-port=3478
fingerprint
use-auth-secret
static-auth-secret=$secret
realm=$domain
min-port=49160
max-port=49200
no-cli
no-tlsv1
no-tlsv1_1
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
EOF
  [[ -f /etc/default/coturn ]] && sed -i 's/^#\?TURNSERVER_ENABLED=.*/TURNSERVER_ENABLED=1/' /etc/default/coturn
  systemctl enable --now coturn >/dev/null 2>&1; systemctl restart coturn
  set_env BUILTIN_STUN 0
  set_env TURN_URLS "turn:$domain:3478?transport=udp,turn:$domain:3478?transport=tcp"
  set_env TURN_SECRET "$secret"
  ok "coturn: порты 3478 и 49160–49200/udp"
else
  set_env BUILTIN_STUN 1
  warn "TURN не ставим. Если у кого-то из друзей мобильный интернет или строгая сеть — запусти ещё раз с --turn"
fi
if command -v ufw >/dev/null && ufw status | grep -q active; then
  ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null; ufw allow 3478 >/dev/null
  [[ $want_turn == 1 ]] && ufw allow 49160:49200/udp >/dev/null
  ok "Брандмауэр ufw: порты открыты"
elif command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then
  for p in 80/tcp 443/tcp 443/udp 3478/udp 3478/tcp; do firewall-cmd -q --permanent --add-port=$p; done
  [[ $want_turn == 1 ]] && firewall-cmd -q --permanent --add-port=49160-49200/udp
  firewall-cmd -q --reload; ok "Брандмауэр firewalld: порты открыты"
fi
systemctl restart voxora

say "5/5 Проверка"
problems=0
sleep 2
if systemctl is-active --quiet voxora && curl -fsS --max-time 5 http://127.0.0.1:8787/api/ready >/dev/null; then ok "VEYNELO отвечает на этом сервере"; else warn "VEYNELO не отвечает: journalctl -u voxora -n 50"; problems=1; fi
resolved="$(getent ahostsv4 "$domain" | awk 'NR==1{print $1}')"
public_ip="$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || true)"
if [[ -z "$resolved" ]]; then warn "Домен $domain пока не находится в DNS — проверь запись A"; problems=1
elif [[ -n "$public_ip" && "$resolved" != "$public_ip" ]]; then warn "Домен указывает на $resolved, а у сервера адрес $public_ip — поправь запись A (или это роутер с пробросом портов)"; problems=1
else ok "Домен $domain → $resolved"; fi
for i in 1 2 3 4 5 6; do curl -fsS --max-time 8 "https://$domain/api/ready" >/dev/null 2>&1 && break; sleep 5; done
if curl -fsS --max-time 8 "https://$domain/api/ready" >/dev/null 2>&1; then ok "HTTPS работает: https://$domain"; else warn "HTTPS пока не отвечает. Нужны открытые порты 80 и 443 (и проброс на роутере, если сервер дома)"; problems=1; fi
[[ $want_turn == 1 ]] && { systemctl is-active --quiet coturn && ok "TURN работает" || { warn "coturn не запустился: journalctl -u coturn -n 50"; problems=1; }; }

say "Готово"
echo "  Адрес для друзей и для приложения VEYNELO: https://$domain"
echo "  Настройки: $env_file · Данные: /var/lib/voxora · Логи: journalctl -u voxora -f"
echo "  Обновление позже: sudo bash linux/update-systemd.sh (из новой папки Voxora-Linux)"
[[ $problems == 0 ]] || echo "  Есть предупреждения выше — после исправления просто запусти скрипт ещё раз."
