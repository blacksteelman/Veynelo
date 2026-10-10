#!/usr/bin/env bash
set -euo pipefail

if [[ ${EUID:-$(id -u)} -ne 0 ]]; then
  echo "Запусти через sudo: sudo bash linux/install-systemd.sh"
  exit 1
fi

command -v node >/dev/null || { echo "Сначала установи Node.js 22 или новее."; exit 1; }
node_major="$(node -p 'Number(process.versions.node.split(`.`)[0])')"
[[ "$node_major" -ge 22 ]] || { echo "Нужен Node.js 22+, найден $(node -v)."; exit 1; }

source_dir="$(cd -- "$(dirname -- "$0")/.." && pwd)"
id voxora >/dev/null 2>&1 || useradd --system --home /var/lib/voxora --shell /usr/sbin/nologin voxora
install -d -o voxora -g voxora /opt/voxora /var/lib/voxora
install -d -m 0750 /etc/voxora
cp -a "$source_dir/." /opt/voxora/
chown -R root:root /opt/voxora
chown -R voxora:voxora /var/lib/voxora
if [[ ! -f /etc/voxora/voxora.env ]]; then
  install -m 0640 -o root -g voxora "$source_dir/linux/voxora.env.example" /etc/voxora/voxora.env
fi
install -m 0644 "$source_dir/linux/voxora.service" /etc/systemd/system/voxora.service
systemctl daemon-reload
systemctl enable --now voxora
systemctl --no-pager --full status voxora || true
echo "Готово. Настройки: /etc/voxora/voxora.env"
