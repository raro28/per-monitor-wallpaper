# Claude Code Instructions — per-monitor-wallpaper

## What this project is

A minimal **GNOME Shell extension** (`per-monitor-wallpaper@ekthor`) that paints each
monitor its own wallpaper, read from `~/.config/per-monitor-wallpaper/config.json`. It works
where GNOME's `spanned` wallpaper can't tile (mixed-resolution / rotated monitors).

The extension is a **reader**. The config is **writer-agnostic**: any tool, or the user by
hand, can write it — an automated script, or a standalone GUI editor. The JSON schema is the
interface between writers and the reader — see "Config contract".

Target host: **Fedora 45, GNOME Shell 51**. `metadata.json` pins `shell-version`
to `51`. (GNOME 51 removed `Meta.Background.set_file()`; backgrounds are built from a
Glycin-decoded `CoglTexture` via `set_texture()` — see `src/runtime/texture.ts`.)

## Chat format

These rules bind your replies and any document you write or edit, equally.

- Only hard verified facts. Analytically verify any claim before stating it.
- No assumptions, no hypotheticals. If one is unavoidable, mark it visibly as such.
- Verify against the code and a real run on this host — not prior knowledge or stale docs.
- No silent scope: report what you ran, what passed, and what you skipped.
- Not chatty. State facts directly — no narrative framing, preamble, or filler.
- Avoid antithesis prose ("not X, but Y"; "it isn't this, it's that"). State the fact once.

## Verify, don't assert — applied to this repo

"Verified" means reproduced on this host, not "the build passed". A green `tsc`/`eslint`/build
proves the bundle compiles; it proves **nothing** about runtime behavior.

- `src/lib/*` (`config`, `mode`, `patch`) is **pure and node-testable** — this is the only
  code `npm test` covers. Changes here are verifiable headlessly.
- `src/extension.ts` and `src/runtime/*` (shell-side) run inside gnome-shell. They are
  verifiable on this host without installing, in a headless gnome-shell on a private bus
  (see "Runtime verification"). Behavior in the operator's real session (install + one
  logout/login on Wayland, see "Install & runtime") is a separate claim; say so when it is
  unverified rather than implying it was checked.

## Debugging login-time behavior

Facts established while fixing the v2.2.1 overview bug on GNOME Shell 50.2. The overview
signal names and private fields these rely on were confirmed identical on 51 by offline
shell-JS/typelib inspection (see "Porting to a new GNOME release"); the reproduction itself
was not re-run on 51. Each cost a wrong hypothesis.

- **Reproduce on the install path that fails.** `./install.sh` symlinks into
  `~/.local/share`; a system-wide install under `/usr/share` behaves differently: `enable()`
  runs at a different point in shell startup and login behavior differs. The v2.2.1 overview
  bug reproduced only from the system-wide path, never from the symlink, across repeated
  reboots. To debug it, `sudo install` `dist/{extension.js,metadata.json}` into the system
  extension directory and remove the user symlink.
- **A correct background may not be displayed.** GNOME can open the session in the overview,
  with `global.window_group` hidden; what is on screen then is the overview's own background
  actors, filled from `gsettings picture-uri` (one image on every monitor). Check
  `global.window_group.visible` and `Main.overview.visible` before treating it as an assign
  or repaint bug.
- **`disable()` does not run at logout.** State it writes (the gsettings re-seed) does not
  happen on the way out; the next `enable()` sees whatever was left behind.
- **`Meta.Background` exposes no `file` through introspection** (reads back null). To tell
  our background from GNOME's, tag the object we construct and read the tag back.

## Porting to a new GNOME release

The private shell API this extension reads is not in `@girs`; re-check it on each major bump.
The surface to verify: `Main.layoutManager._bgManagers` plus each manager's
`_monitorIndex`/`backgroundActor`; `Main.overview._overview`, its `.visible` getter and the
`showing`/`shown`/`hidden` signal names; the overview manager path `_controls`/`.controls` →
`_workspacesDisplay._workspacesViews` → `_workspaces` (or `_workspacesView._workspaces`, or
`_workspace`) → `_background._bgManager`; `global.backend.get_monitor_manager()`; the
`Meta.Background` texture API; `ui/workspaceAnimation.js`'s export `WorkspaceBackground` with
its prototype method `_createBackground()` and the `_bgManager` it sets; `ui/unlockDialog.js`'s
export `UnlockDialog` with its prototype method `_createBackground(monitorIndex)`, which pushes
onto `_bgManagers`; `Main.screenShield._dialog`; and `ui/background.js` `BackgroundManager`'s
`changed` signal (emitted after it swaps `backgroundActor`). Missing hook points are logged and
leave those backgrounds GNOME's (`hookAfter` returns null).

