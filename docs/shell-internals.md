# Working against the private shell API

The extension reads GNOME Shell internals that `@girs` does not type. This file collects the
method for debugging login-time behavior and for re-checking the private surface on each GNOME
major bump. Behavioral rules for working here live in [CLAUDE.md](../CLAUDE.md).

## Debugging login-time behavior

Facts established while fixing the v2.2.1 overview bug on GNOME Shell 50.2. The overview
signal names and private fields these rely on were confirmed identical on 51 by offline
shell-JS/typelib inspection (see "Porting to a new GNOME release" below); the reproduction
itself was not re-run on 51. Each cost a wrong hypothesis.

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
