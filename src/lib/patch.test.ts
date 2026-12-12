import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hookAfter, wrapAfter } from './patch.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

class Base {
  calls: string[] = [];
  make(x: number): number {
    this.calls.push(`make:${x}`);
    return x * 2;
  }
}

const noError = (e: unknown) => assert.fail(`unexpected onError: ${e}`);

test('wrapAfter: missing or non-function member -> null, target untouched', () => {
  const t: any = { n: 1 };
  assert.equal(wrapAfter(t, 'absent', () => {}, noError), null);
  assert.equal(wrapAfter(t, 'n', () => {}, noError), null);
  assert.deepEqual(Object.keys(t), ['n']);
});

test('wrapAfter: original runs first with args and this; result passes through', () => {
  const seen: Array<[unknown, unknown[]]> = [];
  const restore = wrapAfter(Base.prototype, 'make', (self, args) => {
    assert.deepEqual((self as Base).calls, ['make:3']);
    seen.push([self, args]);
  }, noError);
  try {
    const b = new Base();
    assert.equal(b.make(3), 6);
    assert.equal(seen.length, 1);
    assert.equal(seen[0][0], b);
    assert.deepEqual(seen[0][1], [3]);
  } finally {
    restore!();
  }
});

test('wrapAfter: throwing hook -> onError, result unchanged', () => {
  const errors: unknown[] = [];
  const restore = wrapAfter(Base.prototype, 'make', () => {
    throw new Error('boom');
  }, (e) => errors.push(e));
  try {
    assert.equal(new Base().make(4), 8);
    assert.equal(errors.length, 1);
    assert.match(String(errors[0]), /boom/);
  } finally {
    restore!();
  }
});

test('wrapAfter: throwing original propagates, hook not run', () => {
  const t: any = { f() { throw new Error('orig'); } };
  let ran = false;
  const restore = wrapAfter(t, 'f', () => { ran = true; }, noError);
  assert.throws(() => t.f(), /orig/);
  assert.equal(ran, false);
  restore!();
});

test('wrapAfter: restore puts the own original back; hook stops', () => {
  const original = Base.prototype.make;
  let n = 0;
  const restore = wrapAfter(Base.prototype, 'make', () => { n++; }, noError);
  assert.notEqual(Base.prototype.make, original);
  restore!();
  assert.equal(Base.prototype.make, original);
  new Base().make(1);
  assert.equal(n, 0);
});

test('wrapAfter: inherited member -> restore deletes the own wrapper', () => {
  class Sub extends Base {}
  const restore = wrapAfter(Sub.prototype, 'make', () => {}, noError);
  assert.ok(Object.prototype.hasOwnProperty.call(Sub.prototype, 'make'));
  restore!();
  assert.ok(!Object.prototype.hasOwnProperty.call(Sub.prototype, 'make'));
  assert.equal(Sub.prototype.make, Base.prototype.make);
});

test('wrapAfter: restore under a later patch keeps it; ours becomes a pass-through', () => {
  const original = Base.prototype.make;
  let ours = 0;
  let theirs = 0;
  const restore = wrapAfter(Base.prototype, 'make', () => { ours++; }, noError);
  const ourWrapper = Base.prototype.make;
  Base.prototype.make = function (this: Base, x: number) {
    theirs++;
    return ourWrapper.call(this, x);
  };
  const theirWrapper = Base.prototype.make;
  restore!();
  assert.equal(Base.prototype.make, theirWrapper);
  assert.equal(new Base().make(5), 10);
  assert.equal(theirs, 1);
  assert.equal(ours, 0);
  Base.prototype.make = original;
});

test('wrapAfter: restore is idempotent', () => {
  const original = Base.prototype.make;
  const restore = wrapAfter(Base.prototype, 'make', () => {}, noError);
  restore!();
  restore!();
  assert.equal(Base.prototype.make, original);
});

/** InjectionManager-style patch: saves the current method, restores it unconditionally. */
function inject(target: any, name: string): () => void {
  const saved = target[name];
  target[name] = function (this: unknown, ...args: unknown[]) {
    return saved.apply(this, args);
  };
  return () => { target[name] = saved; };
}

test('hookAfter: missing member -> null', () => {
  assert.equal(hookAfter({}, 'absent', () => {}, noError), null);
});