Verify without a live session of the new release: fetch (do not install) its `gnome-shell` and
`mutter` packages, unpack them, extract the shell JS with
`objcopy -O binary --only-section=.gresource.shell_js_resources libshell-<N>.so`, load that blob
with `Gio.Resource`, and enumerate `/org/gnome/shell/ui/*.js`; inspect the native
`Meta` surface with `GIRepository` 3.0 against the extracted `Meta-<N>.typelib`.

GNOME 51 example (the v2.3.0 port): `Meta.Background.set_file()` and `Meta.BackgroundImageCache`
were removed; images decode in JS via Glycin to a `CoglTexture` passed to
`set_texture(texture, style, colorState)` — see `src/runtime/texture.ts`. `gi://Gly` resolves
to `Gly-2` on Fedora 45.

## Architecture

One esbuild entry point, two code zones:

- `src/extension.ts` — runtime entry; runs **inside** gnome-shell.
- `src/lib/` — pure, runtime-agnostic logic (`config`, `mode`, `patch`). Unit-tested. No
  `gi://` imports. `patch.ts`: `wrapAfter` wraps a method to run a hook after it and returns
  its restore; `hookAfter` is a `wrapAfter` whose `ensure()` wraps again when the method is
  none of its wrappers.
- `src/runtime/` — shell-side units (`colorScheme`, `configSource`, `debouncer`,
  `desktopBackgrounds`, `loginSeed`, `overviewBackgrounds`, `texture`,
  `transientBackgrounds`). `texture.ts` decodes a file to a `CoglTexture` via Glycin
  (`gi://Gly`); its type shim is `src/gi-gly.d.ts`. `src/shell-ui.d.ts` declares the shell
  module @girs lacks (`ui/unlockDialog.js`).

Who paints which background:

- Desktop (`Main.layoutManager._bgManagers`): `desktopBackgrounds` resolves the config per
  monitor and sets each manager's `backgroundActor.content.background`.
- Overview (one manager per monitor and workspace): `overviewBackgrounds` resolves the config
  on `showing`/`shown`.
- Workspace-switch animation and lock screen: `transientBackgrounds` wraps
  `WorkspaceBackground.prototype._createBackground` and `UnlockDialog.prototype._createBackground`
  (`hookAfter`). Each new manager is given the desktop manager's current background for its
  monitor, again on its `changed` (it swapped its actor, e.g. on a color-scheme change), and
  after every `desktopBackgrounds.apply()` (`refresh`). It reads no config and decodes nothing.
  `refresh` also wraps a `_createBackground` again (and logs it) when the method is no longer
  the extension's wrapper, e.g. another patcher restored a method it saved before the wrapper
  was installed; a re-wrapped `UnlockDialog` method also tracks the built lock screen.
  A tracked manager is dropped when its current actor is destroyed. `disable()` restores both
  methods and disconnects every handler; backgrounds already set stay until GNOME replaces them.

`gi://*` and `resource://*` imports are externalized at bundle time. GJS ambient globals
(`log`, `globalThis`) are declared in `eslint.config.js`.

## Build & verify loop

```bash
npm run check    # tsc --noEmit (excludes *.test.ts)
npm run lint     # eslint src
npm test         # esbuild src/lib/*.test.ts -> node --test
npm run build    # esbuild extension.ts -> dist/ (ESM), copies metadata.json
```

CI (`.github/workflows/ci.yml`) runs check → lint → test → build on pull requests and pushes
to `main`. `.github/workflows/release.yml` runs the same four on `v*` tags, then
packages `dist/{extension.js,metadata.json}` + `LICENSE` + `README.md` into a tarball
release. Keep all four green before claiming done.

## Install & runtime

`./install.sh` builds `dist/` then symlinks it into the user extensions dir and enables it
(`--copy` to copy, `--uninstall` to remove). On Wayland a newly-installed extension requires
**one logout/login** before it loads; after that, config changes are live.

