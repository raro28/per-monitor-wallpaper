#!/usr/bin/env bash
# Set up a throwaway GNOME Shell session for headless runtime verification.
# Installs the built extension plus the test helpers in extensions/, writes a config and
# solid-colour images, starts a private session bus, and emits .session/env.sh.
#
# Usage: test/headless/run.sh [DIST_DIR]      (DIST_DIR default: repo dist/, run `npm run build`)
# Then:  source test/headless/.session/env.sh && test/headless/launch.sh &
set -eu

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
DIST="${1:-$REPO/dist}"
UUID="per-monitor-wallpaper@ekthor"
WORK="$HERE/.session"
RT="${XDG_RUNTIME_DIR:-/tmp}/pmw-headless.$$"   # short: the Wayland socket path caps at 108 bytes

[ -f "$DIST/extension.js" ] || { echo "no $DIST/extension.js — run 'npm run build' first" >&2; exit 1; }
command -v gnome-shell  >/dev/null || { echo "gnome-shell not found" >&2; exit 1; }
command -v dbus-daemon  >/dev/null || { echo "dbus-daemon not found" >&2; exit 1; }
if   command -v magick  >/dev/null; then IM=(magick)
elif command -v convert >/dev/null; then IM=(convert)
else echo "ImageMagick (magick/convert) not found" >&2; exit 1; fi

rm -rf "$WORK" "$RT"
mkdir -p "$WORK"/{home,config,data,cache,state}
mkdir -p "$RT"; chmod 700 "$RT"
export HOME="$WORK/home" XDG_CONFIG_HOME="$WORK/config" XDG_DATA_HOME="$WORK/data" \
       XDG_CACHE_HOME="$WORK/cache" XDG_STATE_HOME="$WORK/state" XDG_RUNTIME_DIR="$RT"

export DBUS_SESSION_BUS_ADDRESS="$(dbus-daemon --session --fork --print-address --print-pid=3 3>"$WORK/dbus.pid")"

EXTDIR="$XDG_DATA_HOME/gnome-shell/extensions"
mkdir -p "$EXTDIR/$UUID"
cp "$DIST/extension.js" "$DIST/metadata.json" "$EXTDIR/$UUID/"
for d in "$HERE"/extensions/*/; do cp -r "$d" "$EXTDIR/"; done

CFG="$XDG_CONFIG_HOME/per-monitor-wallpaper"; mkdir -p "$CFG"
"${IM[@]}" -size 64x64 xc:'#808080' "$CFG/light.jpg"
"${IM[@]}" -size 64x64 xc:'#202020' "$CFG/dark.jpg"
printf '{ "light": { "default": "%s/light.jpg" }, "dark": { "default": "%s/dark.jpg" } }\n' "$CFG" "$CFG" > "$CFG/config.json"

gsettings set org.gnome.shell disable-user-extensions false || true
# Start with nothing enabled so the operator controls the enable order (the patch/rebase cases
# depend on it). Without this the shell inherits whatever enabled-extensions it can read.
gsettings set org.gnome.shell enabled-extensions "[]" || true
gsettings set org.gnome.desktop.interface color-scheme 'default' || true

{
  echo "export HOME='$HOME'"
  echo "export XDG_CONFIG_HOME='$XDG_CONFIG_HOME' XDG_DATA_HOME='$XDG_DATA_HOME'"
  echo "export XDG_CACHE_HOME='$XDG_CACHE_HOME' XDG_STATE_HOME='$XDG_STATE_HOME'"
  echo "export XDG_RUNTIME_DIR='$XDG_RUNTIME_DIR'"
  echo "export DBUS_SESSION_BUS_ADDRESS='$DBUS_SESSION_BUS_ADDRESS'"
  echo "export PMW_HEADLESS_LOG='$WORK/shell.log' PMW_HEADLESS_DBUS_PID='$(cat "$WORK/dbus.pid")'"
} > "$WORK/env.sh"

echo "ready. next:"
echo "  source '$WORK/env.sh'"
echo "  '$HERE/launch.sh' &"
echo "  gnome-extensions enable patcher@pmw.test   # or probe@pmw.test / useronly@pmw.test, in the order you need"
echo "  gnome-extensions enable $UUID"
echo "  # drive via: gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \\"
echo "  #              --method org.gnome.Shell.Eval \"\$(cat '$HERE/probes/state.js')\""
echo "  '$HERE/stop.sh'   # when done"
