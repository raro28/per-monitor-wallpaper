import * as Main from 'resource:///org/gnome/shell/ui/main.js';

// Eval helper only — no patching. Turns on unsafe_mode and exposes globalThis.__p so probes
// reach Main and the session mode without imports. Supports unlock-dialog so it survives a
// session-mode push; enable it first so it sits at the bottom of the enable stack.
export default class EvalHelper {
  enable() {
    globalThis.global.context.unsafe_mode = true;
    globalThis.__p = { Main, sessionMode: Main.sessionMode };
  }
  disable() {
    delete globalThis.__p;
  }
}
