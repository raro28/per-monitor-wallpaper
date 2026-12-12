// Prototype + extension state, for the issue-18 flow. Needs patcher@pmw.test enabled (reads
// its globalThis.__pmw refs). Pass to org.gnome.Shell.Eval; returns a JSON object.
(() => {
  const g = globalThis.__pmw;
  if (!g) return { err: 'patcher@pmw.test not enabled' };
  const ext = g.Main.extensionManager.lookup('per-monitor-wallpaper@ekthor');
  const t = ext && ext.stateObj && ext.stateObj.transient;
  const wb = g.WB._createBackground, ud = g.UD._createBackground;
  return {
    pmwState: ext ? ext.state : null,               // 1 == ENABLED
    wbOrig: wb === g.origWB, udOrig: ud === g.origUD, // reverted to GNOME's (wrapper dropped)
    wbTest: wb === g.testWB, udTest: ud === g.testUD, // the patcher's override
    wbWrapped: wb !== g.origWB && wb !== g.testWB,    // a fresh pmw wrapper
    udWrapped: ud !== g.origUD && ud !== g.testUD,
    hooks: t ? t.hooks.length : null,
    tracked: t ? t.tracked.size : null,
  };
})()
