// User-only: disabled by the shell on the unlock-dialog session mode. Enabled before
// per-monitor-wallpaper, its disable rebases the extensions enabled above it (pmw included).
// Counts enable/disable on globalThis.__u so a probe can confirm it was cycled.
export default class UserOnly {
  enable() {
    const g = (globalThis.__u = globalThis.__u || { enables: 0, disables: 0 });
    g.enables++;
  }
  disable() {
    if (globalThis.__u) globalThis.__u.disables++;
  }
}
