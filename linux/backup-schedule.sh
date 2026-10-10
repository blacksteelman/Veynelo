#!/usr/bin/env bash
# 14.0: backups on a schedule for a standard VEYNELO server (systemd timer). Nothing is sent anywhere:
# archives stay on this machine, the oldest are removed by the rule below.
#   sudo bash linux/backup-schedule.sh                 every night at 04:30, keep 14 archives in /var/backups/voxora
#   sudo bash linux/backup-schedule.sh 7               keep 7 archives
#   sudo bash linux/backup-schedule.sh 14 /mnt/disk    another directory
#   sudo bash linux/backup-schedule.sh status          when the last copy was made, how many there are, how much they take
#   sudo bash linux/backup-schedule.sh off             remove the schedule (archives stay)
# Restore: sudo bash linux/restore.sh <archive>.  A copy on the same disk does not save from a dead disk —
# from time to time take the newest archive to another machine.
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo 'Run: sudo bash linux/backup-schedule.sh'; exit 1; }
unit=/etc/systemd/system/voxora-backup.service
timer=/etc/systemd/system/voxora-backup.timer
script=/opt/voxora/backup.sh
if [[ "${1:-}" == off ]]; then
  systemctl disable --now voxora-backup.timer 2>/dev/null || true
  rm -f -- "$unit" "$timer"
  systemctl daemon-reload
  echo 'The backup schedule is removed. Existing archives are not touched.'
  exit 0
fi
if [[ "${1:-}" == status ]]; then
  dir="$(grep -oE 'VOXORA_BACKUP_DIR=[^ "]+' "$unit" 2>/dev/null | cut -d= -f2 || true)"; dir="${dir:-/var/backups/voxora}"
  if systemctl is-enabled --quiet voxora-backup.timer 2>/dev/null; then echo 'Schedule: on'; systemctl list-timers voxora-backup.timer --no-pager 2>/dev/null | sed -n '1,2p'; else echo 'Schedule: off'; fi
  count="$(ls -1 "$dir"/voxora-backup-*.tar.gz 2>/dev/null | wc -l)"
  echo "Archives in $dir: $count"
  if [[ "$count" -gt 0 ]]; then echo "Newest: $(ls -1t "$dir"/voxora-backup-*.tar.gz | head -n 1)"; echo "Size of all: $(du -sh "$dir" | cut -f1)"; fi
  exit 0
fi
keep="${1:-14}"
out="${2:-/var/backups/voxora}"
[[ "$keep" =~ ^[0-9]+$ && "$keep" -ge 1 && "$keep" -le 365 ]] || { echo 'How many archives to keep: a number from 1 to 365.'; exit 1; }
[[ "$out" == /* ]] || { echo 'The directory must be a full path, for example /var/backups/voxora'; exit 1; }
source_dir="$(cd -- "$(dirname -- "$0")" && pwd)"
[[ -f "$source_dir/backup.sh" ]] || { echo 'backup.sh not found next to this script.'; exit 1; }
[[ -d /opt/voxora ]] || { echo 'Standard VEYNELO installation not found (/opt/voxora).'; exit 1; }
install -m 0755 "$source_dir/backup.sh" "$script"
mkdir -p "$out"; chmod 700 "$out"
cat > "$unit" <<UNIT
[Unit]
Description=VEYNELO backup
[Service]
Type=oneshot
Environment=VOXORA_BACKUP_KEEP=$keep VOXORA_BACKUP_DIR=$out
ExecStart=/usr/bin/env bash $script
Nice=10
UNIT
cat > "$timer" <<'TIMER'
[Unit]
Description=VEYNELO backup every night
[Timer]
OnCalendar=*-*-* 04:30:00
RandomizedDelaySec=15min
Persistent=true
[Install]
WantedBy=timers.target
TIMER
systemctl daemon-reload
systemctl enable --now voxora-backup.timer
echo "Backups: every night at about 04:30, the $keep newest are kept in $out."
echo 'Making the first copy now…'
systemctl start voxora-backup.service
systemctl --no-pager --lines=4 status voxora-backup.service || true
echo 'Check later: sudo bash linux/backup-schedule.sh status'
