# per-monitor-wallpaper@ekthor

A minimal GNOME Shell extension that paints each monitor its own wallpaper, read from
`~/.config/per-monitor-wallpaper/config.json`. It works where GNOME's `spanned` wallpaper
cannot tile (mixed-resolution / rotated monitors), and it is writer-agnostic — any tool, or
you by hand, can write the config.

The per-monitor wallpapers show on the desktop, in the overview, during workspace-switch
animations, and on the lock screen (blurred, as GNOME draws it).

![Two monitors with different wallpapers, light style above and dark style below](docs/screenshots/two-monitors.png)

## Requires / Works with

| | Role | Required |
|---|---|---|
| [GNOME Shell 51](https://gitlab.gnome.org/GNOME/gnome-shell) (with [Glycin](https://gitlab.gnome.org/GNOME/glycin), `gi://Gly`) | hosts the extension (`metadata.json` pins `shell-version` to `51`) | yes |
| **[Mural](https://github.com/raro28/mural)** >= 2.0.0 | writes the `light`/`dark` config this extension reads. [Mural](https://github.com/raro28/mural) < 2.0.0 writes the legacy flat shape, which is read as both styles | optional (writer) |
| **[user-theme-sync](https://github.com/raro28/user-theme-sync)** preferences | embed [Mural](https://github.com/raro28/mural)'s editor and write the same `light`/`dark` config | optional (writer) |
| any other tool, or a hand edit | writes the config | optional (writer) |

## Install

From [COPR](https://copr.fedorainfracloud.org/coprs/raro28/wdm/) (Fedora 45 x86_64):

```bash
sudo dnf copr enable raro28/wdm
sudo dnf install gnome-shell-extension-per-monitor-wallpaper
```

The package does not enable the extension. On Wayland, log out and back in once, then run
`gnome-extensions enable per-monitor-wallpaper@ekthor`.

From source:

```bash
./install.sh            # build dist/ then symlink it into the extensions dir + enable
./install.sh --copy     # copy instead of symlink
./install.sh --uninstall
```

On Wayland a newly-installed extension requires one logout/login before it loads; after
that, changes are live.

## Config

`~/.config/per-monitor-wallpaper/config.json`:

```json
{
  "light": {
    "default": "/path/to/day.jpg",
    "monitors": {
      "DP-1":   { "file": "/path/to/left.jpg",  "mode": "zoom" },
      "HDMI-1": { "file": "/path/to/right.jpg", "mode": "fit"  }
    }
  },
  "dark": {
    "default": "/path/to/night.jpg",
    "monitors": {
      "DP-1":   { "file": "/path/to/left-dark.jpg" }
    }
  }
}
```

- `light` is painted under the light style, `dark` under the dark style
  (`org.gnome.desktop.interface color-scheme` = `prefer-dark`). Switching style repaints
  every monitor.
- Keys under `monitors` are mutter connector names (e.g. `DP-1`, `HDMI-1`, `eDP-1`).
- `mode` controls scaling: `zoom` (cover/crop, default), `fill` (stretch), `fit` (letterbox), `center` (native resolution, centered).

Resolution order, the legacy flat shape and writer compatibility (including
[Mural](https://github.com/raro28/mural) < 2.0.0): [docs/config-contract.md](docs/config-contract.md).

Use the **[Mural](https://github.com/raro28/mural)** app to pick a wallpaper and fit-mode per monitor on a to-scale
arrangement.

Any tool can write this file automatically; you can also edit it by hand.

## License

[GPL-3.0-or-later](LICENSE)
