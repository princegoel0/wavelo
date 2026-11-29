import assert from 'node:assert/strict';
import test from 'node:test';
import domino from 'domino';
import {
  createAnnouncementPolicy,
  createLoadingController,
  createTaskGroup
} from '../packages/async/dist/index.js';
import {
  bindBusyRegion,
  createLoaderHandle,
  mountStatusRegion
} from '../packages/async/dist/dom.js';
import { createLoadingStore } from '../packages/async/dist/svelte.js';
import { createAngularLoadingController } from '../packages/async/dist/angular.js';
import { useLoadingController as useVueLoadingController } from '../packages/async/dist/vue.js';
import { bindControllerToElement } from '../packages/async/dist/web-components.js';

function createFakeScheduler() {
  let nowMs = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { fn, at: nowMs + ms });
      return id;
    },
    clearTimeout(id) {
      timers.delete(id);
    },
    now: () => nowMs,
    advance(ms) {
      const target = nowMs + ms;
      while (true) {
        let earliestId = null;
        let earliestAt = Infinity;
        for (const [id, entry] of timers.entries()) {
          if (entry.at <= target && entry.at < earliestAt) {
            earliestAt = entry.at;
            earliestId = id;
          }
        }
        if (earliestId === null) break;
        const entry = timers.get(earliestId);
        timers.delete(earliestId);
        nowMs = entry.at;
        entry.fn();
      }
      nowMs = target;
    },
    pendingTimers: () => timers.size
  };
}

test('F01: latest-operation ownership prevents stale requests from overwriting newer state', async () => {
  const controller = createLoadingController();
  const op1 = controller.start();
  const op2 = controller.start();

  assert.equal(op1.isCurrent(), false);
  assert.equal(op1.signal.aborted, true);
  assert.equal(op2.isCurrent(), true);

  // Stale op1 settles after op2 started — must be ignored
  op1.succeed('stale');
  op1.fail(new Error('stale error'));
  assert.equal(controller.getSnapshot().status, 'pending');
  assert.equal(controller.getSnapshot().data, undefined);

  op2.succeed('fresh');
  assert.equal(controller.getSnapshot().status, 'success');
  assert.equal(controller.getSnapshot().data, 'fresh');
  controller.dispose();
});

test('F01: AbortSignal cancellation is distinct from error and dispose stops emissions', async () => {
  const controller = createLoadingController();
  const events = [];
  controller.subscribe((s) => events.push(s.status));

  const ac = new AbortController();
  const pending = controller.run(async ({ signal }) => {
    await new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    });
  }, { signal: ac.signal });

  ac.abort();
  await pending;
  assert.equal(controller.getSnapshot().status, 'cancelled');
  assert.equal(controller.getSnapshot().error, undefined);

  controller.dispose();
  const countBefore = events.length;
  controller.start();
  assert.equal(events.length, countBefore);
  assert.equal(controller.getSnapshot().disposed, true);
});

test('F02: anti-flicker showDelay, minVisible, and slowThreshold work deterministically', () => {
  const scheduler = createFakeScheduler();
  const controller = createLoadingController({
    showDelay: 120,
    minVisible: 400,
    slowThreshold: 1000,
    scheduler
  });

  // Fast work finishes before showDelay -> never flashes visible
  const fast = controller.start();
  assert.equal(controller.getSnapshot().pending, true);
  assert.equal(controller.getSnapshot().visible, false);
  scheduler.advance(80);
  fast.succeed('fast-ok');
  assert.equal(controller.getSnapshot().status, 'success');
  assert.equal(controller.getSnapshot().visible, false);
  assert.equal(scheduler.pendingTimers(), 0);

  // Slower work crosses showDelay, settles early -> pending=false immediately, visible holds until minVisible
  const slow = controller.start();
  scheduler.advance(120);
  assert.equal(controller.getSnapshot().visible, true);
  scheduler.advance(100); // elapsed since visible = 100ms (< 400ms minVisible)
  slow.succeed('slow-ok');
  assert.equal(controller.getSnapshot().pending, false);
  assert.equal(controller.getSnapshot().status, 'success');
  assert.equal(controller.getSnapshot().visible, true);

  scheduler.advance(299);
  assert.equal(controller.getSnapshot().visible, true);
  scheduler.advance(1);
  assert.equal(controller.getSnapshot().visible, false);

  // Slow threshold triggers isSlow
  const verySlow = controller.start();
  scheduler.advance(1000);
  assert.equal(controller.getSnapshot().isSlow, true);
  verySlow.cancel();
  assert.equal(controller.getSnapshot().isSlow, false);
  controller.dispose();
});

