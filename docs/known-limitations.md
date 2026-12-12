# Known limitations

Current, verified behavioral limitations. Add to this list when a defect is accepted as a
known limitation rather than fixed.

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
- A foreign patch layered *above* the extension's `_createBackground` wrapper keeps that wrapper
  referenced in the call chain, so `disable()` cannot remove it while the foreign layer is present
  (GNOME's `InjectionManager` has the same limit). It is then an inactive pass-through — calls the
  original, runs no hook. Once the layers above it restore and it is back on top, it removes itself
  on its next call (`src/lib/patch.ts`; issue #19).
