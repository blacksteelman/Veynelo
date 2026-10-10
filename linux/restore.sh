#!/usr/bin/env bash
# Restore a backup made by linux/backup.sh (same machine or a freshly installed one).
#   sudo bash linux/restore.sh /var/backups/voxora-backup-YYYYMMDD-HHMMSS.tar.gz
# The current data is kept next to the restored one as <data>.before-restore-<time>.
set -euo pipefail
archive="${1:-}"
[[ -f "$archive" ]] || { echo "Usage: sudo bash linux/restore.sh <voxora-backup-….tar.gz>"; exit 1; }
data_dir="${VOXORA_DATA_DIR:-/var/lib/voxora}"
conf_dir="${VOXORA_CONF_DIR:-/etc/voxora}"
work="$(mktemp -d)"; trap 'rm -rf "$work"' EXIT
tar -xzpf "$archive" -C "$work"
[[ -f "$work/voxora-backup/MANIFEST" && -d "$work/voxora-backup/data" ]] || { echo "Not a VEYNELO backup archive."; exit 1; }
if [[ -z "${VOXORA_RESTORE_YES:-}" ]]; then
  echo "Restore VEYNELO data from $archive? Current data will be kept as a copy. Current calls will end."
  read -r -p "Type RESTORE to continue: " answer
  [[ "$answer" == RESTORE ]] || exit 0
fi
running=0
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet voxora 2>/dev/null; then running=1; systemctl stop voxora; fi
stamp="$(date +%Y%m%d-%H%M%S)"
if [[ -d "$data_dir" ]]; then mv "$data_dir" "$data_dir.before-restore-$stamp"; fi
mkdir -p "$(dirname "$data_dir")"
cp -a "$work/voxora-backup/data" "$data_dir"
if [[ -d "$work/voxora-backup/config" && ! -d "$conf_dir" ]]; then mkdir -p "$(dirname "$conf_dir")"; cp -a "$work/voxora-backup/config" "$conf_dir"; echo "Settings restored to $conf_dir"; fi
# The service user owns the data on a standard installation.
if id voxora >/dev/null 2>&1; then chown -R voxora:voxora "$data_dir"; fi
if [[ "$running" == 1 ]]; then systemctl start voxora; fi
echo "Data restored to $data_dir. Previous data: $data_dir.before-restore-$stamp (delete it when everything works)."
