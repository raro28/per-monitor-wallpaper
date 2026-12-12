# Headless runtime verification

Drives per-monitor-wallpaper in a throwaway headless GNOME Shell on a private session bus, so
`src/extension.ts` and `src/runtime/*` can be checked without installing or a logout/login.
Method and recorded runs: [../../docs/runtime-verification.md](../../docs/runtime-verification.md).

## Prerequisites

A Fedora-45 / GNOME-51-class host with `gnome-shell` (headless, `--virtual-monitor`),
`dbus-daemon`, `gjs`, `gsettings`, `gdbus`, and ImageMagick (`magick` or `convert`). Not wired
into CI — it needs a real `gnome-shell`; run it locally.

## Run

```sh
npm run build                                   # produce dist/
test/headless/run.sh                            # set up session + private bus; prints next steps
source test/headless/.session/env.sh
test/headless/launch.sh &                       # headless shell, two virtual monitors
gnome-extensions enable patcher@pmw.test        # helpers, in the order the case needs,
gnome-extensions enable per-monitor-wallpaper@ekthor   # then the extension
gdbus call --session --dest org.gnome.Shell --object-path /org/gnome/Shell \
  --method org.gnome.Shell.Eval "$(cat test/headless/probes/state.js)"
test/headless/stop.sh                           # tear down
```

Enable order is the enable-stack order, which is what the patch and rebase cases depend on.

## Helpers (`extensions/`, not shipped)

- `patcher@pmw.test` — patches `WorkspaceBackground`/`UnlockDialog` `_createBackground` with
  `InjectionManager` before the extension (issue #18 repro). Exposes `globalThis.__pmw`
  (`WB`, `UD`, `origWB`/`origUD`, `testWB`/`testUD`, `im`, `im2`); `im.clear()` is the
  issue-18 drop.
- `probe@pmw.test` — Eval helper, no patching. Exposes `globalThis.__p = { Main, sessionMode }`.
- `useronly@pmw.test` — user-only; the shell disables it on the `unlock-dialog` mode, so enabled
  below the extension it forces a rebase of the extensions above it. Counts on `globalThis.__u`.

## `probes/`

- `state.js` — prototype identity + extension state (needs `patcher@pmw.test`).

## Safety

The helpers set `global.context.unsafe_mode` so `org.gnome.Shell.Eval` works. They are
test-only, live under `test/`, and are never part of the shipped package. Do not enable them in
a real session. The whole session (bus, extensions, config, images) is thrown away under
`.session/` (gitignored).
