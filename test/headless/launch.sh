#!/usr/bin/env bash
# Start a headless GNOME Shell with two virtual monitors on the bus from .session/env.sh.
# Run after `source .session/env.sh`. Background it (`launch.sh &`); logs to $PMW_HEADLESS_LOG.
set -eu
: "${DBUS_SESSION_BUS_ADDRESS:?source test/headless/.session/env.sh first}"
HERE="$(cd "$(dirname "$0")" && pwd)"
echo $$ > "$HERE/.session/shell.pid"   # exec keeps this pid; stop.sh reads it
exec gnome-shell --headless --wayland --no-x11 \
  --virtual-monitor 1280x800 --virtual-monitor 1280x800 \
  >"${PMW_HEADLESS_LOG:-/tmp/pmw-headless.log}" 2>&1