test('F03: task groups aggregate weighted progress and keep unknown totals indeterminate', () => {
  const group = createTaskGroup();
  group.start('upload', { weight: 3, total: 100 });
  group.start('process', { weight: 1, total: 100 });

  group.update('upload', 50);
  // (3 * 0.5 + 1 * 0) / 4 = 37.5 -> 38%
  assert.equal(group.getSnapshot().busy, true);
  assert.equal(group.getSnapshot().indeterminate, false);
  assert.equal(group.getSnapshot().percent, 38);

  group.complete('upload');
  group.complete('upload'); // duplicate settlement is harmless
  assert.equal(group.getSnapshot().completedCount, 1);
  assert.equal(group.getSnapshot().percent, 75);

  // Adding a task with unknown total switches overall progress to indeterminate while keeping partialPercent
  group.start('index');
  assert.equal(group.getSnapshot().indeterminate, true);
  assert.equal(group.getSnapshot().percent, undefined);
  assert.equal(group.getSnapshot().partialPercent, 75);

  group.complete('process');
  group.complete('index');
  assert.equal(group.getSnapshot().busy, false);
  group.dispose();
});

test('F04 & F05 & F06: updatable DOM handle preserves node identity, busy-region reference-counts, and status region announces once', () => {
  const doc = domino.createDocument('<div id="host"></div><section id="region" aria-busy="false"></section><div id="live"></div>');
  const host = doc.getElementById('host');
  const region = doc.getElementById('region');
  const live = doc.getElementById('live');

  // F04: in-place patching preserves DOM node identity
  const handle = createLoaderHandle(host, { type: 'progress-bar', value: 20, max: 100, label: 'Uploading' });
  const initialNode = handle.getElement();
  assert.ok(initialNode);
  handle.update({ type: 'progress-bar', value: 65, max: 100, label: 'Uploading', valueText: '65% done' });
  assert.equal(handle.getElement(), initialNode);
  assert.equal(initialNode.getAttribute('aria-valuenow'), '65');
  assert.equal(initialNode.getAttribute('data-wavelo-value-text'), '65% done');
  handle.destroy();
  handle.destroy(); // idempotent
  assert.equal(host.children.length, 0);

  // F05: nested busy-region ownership restores previous attribute on final release
  const busy = bindBusyRegion(region);
  const rel1 = busy.acquire();
  const rel2 = busy.acquire();
  assert.equal(region.getAttribute('aria-busy'), 'true');
  rel1();
  assert.equal(region.getAttribute('aria-busy'), 'true');
  rel2();
  assert.equal(region.getAttribute('aria-busy'), 'false');

  // F06: restrained announcement policy + live status region
  let clock = 0;
  const controller = createLoadingController();
  const statusRegion = mountStatusRegion(live, { milestones: [50, 100], throttleMs: 500, now: () => clock });
  const unbind = statusRegion.bindController(controller);

  const op = controller.start();
  assert.equal(live.querySelector('[role="status"]').textContent, 'Loading');
  clock += 600;
  op.setProgress(55, 100);
  assert.equal(live.querySelector('[role="status"]').textContent, '55%');
  op.succeed();
  assert.equal(live.querySelector('[role="status"]').textContent, 'Completed');

  const policy = createAnnouncementPolicy({ milestones: [50, 100], throttleMs: 0 });
  const snap = controller.getSnapshot();
  assert.equal(policy.evaluate(snap)?.kind, 'success');
  assert.equal(policy.evaluate(snap), null); // terminal message once per operation

  unbind();
  statusRegion.destroy();
  controller.dispose();
});