## Session modes

`metadata.json` sets `"session-modes": ["user", "unlock-dialog"]`. Justification: the lock
screen's backgrounds (`ui/unlockDialog.js`, one blurred `BackgroundManager` per monitor) are
filled from gsettings `picture-uri(-dark)`, one image on every monitor; the extension sets them
to the per-monitor wallpapers. It draws no UI and handles no input. While locked it keeps its
config-file and color-scheme watchers, repaints the desktop backgrounds behind the shield, and
mirrors them into the lock screen's. With `["user"]` alone the shell disables it on lock (the
lock screen then shows `picture-uri` on every monitor) and enables it on unlock.

Staying enabled across a lock also means (from the code): the texture cache is not cleared
on lock, so unlock decodes nothing; `seedLoginBackground` runs on `enable()`/`disable()` only,
no longer on every lock cycle.

The shell builds the lock screen in `ScreenShield.activate()` before it pushes the
`unlock-dialog` session mode, so an `enable()` during that mode change (an extension rebase)
finds it built; `enable()` therefore also tracks `Main.screenShield._dialog._bgManagers`.

## Config contract (load-bearing — do not break)

`~/.config/per-monitor-wallpaper/config.json`:

```json
{ "light": { "default": "/day.jpg",   "monitors": { "DP-1": { "file": "/l.jpg", "mode": "zoom" } } },
  "dark":  { "default": "/night.jpg", "monitors": { "DP-1": { "file": "/l-dark.jpg" } } } }
```

- One block per color mode. Active mode: `org.gnome.desktop.interface color-scheme` =
  `prefer-dark` → `dark`, else `light`. `changed::color-scheme` repaints every monitor
  through the same debounced path as a config change.
- Each block: `default` (path string or `{file, mode}`) and `monitors`, keyed by **mutter
  connector names** (`DP-1`, `HDMI-1`, `eDP-1`).
- `mode`: `zoom` (cover/crop, default), `fill` (stretch), `fit` (letterbox), `center`.
- Per monitor, active mode M, other mode O: `M.monitors[c]` → `M.default` →
  `O.monitors[c]` → `O.default` → unset. An unset monitor's current background is left
  unchanged: GNOME's on first paint, the previously painted image after a live config or
  color-scheme repaint.
- No version field: the shape is v2 when a `light` or `dark` key is present. The legacy
  flat shape (`{ "default", "monitors" }`) is still read and serves both modes. Once a
  `light` or `dark` key exists, top-level `default`/`monitors` are ignored.
- `toV2` in `src/lib/config` always returns v2 that resolves as its input: legacy input is
  copied into both blocks; v2 input drops top-level `default`/`monitors`, and a non-object
  block becomes `{}`. `setMonitorEntry(cfg, mode, connector, file, fitMode)` returns
  `toV2(cfg)` with that one entry set.
- Writers: Mural >= 2.0.0 and user-theme-sync's preferences (which embed Mural's editor)
  write v2. Mural < 2.0.0 writes the flat shape (on a v2 file it adds a top-level `monitors`,
  which is ignored). Adding a `light`/`dark` block by hand to a flat file makes its flat keys
  dead; move them under `light`.
- Parsing is tolerant: invalid JSON, a non-object block, `monitors` or entry reads as unset.
- The login seed writes gsettings `picture-uri` from the light default and
  `picture-uri-dark` from the dark default (each resolved as for a monitor absent from the
  config). GNOME's own backgrounds read `picture-uri-dark` under `prefer-dark`.
- `src/lib/config.ts` and `src/lib/mode.ts` are self-contained (no `gi://`, no runtime
  deps) so writers can copy them verbatim.

This schema is consumed by the extension and written by external tools. A schema change is a
breaking change across writers — treat it as one: update README, `src/lib/config`, and the
writers in lockstep, and bump deliberately.

## Known limitations

- Decoded textures stay cached until `disable()` (`src/runtime/texture.ts`), keyed by path +
  mtime with no eviction; after a color-scheme toggle both modes' images are held. Each is
  width × height × 4 bytes: 88,473,600 B (84.4 MiB) for 5760×3840.
- The first toggle to a mode decodes its images synchronously on the compositor thread. The
  Glycin decode of a synthetic 5760×3840 JPEG measured 235–258 ms per image on this host
  (Ryzen 9 5950X; GPU upload not included).
