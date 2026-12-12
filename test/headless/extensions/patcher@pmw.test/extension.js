import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as WorkspaceAnimation from 'resource:///org/gnome/shell/ui/workspaceAnimation.js';
import * as UnlockDialog from 'resource:///org/gnome/shell/ui/unlockDialog.js';
import { InjectionManager } from 'resource:///org/gnome/shell/extensions/extension.js';

// Simulates another extension patching _createBackground with InjectionManager BEFORE
// per-monitor-wallpaper is enabled (issue #18). Enable this first. It also turns on
// unsafe_mode (for org.gnome.Shell.Eval) and publishes references on globalThis.__pmw:
//   WB/UD        the two patched prototypes
//   origWB/origUD GNOME's original methods (before any patch)
//   testWB/testUD this helper's override methods
//   im           the InjectionManager that patched before pmw (im.clear() = the issue-18 drop)
//   im2          a spare InjectionManager for the "patch over pmw" case
export default class Patcher {
  enable() {
    globalThis.global.context.unsafe_mode = true;
    const WB = WorkspaceAnimation.WorkspaceBackground.prototype;
    const UD = UnlockDialog.UnlockDialog.prototype;
    const g = (globalThis.__pmw = {});
    g.Main = Main;
    g.WB = WB;
    g.UD = UD;
    g.origWB = WB._createBackground;
    g.origUD = UD._createBackground;
    const im = new InjectionManager();
    im.overrideMethod(WB, '_createBackground', (o) => function (...a) { return o.call(this, ...a); });
    im.overrideMethod(UD, '_createBackground', (o) => function (...a) { return o.call(this, ...a); });
    g.testWB = WB._createBackground;
    g.testUD = UD._createBackground;
    g.im = im;
    g.im2 = new InjectionManager();
  }

  disable() {
    const g = globalThis.__pmw;
    g?.im?.clear();
    g?.im2?.clear();
    delete globalThis.__pmw;
  }
}