test('F07: Svelte, Angular, Vue, React, and Web Components bindings work cleanly', async () => {
  const store = createLoadingStore();
  const seen = [];
  let invalidated = 0;
  // The Svelte store contract: the subscriber is called synchronously with the value and
  // an invalidate callback, and each change has to invalidate exactly once.
  const unsub = store.subscribe((s, invalidate) => {
    seen.push(s.status);
    invalidate?.();
  });
  const storeUnsub2 = store.subscribe(() => { invalidated++; });
  await store.run(async () => 'ok');
  unsub();
  storeUnsub2();
  assert.deepEqual(seen, ['idle', 'pending', 'success']);
  assert.equal(invalidated, 3, 'every emission invalidates the second subscriber once');
  assert.equal(typeof store.getCurrentOperation, 'function', 'the store exposes the in-flight operation');
  assert.equal(store.getCurrentOperation(), null);
  const storeOp = store.start();
  assert.equal(store.getCurrentOperation(), storeOp);
  storeOp.cancel();
  store.dispose();

  const ng = createAngularLoadingController();
  const ngStatuses = [];
  const ngSub = ng.subscribe({ next: (s) => ngStatuses.push(s.status) });
  const op = ng.start();
  assert.equal(ng.getCurrentOperation(), op, 'the Angular wrapper exposes the in-flight operation');
  op.cancel();
  ngSub.unsubscribe();
  ng.destroy();
  assert.deepEqual(ngStatuses, ['idle', 'pending', 'cancelled']);
  assert.equal(ng.getCurrentOperation(), null);

  const vueCtrl = useVueLoadingController();
  assert.equal(vueCtrl.snapshot.value.status, 'idle');
  vueCtrl.dispose();

  const doc = domino.createDocument('<wavelo-loader></wavelo-loader>');
  const el = doc.querySelector('wavelo-loader');
  const ctrl = createLoadingController();
  const unbindEl = bindControllerToElement(ctrl, el);
  const elOp = ctrl.start({ value: 40, max: 100 });
  assert.equal(el.getAttribute('loading'), 'true');
  assert.equal(el.getAttribute('data-wavelo-state'), 'loading');
  assert.equal(el.getAttribute('value'), '40');
  elOp.succeed();
  assert.equal(el.getAttribute('data-wavelo-state'), 'success');
  unbindEl();
  ctrl.dispose();

  // React runtime behavior (including StrictMode remount survival and cleanup
  // disposal) is exercised with real React + real Chromium in
  // tests/browser-react.test.mjs rather than through source-string assertions.
});

test('F01: getCurrentOperation exposes the in-flight context without superseding it', () => {
  const controller = createLoadingController();
  assert.equal(controller.getCurrentOperation(), null);

  const op = controller.start({ value: 10, max: 100 });
  assert.equal(controller.getCurrentOperation(), op);
  assert.equal(op.isCurrent(), true);
  assert.equal(op.signal.aborted, false);

  const next = controller.start();
  assert.equal(controller.getCurrentOperation(), next);
  assert.equal(op.signal.aborted, true);

  next.succeed('done');
  assert.equal(controller.getCurrentOperation(), null);

  const pending = controller.start();
  controller.reset();
  assert.equal(controller.getCurrentOperation(), null);
  assert.equal(pending.signal.aborted, true);

  controller.dispose();
  assert.equal(controller.getCurrentOperation(), null);
});

test('F02: visual timing state is isolated per operation (no inherited minVisible window)', () => {
  const scheduler = createFakeScheduler();
  const controller = createLoadingController({
    showDelay: 100,
    minVisible: 400,
    scheduler
  });

  // Operation 1 becomes visible at t=100 and settles at t=300 with a hide
  // scheduled for t=500 (200ms of its minVisible window already consumed).
  const op1 = controller.start();
  scheduler.advance(100);
  assert.equal(controller.getSnapshot().visible, true);
  scheduler.advance(200);
  op1.succeed('one');
  assert.equal(controller.getSnapshot().visible, true);

  // Operation 2 starts at t=300 while the UI is still visible. Its minVisible
  // window must be measured from its own start, not from operation 1's.
  const op2 = controller.start();
  assert.equal(controller.getSnapshot().visible, true);
  scheduler.advance(50);
  op2.succeed('two');

  // 50ms into operation 2's own window: 350ms remain (would already be expired
  // under the prior operation's timeline at t=500).
  scheduler.advance(200); // t=550
  assert.equal(controller.getSnapshot().visible, true);
  scheduler.advance(150); // t=700
  assert.equal(controller.getSnapshot().visible, false);
  assert.equal(scheduler.pendingTimers(), 0);
  controller.dispose();
});

