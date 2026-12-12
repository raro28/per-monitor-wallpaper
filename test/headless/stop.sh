#!/usr/bin/env bash
# Stop the headless session started by run.sh + launch.sh (this session only, by recorded pid).
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
WORK="$HERE/.session"
[ -f "$WORK/shell.pid" ] && kill "$(cat "$WORK/shell.pid")" 2>/dev/null && echo "stopped gnome-shell"
[ -f "$WORK/dbus.pid" ]  && kill "$(cat "$WORK/dbus.pid")"  2>/dev/null && echo "stopped dbus-daemon"
rm -f "$WORK/shell.pid"
