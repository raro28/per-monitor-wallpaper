/** Undoes a `wrapAfter`. */
export type Restore = () => void;

/**
 * Replace `target[name]` with a wrapper that calls the original, then `after(self, args)`.
 * The original's return value and exceptions pass through unchanged; an exception from
 * `after` goes to `onError`. Returns null (nothing patched) when `target[name]` is not a
 * function.
 *
 * The returned `Restore` puts the original back, as an own or inherited property as it was.
 * When something else replaced the wrapper in the meantime, that replacement is kept and the
 * wrapper (still in its chain) becomes a pass-through; it then removes itself the next time it
 * runs as the top-of-chain method (so a wrapper left on top once the layers above it restore
 * does not linger). While another patch still sits above it, it cannot be removed (its chain
 * holds a reference to it) and stays a harmless pass-through until that patch restores.
 */
export function wrapAfter(
  target: object,
  name: string,
  after: (self: unknown, args: unknown[]) => void,
  onError: (e: unknown) => void,
): Restore | null {
  const rec = target as Record<string, unknown>;
  const original = rec[name];
  if (typeof original !== 'function') return null;
  const own = Object.prototype.hasOwnProperty.call(target, name);
  let active = true;
  const wrapper = function (this: unknown, ...args: unknown[]): unknown {
    const result = original.apply(this, args);
    if (active) {
      try {
        after(this, args);
      } catch (e) {
        onError(e);
      }
    } else if (rec[name] === wrapper) {
      // Restored, but we were buried when Restore ran and are now back on top: eject so we
      // don't linger as a pass-through. (Buried under another patch, rec[name] !== wrapper, so
      // we leave the chain alone — it still references us.)
      if (own) rec[name] = original;
      else delete rec[name];
    }
    return result;
  };
  rec[name] = wrapper;
  return () => {
    active = false;
    if (rec[name] !== wrapper) return;
    if (own) rec[name] = original;
    else delete rec[name];
  };
}

/** A `wrapAfter` that can be put back after something removed its wrapper. */
export interface AfterHook {
  /** Wrap `target[name]` again when it is none of this hook's wrappers. True when it wrapped. */
  ensure(): boolean;
  /** Undo every wrapper, newest first. `ensure()` does nothing afterwards. */
  restore: Restore;
}

/**
 * `wrapAfter(target, name, after, onError)` as an `AfterHook`; null when nothing was patched.
 *
 * `ensure()` covers a patcher that saved `target[name]` before this hook wrapped it and then
 * restores that saved method (e.g. `InjectionManager.restoreMethod`), dropping the wrapper.
 * A later patch over the wrapper also makes `ensure()` wrap again; `after` then runs once per
 * wrapper in the chain.
 */
export function hookAfter(
  target: object,
  name: string,
  after: (self: unknown, args: unknown[]) => void,
  onError: (e: unknown) => void,
): AfterHook | null {
  const rec = target as Record<string, unknown>;
  const wrappers: unknown[] = [];
  const restores: Restore[] = [];
  let restored = false;
  const wrap = (): boolean => {
    const restore = wrapAfter(target, name, after, onError);
    if (!restore) return false;
    wrappers.push(rec[name]);
    restores.push(restore);
    return true;
  };
  if (!wrap()) return null;
  return {
    ensure: () => !restored && !wrappers.includes(rec[name]) && wrap(),
    restore: () => {
      restored = true;
      while (restores.length) restores.pop()!();
      wrappers.length = 0;
    },
  };
}
