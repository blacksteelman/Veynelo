#!/usr/bin/env bash
# One-command backup of a standard VEYNELO server: data (rooms, channels, direct messages, accounts, sounds, avatars),
# settings and the service file go into one archive. The server keeps running; nothing is changed.
#   sudo bash linux/backup.sh [output-directory]        (default: /var/backups)
# Restore on the same or a new machine: sudo bash linux/restore.sh <archive>
set -euo pipefail
data_dir="${VOXORA_DATA_DIR:-/var/lib/voxora}"
conf_dir="${VOXORA_CONF_DIR:-/etc/voxora}"
unit_file="${VOXORA_UNIT_FILE:-/etc/systemd/system/voxora.service}"
out_dir="${1:-${VOXORA_BACKUP_DIR:-/var/backups}}"
[[ -d "$data_dir" ]] || { echo "Data directory not found: $data_dir"; exit 1; }
mkdir -p "$out_dir"
stamp="$(date +%Y%m%d-%H%M%S)"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
mkdir -p "$work/voxora-backup"
# A consistent copy first (files may change while people talk), then one archive.
cp -a "$data_dir" "$work/voxora-backup/data"
[[ -d "$conf_dir" ]] && cp -a "$conf_dir" "$work/voxora-backup/config"
[[ -f "$unit_file" ]] && cp -a "$unit_file" "$work/voxora-backup/voxora.service"
[[ -f /opt/voxora/VERSION ]] && cp /opt/voxora/VERSION "$work/voxora-backup/VERSION"
echo "voxora-backup 1 $stamp" > "$work/voxora-backup/MANIFEST"
archive="$out_dir/voxora-backup-$stamp.tar.gz"
umask 077
tar -czpf "$archive" -C "$work" voxora-backup
echo "Backup written: $archive ($(du -h "$archive" | cut -f1))"
echo "It contains password hashes and private messages: keep it private."
# 14.0: with VOXORA_BACKUP_KEEP=N only the N newest archives stay in the output directory (the schedule sets it).
keep="${VOXORA_BACKUP_KEEP:-}"
if [[ "$keep" =~ ^[0-9]+$ && "$keep" -ge 1 ]]; then
  mapfile -t old < <(ls -1t "$out_dir"/voxora-backup-*.tar.gz 2>/dev/null | tail -n +"$((keep + 1))")
  for file in "${old[@]}"; do [[ -f "$file" ]] && rm -f -- "$file" && echo "Old backup removed: $file"; done
  echo "Kept: $(ls -1 "$out_dir"/voxora-backup-*.tar.gz 2>/dev/null | wc -l) archive(s), $(du -sh "$out_dir" | cut -f1) in $out_dir"
fi
