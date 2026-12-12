import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as WorkspaceAnimation from 'resource:///org/gnome/shell/ui/workspaceAnimation.js';
import * as UnlockDialog from 'resource:///org/gnome/shell/ui/unlockDialog.js';
import { hookAfter, type AfterHook } from '../lib/patch.js';

// Shell-private members not in @girs public types.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

interface Tracked {
  changedId: number;
  actor: Any;
  destroyId: number;
}

/**
 * Background managers GNOME builds besides the desktop's and the overview's, all reading
 * gsettings `picture-uri(-dark)` (one image on every monitor):
 * - the workspace-switch animation (ui/workspaceAnimation.js `WorkspaceBackground`), one per
 *   monitor and workspace, built at each switch and destroyed when it ends;
 * - the lock screen (ui/unlockDialog.js `UnlockDialog`), one blurred manager per monitor.
 * Each is given the desktop manager's current background for its monitor when it is built,
 * when it swaps its actor (`changed`, e.g. a color-scheme change), and after every desktop
 * repaint (`refresh`). No config read or decode happens here.
 * `refresh` also wraps a `_createBackground` again when its wrapper is no longer the method
 * (e.g. another patcher restored a method it saved before this one wrapped it).
 */
export class TransientBackgrounds {
  private hooks: Array<{ what: string; hook: AfterHook }> = [];
  private tracked = new Map<Any, Tracked>();

  enable(): void {
    this.hook((WorkspaceAnimation as Any).WorkspaceBackground?.prototype, 'WorkspaceBackground',
      (self) => self._bgManager);
    this.hook(UnlockDialog.UnlockDialog?.prototype, 'UnlockDialog',
      (self) => self._bgManagers?.at(-1));
    // The shell builds the lock screen before entering the unlock-dialog session mode, so an
    // enable() during that mode change finds it already built.
    this.trackLockScreen();
  }

  disable(): void {
    for (const { hook } of this.hooks) hook.restore();
    this.hooks = [];
    for (const mgr of [...this.tracked.keys()]) this.untrack(mgr);
  }

  /** Re-mirror every tracked manager; called after the desktop backgrounds are repainted. */
  refresh(): void {
    for (const { what, hook } of this.hooks) {
      if (!hook.ensure()) continue;
      log(`per-monitor-wallpaper: ${what}._createBackground was replaced, wrapped it again`);
      if (what === 'UnlockDialog') this.trackLockScreen();
    }
    for (const mgr of this.tracked.keys()) this.mirror(mgr);
  }

  private hook(proto: Any, what: string, managerOf: (self: Any) => Any): void {
    const hook = proto
      ? hookAfter(proto, '_createBackground', (self) => {
          const mgr = managerOf(self);
          if (mgr) this.track(mgr);
        }, (e) => log(`per-monitor-wallpaper: ${what} background: ${e}`))
      : null;
    if (hook) this.hooks.push({ what, hook });
    else log(`per-monitor-wallpaper: ${what}._createBackground not found, its backgrounds stay GNOME's`);
  }

  private trackLockScreen(): void {
    for (const mgr of (Main as Any).screenShield?._dialog?._bgManagers ?? []) this.track(mgr);
  }

  private track(mgr: Any): void {
    if (this.tracked.has(mgr) || !mgr.backgroundActor) return;
    const t: Tracked = { changedId: 0, actor: null, destroyId: 0 };
    t.changedId = mgr.connect('changed', () => {
      this.watchActor(mgr, t);
      this.mirror(mgr);
    });
    this.tracked.set(mgr, t);
    this.watchActor(mgr, t);
    this.mirror(mgr);
  }

  /** Untrack when the manager's current actor is destroyed: the manager or its container is
   *  gone (GNOME's lock screen destroys its container without destroying the managers). */
  private watchActor(mgr: Any, t: Tracked): void {
    if (t.actor) t.actor.disconnect(t.destroyId);
    t.actor = mgr.backgroundActor;
    t.destroyId = t.actor.connect('destroy', () => {
      t.actor = null;
      this.untrack(mgr);
    });
  }

  private untrack(mgr: Any): void {
    const t = this.tracked.get(mgr);
    if (!t) return;
    this.tracked.delete(mgr);
    try {
      mgr.disconnect(t.changedId);
    } catch {
      /* manager already destroyed */
    }
    if (t.actor) t.actor.disconnect(t.destroyId);
  }

  private mirror(mgr: Any): void {
    const desktop = (Main.layoutManager as Any)._bgManagers.find((m: Any) => m._monitorIndex === mgr._monitorIndex);
    const background = desktop?.backgroundActor?.content?.background;
    const content = mgr.backgroundActor?.content;
    if (background && content && content.background !== background) content.background = background;
  }
}