test('F02: isSlow derives from the current operation timeline after supersession', () => {
  const scheduler = createFakeScheduler();
  const controller = createLoadingController({ slowThreshold: 300, scheduler });

  const op1 = controller.start();
  scheduler.advance(300);
  assert.equal(controller.getSnapshot().isSlow, true);

  // Superseding operation must not inherit the slow flag nor a partially
  // elapsed slow window from the operation it replaced.
  const op2 = controller.start();
  assert.equal(op1.isCurrent(), false);
  assert.equal(controller.getSnapshot().isSlow, false);
  scheduler.advance(299);
  assert.equal(controller.getSnapshot().isSlow, false);
  scheduler.advance(1);
  assert.equal(controller.getSnapshot().isSlow, true);

  op2.cancel();
  assert.equal(controller.getSnapshot().isSlow, false);
  assert.equal(scheduler.pendingTimers(), 0);
  controller.dispose();
});

test('F03: task group failures record bounded, sanitized error summaries', () => {
  const group = createTaskGroup();
  assert.deepEqual(group.getSnapshot().errors, []);

  group.start('upload');
  group.start('index');

  const rawError = new Error('disk quota exceeded');
  rawError.body = 'x'.repeat(4096);
  group.fail('upload', rawError);

  let snap = group.getSnapshot();
  assert.equal(snap.failedCount, 1);
  assert.deepEqual(snap.errors, [
    { id: 'upload', name: 'Error', message: 'disk quota exceeded' }
  ]);
  // Only bounded primitives are retained; the raw error object (and any
  // attached payload) never reaches the snapshot.
  assert.deepEqual(Object.keys(snap.errors[0]).sort(), ['id', 'message', 'name']);

  // String failures and missing arguments still produce usable summaries.
  group.fail('index', 'network offline');
  snap = group.getSnapshot();
  assert.deepEqual(snap.errors.map((e) => e.message), ['disk quota exceeded', 'network offline']);

  group.fail('index');
  assert.equal(group.getSnapshot().errors.find((e) => e.id === 'index').message, 'Task failed');

  // Re-failing replaces the summary without double-counting.
  group.fail('index', new TypeError('bad response'));
  snap = group.getSnapshot();
  assert.equal(snap.failedCount, 2);
  assert.equal(snap.errors.find((e) => e.id === 'index').name, 'TypeError');

  // Oversized messages are clipped, not retained verbatim.
  group.fail('index', { name: 'RemoteError', message: 'y'.repeat(1000) });
  assert.equal(group.getSnapshot().errors.find((e) => e.id === 'index').message.length, 280);

  // Settling otherwise, removing, and resetting drop the summaries.
  group.start('index'); // restart clears the failure
  assert.equal(group.getSnapshot().failedCount, 1);
  group.remove('upload');
  assert.deepEqual(group.getSnapshot().errors, []);

  group.start('other');
  group.fail('other', 'nope');
  group.reset();
  assert.deepEqual(group.getSnapshot().errors, []);
  group.dispose();
  assert.deepEqual(group.getSnapshot().errors, []);
});

test('F01: disposing notifies a subscriber that is still attached', () => {
  const controller = createLoadingController({ showDelay: 0 });
  const op = controller.start();
  const seen = [];
  controller.subscribe((snap) => seen.push({ status: snap.status, visible: snap.visible, pending: snap.pending, disposed: snap.disposed }));

  controller.dispose();

  // A spinner the application is still rendering has to be told it ended, or the
  // component holds a visible loader and the DOM behind it forever.
  assert.deepEqual(seen, [{ status: 'pending', visible: false, pending: false, disposed: true }]);
  assert.equal(controller.getSnapshot().disposed, true, 'getSnapshot is disposed synchronously');
  assert.equal(controller.getSnapshot().visible, false);

  // Nothing further arrives: the terminal notification is the last one.
  const count = seen.length;
  controller.start();
  assert.equal(seen.length, count);
  assert.equal(op.isCurrent(), false);
});

