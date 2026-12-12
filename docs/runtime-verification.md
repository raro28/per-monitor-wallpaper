# Runtime verification

How `src/extension.ts` and `src/runtime/*` are verified on this host without installing, and
the runs performed so far. "Verified" means reproduced here, not "the build passed" — see
[CLAUDE.md](../CLAUDE.md) "Verify, don't assert".

## Headless method

Runnable scripts and the test helper extensions are in [`test/headless/`](../test/headless/)
(see its README). The method: `env -i` with `HOME`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`,
`XDG_CACHE_HOME`, `XDG_STATE_HOME`, `XDG_RUNTIME_DIR` set to throwaway dirs (`XDG_RUNTIME_DIR`
short: the Wayland socket path is limited to 108 bytes), then
`dbus-run-session -- gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800
--virtual-monitor 1280x800` (connectors `Meta-0` at x 0, `Meta-1` at x 1280). `dist/` is copied
to `$XDG_DATA_HOME/gnome-shell/extensions/per-monitor-wallpaper@ekthor` (it takes precedence
over a system-wide copy of the same UUID; the shell logs that) and enabled through
`org.gnome.shell enabled-extensions` before the shell starts. A test-only extension sets
`global.context.unsafe_mode` for `org.gnome.Shell.Eval` / `org.gnome.Shell.Screenshot` and
drives a virtual pointer. Images are generated solid colours, distinct per mode and monitor,
and another for gsettings `picture-uri(-dark)`; screenshots are sampled at 5 points per
monitor. Animations slowed with `St.Settings.slow_down_factor`. 0 `JS ERROR` in every run below.

## Runs on GNOME Shell 51.1 (v3.1.0)

- Workspace switch by a wheel scroll on the Activities button (`Main.wm.handleWorkspaceScroll`),
  2 static workspaces, 20x slower, 12 frames: every frame showed the per-monitor colours, in
  light and dark, with and without `default` in the config; every animation manager held the
  extension's `Meta.Background` (184 samples). At real speed the same. With the hook off
  (v3.0.0) the frames showed the seeded `default` on both monitors, or `picture-uri` without one.
- Color scheme flipped to dark during a 40x slower switch: the frames after the flip showed
  the dark per-monitor colours.
- Lock screen: blurred and dimmed per-monitor colours (brightness 0.65) on each monitor in
  light and dark, after a color-scheme flip while locked, after replacing `config.json` while
  locked (monitors swapped), and after `gnome-extensions disable` + `enable` while locked.
  Unlock showed the desktop's per-monitor colours of the current mode. Extension off: the lock
  screen showed `picture-uri` dimmed on both monitors.
- Lifecycle: state `ACTIVE` while locked; across 6 lock cycles and 3 disable/enable cycles
  the desktop managers had 2 `changed` handlers each while enabled and 1 (the shell's) while
  disabled; each lock-screen manager had 1 while enabled and 0 after a disable; tracked managers
  were 2 while locked and 0 after unlock or after a switch ended; both `_createBackground`
  methods were GNOME's after each `disable()` and wrapped after each `enable()`.
- Overview open (10x slower) and app grid: per-monitor colours in every frame.
- Another patcher (a test extension enabled first, `InjectionManager.overrideMethod` on both
  `_createBackground`s), checked by building a `WorkspaceBackground` and calling
  `UnlockDialog.prototype._createBackground` per monitor and reading whether each manager is
  tracked and holds the desktop's background (Fedora 45 container, no lock screen there):
  its `InjectionManager.clear()` at runtime left both untracked; after the next color-scheme
  repaint both were tracked again and each re-wrap was logged once. Its extension disabled
  through the shell instead: tracked throughout (rebase). An `InjectionManager` over the
  wrapper: tracked, `refresh` wrapped again and logged; `disable()` left the test extension's
  methods.
- Keyboard workspace switch (`Main.wm.actionMoveWorkspace`) and a synthetic touchpad swipe
  (`WorkspaceAnimationController._switchWorkspaceBegin`), 2 static workspaces: both built the
  switch animation and the extension tracked its managers during the switch (4), 0 after it
  ended. Same `_prepareWorkspaceSwitch` path as the wheel-scroll switch above.
- Rebase on lock: with a `["user"]`-only extension enabled before this one, pushing the
  `unlock-dialog` session mode disabled the user-only extension and rebased this one — its
  `transient` and `config` were new instances afterwards, confirming `disable()`→`enable()`
  ran (so the texture cache is cleared and re-decoded). No real lock screen in headless; the
  session mode was pushed directly.

Not run: a real login session, dynamic workspaces, a real hotplug.
