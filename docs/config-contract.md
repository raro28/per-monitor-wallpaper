# Config contract (load-bearing — do not break)

`~/.config/per-monitor-wallpaper/config.json` is the interface between the extension (reader)
and external writers. A schema change is a breaking change across writers — treat it as one:
update [README](../README.md), `src/lib/config`, and the writers in lockstep, and bump
deliberately.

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
  `light` or `dark` key exists, top-level `default`/`monitors` are ignored. The extension
  reads the `light`/`dark` shape from 3.0.0; older versions read only the flat shape.
- `toV2` in `src/lib/config` always returns v2 that resolves as its input: legacy input is
  copied into both blocks; v2 input drops top-level `default`/`monitors`, and a non-object
  block becomes `{}`. `setMonitorEntry(cfg, mode, connector, file, fitMode)` returns
  `toV2(cfg)` with that one entry set.
- Writers: [Mural](https://github.com/raro28/mural) >= 2.0.0 and
  [user-theme-sync](https://github.com/raro28/user-theme-sync)'s preferences (which embed Mural's editor) write v2.
  Mural < 2.0.0 writes the flat shape (on a v2 file it adds a top-level `monitors`, which is ignored). Adding a
  `light`/`dark` block by hand to a flat file makes its flat keys dead; move them under `light`.
- Parsing is tolerant: invalid JSON, a non-object block, `monitors` or entry reads as unset.
- The login seed writes gsettings `picture-uri` from the light default and
  `picture-uri-dark` from the dark default (each resolved as for a monitor absent from the
  config). GNOME's own backgrounds read `picture-uri-dark` under `prefer-dark`.
- `src/lib/config.ts` and `src/lib/mode.ts` are self-contained (no `gi://`, no runtime
  deps) so writers can copy them verbatim.