test('F01: a listener that starts, resets or disposes during the start notification wins', () => {
  const scheduler = createFakeScheduler();

  const resetFrom = (listener) => {
    const controller = createLoadingController({ showDelay: 500, slowThreshold: 900, scheduler });
    const unsub = controller.subscribe(listener(controller));
    const op = controller.start();
    return { controller, op, unsub, pendingTimers: scheduler.pendingTimers() };
  };

  {
    const { controller, op, unsub } = resetFrom((c) => (snap) => {
      if (snap.status === 'pending') c.reset();
    });
    assert.equal(controller.getSnapshot().status, 'idle', 'a reset inside the start notification is not resurrected');
    assert.equal(controller.getSnapshot().pending, false);
    assert.equal(controller.getCurrentOperation(), null);
    op.succeed('late'); // the abandoned operation cannot bring the presentation back
    assert.equal(controller.getSnapshot().status, 'idle');
    assert.equal(controller.getSnapshot().data, undefined);
    assert.equal(scheduler.pendingTimers(), 0, 'no showDelay or slowThreshold timer survives');
    unsub();
  }

  {
    const disposed = [];
    const controller = createLoadingController({ showDelay: 500, scheduler });
    const unsub = controller.subscribe((snap) => {
      disposed.push(snap.disposed);
      if (snap.status === 'pending') controller.dispose();
    });
    controller.start();
    assert.equal(controller.getSnapshot().disposed, true, 'a dispose inside the start notification is final');
    assert.equal(scheduler.pendingTimers(), 0, 'the show timer for the abandoned operation was cleared');
    assert.deepEqual(disposed, [false, true]);
    unsub();
  }
});

test('F03: a listener that registers during an emit reads the fresh snapshot', () => {
  const group = createTaskGroup();
  const seen = [];
  const unsub = group.subscribe((snap) => {
    // getSnapshot during the notification must agree with the snapshot just handed over.
    seen.push([snap.totalCount, group.getSnapshot().totalCount]);
    if (snap.totalCount === 1) group.register('second');
  });
  group.register('first');
  unsub();
  assert.deepEqual(seen, [[1, 1], [2, 2]]);

  // Disposal is visible to getSnapshot before the listener sees anything, and the
  // listener set is empty afterwards.
  let notified = 0;
  group.subscribe(() => { notified++; });
  group.dispose();
  assert.equal(group.getSnapshot().disposed, true, 'getSnapshot reflects disposal synchronously');
  assert.equal(notified, 1, 'the terminal notification reaches a subscriber attached before dispose');
  group.register('third');
  assert.equal(group.getSnapshot().totalCount, 0, 'a disposed group stays empty');
});

test('F03: maxRetainedFailures bounds how many summaries a group keeps', () => {
  const group = createTaskGroup({ maxRetainedFailures: 2 });
  for (const id of ['a', 'b', 'c', 'd']) {
    group.start(id);
    group.fail(id, `failure ${id}`);
  }

  const snap = group.getSnapshot();
  assert.equal(snap.failedCount, 4, 'the cap limits retention, not what failed');
  assert.deepEqual(snap.errors.map((e) => e.id), ['c', 'd'], 'the newest failures are the ones kept');

  // A dropped summary releases its strings; the task stays failed, and failing it again
  // makes it the newest one so it is retained (reported in registration order).
  group.fail('a', 'again');
  assert.deepEqual(group.getSnapshot().errors.map((e) => e.id), ['a', 'd']);

  // The floor is one, so an option of 0 cannot make the report unusable.
  const single = createTaskGroup({ maxRetainedFailures: 0 });
  single.start('x');
  single.fail('x', 'one');
  single.start('y');
  single.fail('y', 'two');
  assert.deepEqual(single.getSnapshot().errors.map((e) => e.id), ['y']);
  group.dispose();
  single.dispose();
});
