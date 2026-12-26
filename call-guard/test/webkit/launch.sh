#!/bin/bash
# WebKitGTK from unpacked Ubuntu packages (WEBKIT: a folder with usr/ of webkit2gtk-driver and what it needs), without installing anything: its own mount
# namespace lays them over /usr, its own process namespace ends all of it with this process. Needs a display (Xvfb). The driver's address goes to stderr in Chromium's words.
# Nothing is kept: an automation session of WebKitGTK has no profile on disk.
PORT=$(( 20000 + RANDOM % 20000 )); H=$(mktemp -d /tmp/cg-webkit-XXXX); mkdir -p "$H/schemas"; glib-compile-schemas --targetdir="$H/schemas" "${WEBKIT:?}/usr/share/glib-2.0/schemas" 2>/dev/null
( sleep 2; echo "DevTools listening on ws://127.0.0.1:$PORT" >&2 ) &
exec unshare -m --pid --fork --kill-child bash -c 'mount -t overlay overlay -o lowerdir="$1/usr:/usr" /usr; shift; unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY; exec "$@"' _ "$WEBKIT" env HOME="$H" XDG_RUNTIME_DIR="$H" GSETTINGS_SCHEMA_DIR="$H/schemas" GSETTINGS_BACKEND=memory GIO_USE_PROXY_RESOLVER=dummy \
  WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1 LIBGL_ALWAYS_SOFTWARE=1 GDK_BACKEND=x11 /usr/bin/WebKitWebDriver --port=$PORT >/dev/null 2>&1