test('hookAfter: ensure() is a no-op while the wrapper is the method', () => {
  const original = Base.prototype.make;
  let n = 0;
  const hook = hookAfter(Base.prototype, 'make', () => { n++; }, noError)!;
  const wrapper = Base.prototype.make;
  assert.equal(hook.ensure(), false);
  assert.equal(Base.prototype.make, wrapper);
  new Base().make(1);
  assert.equal(n, 1);
  hook.restore();
  assert.equal(Base.prototype.make, original);
});

test('hookAfter: earlier patcher restores its saved method -> ensure() wraps again', () => {
  const original = Base.prototype.make;
  let n = 0;
  const unpatch = inject(Base.prototype, 'make');
  const hook = hookAfter(Base.prototype, 'make', () => { n++; }, noError)!;
  unpatch();
  assert.equal(Base.prototype.make, original);
  new Base().make(1);
  assert.equal(n, 0);
  assert.equal(hook.ensure(), true);
  assert.equal(new Base().make(2), 4);
  assert.equal(n, 1);
  assert.equal(hook.ensure(), false);
  hook.restore();
  assert.equal(Base.prototype.make, original);
  new Base().make(3);
  assert.equal(n, 1);
});

test('hookAfter: later patcher restores our wrapper -> ensure() keeps it', () => {
  const original = Base.prototype.make;
  let n = 0;
  const hook = hookAfter(Base.prototype, 'make', () => { n++; }, noError)!;
  const wrapper = Base.prototype.make;
  const unpatch = inject(Base.prototype, 'make');
  assert.equal(hook.ensure(), true);
  new Base().make(1);
  assert.equal(n, 2);
  unpatch();
  assert.equal(Base.prototype.make, wrapper);
  assert.equal(hook.ensure(), false);
  new Base().make(1);
  assert.equal(n, 3);
  hook.restore();
  assert.equal(Base.prototype.make, original);
});

test('hookAfter: restore under a later patch keeps it; ensure() after restore does nothing', () => {
  const original = Base.prototype.make;
  let n = 0;
  const hook = hookAfter(Base.prototype, 'make', () => { n++; }, noError)!;
  const unpatch = inject(Base.prototype, 'make');
  const theirs = Base.prototype.make;
  hook.restore();
  assert.equal(Base.prototype.make, theirs);
  assert.equal(hook.ensure(), false);
  assert.equal(Base.prototype.make, theirs);
  new Base().make(1);
  assert.equal(n, 0);
  unpatch();
  Base.prototype.make = original;
});

// Issue #19: a wrapper buried under a foreign patch when Restore ran, then left on top after
// the foreign patch restores, must not linger forever — it self-ejects on its next call.
test('wrapAfter: restored wrapper left on top self-ejects on next call (issue #19)', () => {
  const original = Base.prototype.make;
  let n = 0;
  const restore = wrapAfter(Base.prototype, 'make', () => { n++; }, noError)!;
  const w = Base.prototype.make;                 // our wrapper W
  const unpatch = inject(Base.prototype, 'make'); // foreign patches over W
  restore();                                      // we restore: foreign on top -> W buried, inactive
  assert.notEqual(Base.prototype.make, original);
  unpatch();                                      // foreign restores -> method is W again (inactive, top)
  assert.equal(Base.prototype.make, w);           // W lingers until the next call
  assert.equal(new Base().make(2), 4);            // call it: original runs, W ejects
  assert.equal(Base.prototype.make, original);    // W gone, GNOME original back
  assert.equal(n, 0);                             // the hook never ran while inactive
});

test('wrapAfter: a buried inactive wrapper does not eject while still buried', () => {
  const original = Base.prototype.make;
  const restore = wrapAfter(Base.prototype, 'make', () => {}, noError)!;
  const w = Base.prototype.make;
  const unpatch = inject(Base.prototype, 'make'); // foreign stays on top
  restore();                                      // W buried, inactive
  new Base().make(1);                             // foreign calls through W; W is not top -> stays
  assert.notEqual(Base.prototype.make, w);        // still the foreign patch on top
  unpatch();                                      // now W back on top
  Base.prototype.make = original;                 // cleanup (W would eject on next call)
});

test('wrapAfter: active wrapper on top never ejects (no regression)', () => {
  const original = Base.prototype.make;
  let n = 0;
  const restore = wrapAfter(Base.prototype, 'make', () => { n++; }, noError)!;
  const w = Base.prototype.make;
  new Base().make(1); new Base().make(2);         // active, top: keeps running, stays
  assert.equal(Base.prototype.make, w);
  assert.equal(n, 2);
  restore();
  assert.equal(Base.prototype.make, original);
});
