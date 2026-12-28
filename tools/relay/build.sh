#!/bin/sh
# Build optional loopback media without sudo. Input is a private directory
# containing the exact six files from sources.json. No downloads or installs.
set -eu
umask 077
export LC_ALL=C SOURCE_DATE_EPOCH=1795104000
here=$(CDPATH= cd -P -- "$(dirname -- "$0")" && pwd -P)
if [ "$#" != 2 ]; then
  echo 'Usage: ./build.sh SOURCE_DIRECTORY NEW_OUTPUT_FILE' >&2
  exit 2
fi
src=$(CDPATH= cd -P -- "$1" && pwd -P)
out="$(CDPATH= cd -P -- "$(dirname -- "$2")" && pwd -P)/$(basename -- "$2")"
test ! -e "$out" && test ! -L "$out" || { echo 'Output exists' >&2; exit 2; }
work=$(mktemp -d /tmp/veynelo-media.XXXXXXXX)
trap 'rm -rf -- "$work"' EXIT
trap 'exit 1' INT TERM HUP
cd "$work"

# Copy and validate before running any recipe from the dependencies.
python3 - "$here/sources.json" "$src" <<'PYTHON'
import hashlib, json, sys
from pathlib import Path
for name, info in json.loads(Path(sys.argv[1]).read_bytes()).items():
    data = (Path(sys.argv[2]) / name).read_bytes()
    if Path(name).name != name or hashlib.sha256(data).hexdigest() != info["sha256"]:
        sys.exit(f"Archive mismatch {name}")
    Path(name).write_bytes(data)
PYTHON
for f in ./*.deb; do dpkg-deb -x "$f" tools; done
for f in ./*.tar.gz; do tar xzf "$f" --no-same-owner; done
inc="$work/tools/usr/include/x86_64-linux-musl"
ln -s /usr/include/linux /usr/include/asm-generic /usr/include/x86_64-linux-gnu/asm "$inc/"
sed "s|/usr/|$work/tools/usr/|g" tools/usr/lib/x86_64-linux-musl/musl-gcc.specs > specs
cat > musl-gcc <<'CC_WRAPPER'
#!/bin/sh
exec x86_64-linux-gnu-gcc -specs "$VY_TOOLS/specs" "-ffile-prefix-map=$VY_TOOLS=." -static-pie "$@"
CC_WRAPPER
chmod 700 musl-gcc
prefix=/opt/veynelo-media
stage=$work/stage
dest=$stage$prefix
export VY_TOOLS="$work" PATH="$work:$PATH" CC=musl-gcc
export PKG_CONFIG_SYSROOT_DIR="$stage" PKG_CONFIG_PATH="$dest/lib/pkgconfig" PKG_CONFIG_LIBDIR="$dest/lib/pkgconfig"
export CFLAGS="-O2 -fstack-protector-strong -fPIC"
export LDFLAGS="-Wl,-z,relro,-z,now"
threads=${JOBS:-3}
(
  cd openssl-3.5.9
  perl Configure linux-x86_64 --prefix="$prefix" --libdir=lib --openssldir=/etc/ssl \
    threads no-shared no-dso no-module no-tests no-docs no-apps
  grep -q 'define OPENSSL_THREADS' include/openssl/configuration.h
  make -j"$threads" build_libs
  make -j"$threads" DESTDIR="$stage" install_dev
)
export CPPFLAGS="-I$dest/include"
LDFLAGS="$LDFLAGS -L$dest/lib"
(
  cd libevent-2.1.13-stable
  ./configure --prefix="$prefix" --enable-static --disable-shared --disable-samples \
    --disable-libevent-regress --enable-openssl
  make -j"$threads"
  make -j"$threads" DESTDIR="$stage" install
)
(
  cd coturn-4.19.2
  export TURN_NO_PROMETHEUS=1 TURN_NO_SYSTEMD=1 TURN_NO_SQLITE=1 TURN_NO_PQ=1
  export TURN_NO_MYSQL=1 TURN_NO_MONGO=1 TURN_NO_HIREDIS=1 TURN_NO_SCTP=1
  ./configure --prefix="$prefix" --disable-rpath
  event="-levent_core -levent_extra -levent_openssl -levent_pthreads -levent"
  make -j"$threads" "LDFLAGS=$LDFLAGS -lrt -lresolv -Wl,--start-group $event -lssl -lcrypto -pthread -Wl,--end-group" bin/turnserver
)
cp coturn-4.19.2/bin/turnserver turnserver
strip --strip-debug turnserver
if readelf -l -d turnserver | grep -E 'INTERP|\(NEEDED\)|TEXTREL'; then exit 1; fi
readelf -h turnserver | grep -E 'Type: +DYN'
if grep -aFq "$work" turnserver; then echo 'Build path embedded' >&2; exit 1; fi
./turnserver --version 2>&1 | grep -F 4.19.2
cp --no-clobber turnserver "$out"
sha256sum "$out"
