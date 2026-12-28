#!/bin/sh
# Local QA only. Never installs a service, contacts a publisher or opens a browser.
set -eu
umask 077
base=$(CDPATH= cd -P -- "$(dirname -- "$0")" && pwd -P)
cd "$base"
media=0
if [ "${1:-}" = "--media" ]; then
  media=1
  shift
  if [ -n "${VEYNELO_TEST_TURN_PORT:-}" ]; then
    echo 'Выберите встроенный либо уже запущенный локальный TURN.' >&2
    exit 2
  fi
fi
if [ "$#" -gt 1 ]; then
  printf '%s\n' 'Запустите ./start.sh [--media] [порт]' >&2
  exit 2
fi
port=${1:-18741}
case "$port" in
  ''|*[!0-9]*|0*|??????*) printf '%s\n' 'Укажите порт от 1024 до 65535.' >&2; exit 2 ;;
esac
if [ "$port" -lt 1024 ] || [ "$port" -gt 65535 ]; then
  printf '%s\n' 'Укажите порт от 1024 до 65535.' >&2
  exit 2
fi
if ! sha256sum -c --status SHA256SUMS; then
  printf '%s\n' 'Файлы сборки не прошли проверку. Распакуйте оригинал в отдельную папку.' >&2
  exit 1
fi
profile=${VEYNELO_TEST_PROFILE:-"$base/profile-$port"}
set -- serve --server "$base/Linux/veynelo-server" --public "$base/public" \
  --profile "$profile" --port "$port" --guarded --restarts 1
if [ "$media" = "1" ]; then
  set -- "$@" --local-turn "$base/lab/turnserver"
elif [ -n "${VEYNELO_TEST_TURN_PORT:-}" ]; then
  if [ -z "${TURN_SECRET:-}" ]; then
    printf '%s\n' 'Для уже работающего локального TURN нужен TURN_SECRET.' >&2
    exit 2
  fi
  set -- "$@" --turn-port "$VEYNELO_TEST_TURN_PORT"
fi
printf 'После события ready откройте http://127.0.0.1:%s/  ·  Остановка Ctrl+C\n' "$port" >&2
exec "$base/lab/veynelo-lab" "$@"
