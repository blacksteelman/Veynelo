#!/usr/bin/env bash
# Update only a standard installation. Never replace environment or live data.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run: sudo bash linux/update-systemd.sh'; exit 1; }
source_dir="$(cd -- "$(dirname -- "$0")/.." && pwd)"
[[ "$source_dir" != /opt/voxora ]] || { echo 'Extract the new ZIP to a separate directory first.'; exit 1; }
[[ -f /opt/voxora/server.mjs && -f /etc/voxora/voxora.env ]] || { echo 'Standard VEYNELO installation not found. Do not use this updater for Docker/custom paths.'; exit 1; }
[[ "$(systemctl show voxora -p WorkingDirectory --value)" == /opt/voxora ]] || { echo 'Custom service: update manually.'; exit 1; }
grep -Eq '^DATA_DIR=/var/lib/voxora[[:space:]]*$' /etc/voxora/voxora.env || { echo 'Custom DATA_DIR: back up and update manually.'; exit 1; }
[[ "$(/usr/bin/node -p 'Number(process.versions.node.split(".")[0])')" -ge 22 ]] || { echo 'Node.js 22+ required at /usr/bin/node.'; exit 1; }
[[ -f "$source_dir/public/vendor/noise/dist/rnnoise.wasm" ]] || { echo 'Incomplete release: RNNoise binary missing.'; exit 1; }
# Every stylesheet and script the page loads must be in the release (taken from index.html, not a fixed list).
for asset in presence-model.js server-presence.js voice-playback.js noise-gate.js $(grep -oE '(href|src)="/[A-Za-z0-9._-]+\.(css|js)"' "$source_dir/public/index.html" | sed -E 's#^(href|src)="/##; s#"$##'); do
  [[ -f "$source_dir/public/$asset" ]] || { echo "Incomplete release: $asset missing."; exit 1; }
done
/usr/bin/node --check "$source_dir/server.mjs"
version="$(tr -d '\r\n' < "$source_dir/VERSION")"
# Any 7.x release from 7.3 on (the data format is compatible across them).
[[ "$version" =~ ^(7\.([3-9]|[1-9][0-9]+)|([89]|[1-9][0-9]+)\.[0-9]+)\.[0-9]+$ ]] || { echo "Unexpected release version: $version (expected 7.3 or newer)."; exit 1; }
echo "Update VEYNELO to $version. Current calls will end. Data and environment will be preserved."
echo 'A root-only backup of /opt/voxora, /var/lib/voxora and /etc/voxora will be saved in /var/backups.'
read -r -p 'Type UPDATE to continue: ' answer
[[ "$answer" == UPDATE ]] || exit 0
umask 077
backup_dir="$(mktemp -d /var/backups/voxora-$(date +%Y%m%d-%H%M%S)-XXXXXX)"
echo "Backup: $backup_dir"
stopped=0
recover_service(){ if [[ "$stopped" == 1 ]]; then echo "Update failed. Backup: $backup_dir. Check service logs; restore program.tar.gz if needed."; systemctl start voxora || true; fi; }
trap recover_service EXIT
# The unit may have been edited earlier (install, manual change): reload so systemd does not warn and uses the current file.
systemctl daemon-reload
systemctl stop voxora
stopped=1
tar -czpf "$backup_dir/program.tar.gz" -C /opt voxora
tar -czpf "$backup_dir/data.tar.gz" -C /var/lib voxora
tar -czpf "$backup_dir/config.tar.gz" -C /etc voxora
cp -a /etc/systemd/system/voxora.service "$backup_dir/voxora.service"
if [[ -f /etc/caddy/Caddyfile ]]; then cp -a /etc/caddy/Caddyfile "$backup_dir/Caddyfile"; fi
# The standard service and all environment values (domain, TURN, ports) remain unchanged.
cp -a "$source_dir/public/." /opt/voxora/public/
install -m 0644 "$source_dir/server.mjs" /opt/voxora/server.mjs
install -m 0644 "$source_dir/VERSION" /opt/voxora/VERSION
# Desktop auto-update: the installer and latest.json that VEYNELO clients download from this server.
if [[ -d "$source_dir/updates" ]]; then rm -rf /opt/voxora/updates; mkdir -p /opt/voxora/updates; cp -a "$source_dir/updates/." /opt/voxora/updates/; chown -R root:root /opt/voxora/updates; chmod -R a+rX /opt/voxora/updates; fi
chown -R root:root /opt/voxora/public
systemctl start voxora
stopped=0
# 14.0: the update checks itself. The new server must answer on its own port with the new version within 30 seconds;
# otherwise the previous program is put back from the backup made above and started again. Data and settings are not touched.
port="$(grep -E '^PORT=' /etc/voxora/voxora.env | tail -n 1 | cut -d= -f2 | tr -d '[:space:]')"; port="${port:-8787}"
answered=''
for _ in $(seq 1 15); do
  sleep 2
  answered="$(/usr/bin/node -e 'fetch("http://127.0.0.1:"+process.argv[1]+"/api/health",{signal:AbortSignal.timeout(1500)}).then(r=>r.json()).then(j=>console.log(String(j.version||"")),()=>{})' "$port" 2>/dev/null || true)"
  [[ "$answered" == "$version" ]] && break
done
if [[ "$answered" != "$version" ]]; then
  echo "The new version did not answer (expected $version, got '${answered:-nothing}'). Putting the previous program back."
  systemctl stop voxora || true
  failed_dir="/opt/voxora.failed-$(date +%Y%m%d-%H%M%S)"
  mv /opt/voxora "$failed_dir"
  tar -xzpf "$backup_dir/program.tar.gz" -C /opt
  systemctl start voxora
  sleep 3
  systemctl --no-pager --full status voxora || true
  echo "ROLLED BACK to the previous version. The failed files are in $failed_dir, the log: journalctl -u voxora -n 80"
  echo "Backup kept: $backup_dir"
  exit 1
fi
systemctl --no-pager --full status voxora
echo "Program updated to $version and answering on port $port. Backup: $backup_dir"
echo "To return to the previous version by hand: sudo systemctl stop voxora && sudo tar -xzpf $backup_dir/program.tar.gz -C /opt && sudo systemctl start voxora"
echo 'Check your HTTPS /api/ready. VEYNELO 8.4+ clients update themselves from this server; older clients need 16.0.x installed once.'
echo 'The script does not change Caddy/coturn or confirm external voice connectivity.'