- Uneven crossfade on toggle (also present before light/dark): each background manager's
  `changed` handler (`src/runtime/desktopBackgrounds.ts`, `connectManagers`) calls `apply()`,
  which repaints every manager.
- Monitor hotplug: the shell rebuilds the desktop managers with GNOME's background, and they
  keep it until the debounced `apply()` (150 ms). Measured with `Main.layoutManager._monitorsChanged()`
  called directly (no real connector change): GNOME's at 0, 50, 100 ms, ours from 150 ms. While
  locked the lock screen rebuilds its managers on the same signal and mirrors the desktop's
  until that `apply()` (from the code).
- A `_createBackground` wrapper dropped by another patcher's restore is put back only at the
  next `refresh` (config, color-scheme or monitor change); lock screens and workspace switches
  built before that show GNOME's background. A patch over the wrapper also makes `refresh`
  wrap again (it logs it); the hook then runs once per wrapper in the chain (tracking is
  idempotent). The shell's own extension disable does not drop it: it disables the extensions
  enabled later (this one included) first and re-enables them after ("rebase").

## Runtime verification

Headless method (scripts are scratch, not in the repo): `env -i` with `HOME`,
`XDG_CONFIG_HOME`, `XDG_DATA_HOME`, `XDG_CACHE_HOME`, `XDG_STATE_HOME`, `XDG_RUNTIME_DIR` set to
throwaway dirs (`XDG_RUNTIME_DIR` short: the Wayland socket path is limited to 108 bytes), then
`dbus-run-session -- gnome-shell --headless --wayland --no-x11 --virtual-monitor 1280x800
--virtual-monitor 1280x800` (connectors `Meta-0` at x 0, `Meta-1` at x 1280). `dist/` is copied
to `$XDG_DATA_HOME/gnome-shell/extensions/per-monitor-wallpaper@ekthor` (it takes precedence
over a system-wide copy of the same UUID; the shell logs that) and enabled through
`org.gnome.shell enabled-extensions` before the shell starts. A test-only extension sets
`global.context.unsafe_mode` for `org.gnome.Shell.Eval` / `org.gnome.Shell.Screenshot` and
drives a virtual pointer. Images are generated solid colours, distinct per mode and monitor,
and another for gsettings `picture-uri(-dark)`; screenshots are sampled at 5 points per
monitor. Animations slowed with `St.Settings.slow_down_factor`. 0 `JS ERROR` in every run below.

Runs on GNOME Shell 51.1 (v3.1.0):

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

Not run: a real login session, a touchpad swipe or keyboard workspace switch (same
`_prepareWorkspaceSwitch` path), dynamic workspaces, a real hotplug.

## Document hygiene

Docs (this file, README, design notes) hold **current truth or explicitly-marked WIP only** —
never "we said X, now Y" deliberation history. When something changes, rewrite in place.

Specs and plans under `docs/superpowers/` **are committed** in this repo (they are version-
controlled deliverables here, unlike some sibling projects). Keep them current with reality.

## Working conventions

- **Operator decides scope.** No "while I'm here" additions — any feature, dependency, or
  refactor beyond the task goes in only when asked. Suggest with rationale + cost; never assume.
- **No embedded scripts:** do not embed one language inside another via heredocs or inline
  strings. Extract logic to a named file and invoke it. Single-line invocations are fine.
- **Propagate fixes:** when fixing a defect, grep the tree for the same pattern. Local
  correctness is not global correctness — and a fix in `lib/` may need mirroring in a writer.
- **Style:** terse and factual in code, comments, and commits. Match the surrounding file's
  brevity and idiom. Keep edits minimal.

## Environment

An **`rtk` hook** rewrites shell commands. When you need raw, unfiltered output (a valid
applyable diff, exact `ls`/`find` results), run it via `rtk proxy <cmd>`.

## Git

- Commit or push only when explicitly asked.
- Default branch `main`; feature work on `feat/*` branches. Commits use Conventional Commits
  with a scope: `feat(runtime):`, `fix(runtime):`, `build:`, `release(vX.Y.Z):`.
- Releases ship by pushing a `v*` tag (triggers the CI release job).
- Post-merge cleanup only for branches you created or were asked to merge: prove merged-ness
  (branch tip is an ancestor of `main`), then delete with `git branch -d` (safe), never `-D`.
