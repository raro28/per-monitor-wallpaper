# Architecture

Reference for the extension's code layout and which unit paints which background.
Behavioral rules for working here live in [CLAUDE.md](../CLAUDE.md).

## Code zones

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

`gi://*` and `resource://*` imports are externalized at bundle time. GJS ambient globals
(`log`, `globalThis`) are declared in `eslint.config.js`.

## Who paints which background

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
