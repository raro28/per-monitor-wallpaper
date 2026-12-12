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

Code layout, who-paints-what and session modes: [docs/architecture.md](docs/architecture.md).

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
  (method and runs: [docs/runtime-verification.md](docs/runtime-verification.md)). Behavior in
  the operator's real session (install + one logout/login on Wayland, see "Install & runtime")
  is a separate claim; say so when it is unverified rather than implying it was checked.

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

## Config contract (load-bearing — do not break)

`~/.config/per-monitor-wallpaper/config.json`:

```json
{ "light": { "default": "/day.jpg",   "monitors": { "DP-1": { "file": "/l.jpg", "mode": "zoom" } } },
  "dark":  { "default": "/night.jpg", "monitors": { "DP-1": { "file": "/l-dark.jpg" } } } }
```

- One block per color mode. Active mode from `org.gnome.desktop.interface color-scheme`
  (`prefer-dark` → `dark`, else `light`).
- Each block: `default` (path or `{file, mode}`) and `monitors`, keyed by **mutter connector
  names** (`DP-1`, `HDMI-1`, `eDP-1`).
- `mode`: `zoom` (cover/crop, default), `fill` (stretch), `fit` (letterbox), `center`.
- Resolution per monitor, active mode M, other mode O: `M.monitors[c]` → `M.default` →
  `O.monitors[c]` → `O.default` → unset (current background left unchanged).

This schema is consumed by the extension and written by external tools. A schema change is a
breaking change across writers — treat it as one: update README, `src/lib/config`, and the
writers in lockstep, and bump deliberately. Full spec (legacy flat shape, `toV2`/
`setMonitorEntry`, writer matrix, login seed, tolerant parsing, copy-verbatim lib files):
[docs/config-contract.md](docs/config-contract.md).

## Document hygiene

Docs (this file, README, the `docs/` reference files, design notes) hold **current truth or
explicitly-marked WIP only** — never "we said X, now Y" deliberation history. When something
changes, rewrite in place.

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
- `main` is protected: merges need the `build` check green (no bypass) and one non-self
  approval (admins may bypass the review only). Push changes through a PR, including
  `release(vX.Y.Z)` version bumps; tag `v*` on `main` after merge to ship a release.
- Post-merge cleanup only for branches you created or were asked to merge: prove merged-ness
  (branch tip is an ancestor of `main`), then delete with `git branch -d` (safe), never `-D`.

## Reference docs

Detail that a session needs only for a specific task (not auto-loaded — read on demand):

- [docs/architecture.md](docs/architecture.md) — code zones, who paints which background, session modes.
- [docs/config-contract.md](docs/config-contract.md) — full config schema and writer rules.
- [docs/shell-internals.md](docs/shell-internals.md) — debugging login-time behavior; re-checking the private shell API on a GNOME bump.
- [docs/runtime-verification.md](docs/runtime-verification.md) — headless verification method and the runs performed.
- [docs/known-limitations.md](docs/known-limitations.md) — accepted behavioral limitations.
