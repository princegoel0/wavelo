import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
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
  const unsub = store.subscribe((s) => seen.push(s.status));
  await store.run(async () => 'ok');
  unsub();
  assert.deepEqual(seen, ['idle', 'pending', 'success']);
  store.dispose();

  const ng = createAngularLoadingController();
  const ngStatuses = [];
  const ngSub = ng.subscribe({ next: (s) => ngStatuses.push(s.status) });
  const op = ng.start();
  op.cancel();
  ngSub.unsubscribe();
  ng.destroy();
  assert.deepEqual(ngStatuses, ['idle', 'pending', 'cancelled']);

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

  const reactSource = await readFile(resolve('packages/async/dist/react.js'), 'utf8');
  assert.match(reactSource, /^['"]use client['"]/);
  assert.doesNotMatch(reactSource, /\bexport\s*\*/);
});
