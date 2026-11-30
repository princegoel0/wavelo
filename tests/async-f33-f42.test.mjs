import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import domino from 'domino';
import { createLoadingController } from '../packages/async/dist/index.js';
import { createFakeClock } from '../packages/async/dist/testing.js';
import { applyRtlLayout, createAttentionCoordinator, createPartialReveal } from '../packages/async/dist/innovation-ui.js';
import { createStallMonitor, createTruthfulSmoother, createWorkerProgressBridge } from '../packages/async/dist/innovation-progress.js';
import { createHandoffSnapshot, createSessionRecorder, createTimingCalibrator, replaySession, restoreHandoffSnapshot } from '../packages/async/dist/innovation-session.js';
import { exportStaticStrictCsp } from '../packages/async/dist/export-tool.js';

test('F36: worker rejects messages from a different origin', async () => {
  const source = await readFile(new URL('../examples/react-vite/src/progress.worker.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  });
  const posted = [];
  const scheduled = [];
  let onMessage;
  const self = {
    location: { origin: 'https://wavelo.test' },
    addEventListener(type, listener) {
      assert.equal(type, 'message');
      onMessage = listener;
    },
    postMessage(message) {
      posted.push(message);
    }
  };

  runInNewContext(outputText, {
    exports: {},
    self,
    setTimeout(callback, delay) {
      scheduled.push({ callback, delay });
    }
  });
  onMessage({ origin: 'https://attacker.test', data: { command: 'start', operationId: 1 } });

  assert.deepEqual(posted, []);
  assert.deepEqual(scheduled, []);
});

test('F33: PartialReveal updates keyed regions without remounting siblings', () => {
  const doc = domino.createDocument('<div id="card"><div data-wavelo-region="title">loading</div><input id="stay"><div data-wavelo-region="image">loading</div></div>');
  const card = doc.getElementById('card');
  const input = doc.getElementById('stay');
  const reveal = createPartialReveal(card, [
    { key: 'title', skeletonHtml: '<span>...</span>' },
    { key: 'image', skeletonHtml: '<span>img...</span>' }
  ]);

  reveal.reveal('title', '<h2>Product</h2>');
  assert.equal(reveal.getState('title'), 'ready');
  assert.equal(reveal.getState('image'), 'loading');
  assert.equal(doc.getElementById('stay'), input);

  reveal.fail('image', '<p>Image failed</p>');
  assert.equal(reveal.getState('image'), 'error');
});

test('F33: PartialReveal rejects duplicate and unknown region keys', () => {
  const doc = domino.createDocument('<div id="card"><div data-wavelo-region="title"></div></div>');
  assert.throws(
    () => createPartialReveal(doc.getElementById('card'), [
      { key: 'title', skeletonHtml: '<span>a</span>' },
      { key: 'title', skeletonHtml: '<span>b</span>' }
    ]),
    /Duplicate partial-reveal region: title/
  );

  const reveal = createPartialReveal(doc.getElementById('card'), [{ key: 'title', skeletonHtml: '<span>a</span>' }]);
  assert.throws(() => reveal.reveal('missing', '<b>x</b>'), /Unknown partial-reveal region: missing/);
  assert.throws(() => reveal.fail('missing', '<b>x</b>'), /Unknown partial-reveal region: missing/);
  assert.throws(() => reveal.resetRegion('missing'), /Unknown partial-reveal region: missing/);
  // The rejected calls left the registered region untouched.
  assert.equal(doc.querySelector('[data-wavelo-region="title"]').innerHTML, '');
});

test('F33: PartialReveal matches region keys by attribute equality, not selector interpolation', () => {
  const hostile = 'title"], [data-wavelo-region="image';
  const doc = domino.createDocument(
    '<div id="card"><div data-wavelo-region="title"></div><div data-wavelo-region="image"></div></div>'
  );
  const card = doc.getElementById('card');
  const title = card.querySelector('[data-wavelo-region="title"]');
  const image = card.querySelector('[data-wavelo-region="image"]');
  const reveal = createPartialReveal(card, [
    { key: hostile, skeletonHtml: '<span>hostile</span>' },
    { key: 'image', skeletonHtml: '<span>img</span>' }
  ]);

  // A key built to close the attribute and append a second selector names no region here,
  // so it reaches nothing; interpolated into a selector it would have matched both.
  reveal.reveal(hostile, '<h2>Injected</h2>');
  assert.equal(title.innerHTML, '', 'the hostile key reached the unrelated title region');
  assert.equal(image.innerHTML, '', 'the hostile key reached the image region');

  reveal.reveal('image', '<h2>Real image</h2>');
  assert.match(image.innerHTML, /Real image/);
  assert.equal(title.innerHTML, '');

  // The same key is addressable when an element actually owns it, quotes and bracket included.
  const own = domino.createDocument('<div id="c"><div></div></div>');
  const ownCard = own.getElementById('c');
  const ownRegion = ownCard.querySelector('div');
  ownRegion.setAttribute('data-wavelo-region', hostile);
  const ownReveal = createPartialReveal(ownCard, [{ key: hostile, skeletonHtml: '<span>s</span>' }]);
  ownReveal.reveal(hostile, '<h2>Owned</h2>');
  assert.equal(ownReveal.getState(hostile), 'ready');
  assert.match(ownRegion.innerHTML, /Owned/);
});

test('F34: AttentionCoordinator limits visible spinners without suppressing focus/errors', () => {
  const coord = createAttentionCoordinator({ maxVisible: 2 });
  coord.register({ id: 'bg-1', priority: 'background' });
  coord.register({ id: 'fg-1', priority: 'foreground' });
  coord.register({ id: 'err-1', priority: 'background', hasActionableError: true });
  const snap = coord.register({ id: 'normal-1', priority: 'normal' });

  assert.ok(snap.visibleIds.includes('err-1'));
  assert.ok(snap.visibleIds.includes('fg-1'));
  assert.equal(snap.hiddenCount, 2);
  assert.match(snap.summaryLabel, /2 background/);
});

test('F35 & F36 & F42: StallMonitor, WorkerProgressBridge, and TruthfulSmoother', () => {
  const clock = createFakeClock();
  const ctrl = createLoadingController({ scheduler: clock });
  const stall = createStallMonitor(ctrl, { stallTimeoutMs: 500, scheduler: clock });
  const op = ctrl.start({ value: 10, max: 100 });
  clock.advance(500);
  assert.equal(stall.getSnapshot().stalled, true);
  assert.match(stall.getSnapshot().reason, /Progress updates not received/);
  stall.setReason('Waiting for permission');
  assert.equal(stall.getSnapshot().reason, 'Waiting for permission');
  op.setProgress(25, 100);
  assert.equal(stall.getSnapshot().stalled, false);
  stall.dispose();

  const listeners = new Set();
  const fakePort = {
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn)
  };
  // The bridge now binds the application's in-flight operation instead of
  // starting (and thereby superseding) one of its own.
  const bridge = createWorkerProgressBridge(fakePort, ctrl, { scheduler: clock });
  assert.equal(bridge.operationId, op.id);
  for (const fn of listeners) {
    fn({ data: { v: 1, operationId: bridge.operationId, seq: 1, type: 'progress', value: 40, max: 100 } });
    fn({ data: { v: 1, operationId: bridge.operationId, seq: 1, type: 'progress', value: 99, max: 100 } }); // duplicate seq rejected
    fn({ data: { v: 1, operationId: 9999, seq: 2, type: 'complete' } }); // stale op rejected
  }
  clock.advance(50); // coalescing window
  assert.equal(ctrl.getSnapshot().progress.percent, 40);
  for (const fn of listeners) {
    fn({ data: { v: 1, operationId: bridge.operationId, seq: 3, type: 'complete' } });
  }
  assert.equal(ctrl.getSnapshot().status, 'success');
  assert.equal(bridge.operationId, null);
  bridge.dispose();
  assert.equal(listeners.size, 0, 'dispose removes the port listener');
  assert.equal(ctrl.getSnapshot().disposed, false, 'dispose never disposes the application controller');
  ctrl.dispose();

  const smoother = createTruthfulSmoother({ stepFactor: 0.5 });
  assert.equal(smoother.push(60), 60);
  const mid = smoother.push(80);
  assert.ok(mid > 60 && mid <= 80);
  assert.equal(smoother.push(30), 30); // snaps immediately on lower authoritative value
});

test('F35: stall monitor arms for an operation that is already pending at construction', () => {
  const clock = createFakeClock();
  const ctrl = createLoadingController({ scheduler: clock });
  const op = ctrl.start({ value: 10, max: 100 });
  clock.advance(200); // operation frozen before the monitor exists

  const stall = createStallMonitor(ctrl, { stallTimeoutMs: 500, scheduler: clock });
  assert.equal(stall.getSnapshot().stalled, false);
  clock.advance(500);
  assert.equal(stall.getSnapshot().stalled, true, 'construction starts the observation window');
  assert.match(stall.getSnapshot().reason, /Progress updates not received/);

  // Progress updates reset the window.
  op.setProgress(30, 100);
  assert.equal(stall.getSnapshot().stalled, false);
  clock.advance(500);
  assert.equal(stall.getSnapshot().stalled, true);

  // Completion clears state and leaves no timer behind.
  op.succeed();
  assert.equal(stall.getSnapshot().stalled, false);
  assert.equal(stall.getSnapshot().reason, undefined);
  clock.assertClean();

  // Cancellation of a fresh operation clears too.
  const second = ctrl.start();
  clock.advance(500);
  assert.equal(stall.getSnapshot().stalled, true);
  second.cancel();
  assert.equal(stall.getSnapshot().stalled, false);
  clock.assertClean();

  // Dispose detaches the subscription and the timer.
  const third = ctrl.start();
  stall.dispose();
  clock.assertClean();
  clock.advance(5000);
  assert.equal(stall.getSnapshot().stalled, false, 'disposed monitor stops observing');
  third.succeed();
  ctrl.dispose();

  // An idle controller at construction must not arm spuriously.
  const idleCtrl = createLoadingController({ scheduler: clock });
  const idleStall = createStallMonitor(idleCtrl, { stallTimeoutMs: 500, scheduler: clock });
  clock.advance(1000);
  assert.equal(idleStall.getSnapshot().stalled, false);
  idleCtrl.dispose();
  idleStall.dispose();
  clock.assertClean();
});

test('F36: worker bridge never hijacks an application-owned operation', () => {
  const clock = createFakeClock();
  const listeners = new Set();
  const fakePort = {
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn)
  };
  const dispatch = (data) => {
    for (const fn of [...listeners]) fn({ data });
  };

  const ctrl = createLoadingController({ scheduler: clock });
  const appOp = ctrl.start({ value: 5, max: 100 });

  // Construction with an in-flight unrelated operation: it must survive intact.
  const bridge = createWorkerProgressBridge(fakePort, ctrl, { scheduler: clock });
  assert.equal(bridge.operationId, appOp.id);
  assert.equal(appOp.isCurrent(), true);
  assert.equal(appOp.signal.aborted, false);
  assert.equal(ctrl.getSnapshot().status, 'pending');
  assert.equal(ctrl.getSnapshot().operationId, appOp.id);

  // A second bridge also attaches without superseding anything.
  const bridge2 = createWorkerProgressBridge(fakePort, ctrl, { scheduler: clock });
  assert.equal(bridge2.operationId, appOp.id);
  assert.equal(appOp.isCurrent(), true);
  bridge2.dispose();

  // Supersession by the application: the bridge keeps its (now stale) binding and
  // drops matching work until explicitly re-attached; it never auto-steals.
  const later = ctrl.start({ max: 100 });
  assert.equal(bridge.operationId, appOp.id, 'stale binding persists until attach()');
  dispatch({ v: 1, operationId: appOp.id, seq: 1, type: 'progress', value: 80, max: 100 });
  clock.advance(100);
  assert.equal(ctrl.getSnapshot().progress.value, undefined, 'stale-operation progress not applied');

  assert.equal(bridge.attach(), later.id, 'attach() rebinds to the controller current operation');
  dispatch({ v: 1, operationId: later.id, seq: 1, type: 'progress', value: 25, max: 100 });
  clock.advance(100);
  assert.equal(ctrl.getSnapshot().progress.value, 25);

  bridge.dispose();
  ctrl.dispose();
});

test('F36: unattached bridge starts nothing and rejects messages until attach', () => {
  const clock = createFakeClock();
  const listeners = new Set();
  const fakePort = {
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn)
  };
  const dispatch = (data) => {
    for (const fn of [...listeners]) fn({ data });
  };

  const ctrl = createLoadingController({ scheduler: clock });
  const bridge = createWorkerProgressBridge(fakePort, ctrl, { scheduler: clock });
  assert.equal(bridge.operationId, null);
  assert.equal(ctrl.getSnapshot().status, 'idle', 'construction does not start an operation');

  dispatch({ v: 1, operationId: 1, seq: 1, type: 'progress', value: 50, max: 100 });
  assert.equal(ctrl.getSnapshot().status, 'idle');

  const op = ctrl.start({ max: 100 });
  assert.equal(bridge.attach(), op.id, 'attach() binds the controller current operation');
  dispatch({ v: 1, operationId: op.id, seq: 1, type: 'progress', value: 30, max: 100 });
  clock.advance(50);
  assert.equal(ctrl.getSnapshot().progress.percent, 30);

  // Malformed envelopes are rejected without consuming sequence numbers.
  dispatch(null);
  dispatch('progress');
  dispatch({ v: 2, operationId: op.id, seq: 2, type: 'progress', value: 60, max: 100 });
  dispatch({ v: 1, operationId: op.id, seq: 2, type: 'unknown-kind' });
  clock.advance(50);
  assert.equal(ctrl.getSnapshot().progress.percent, 30, 'malformed messages apply nothing');

  // Sequence 2 is still unspent: the unrecognized type above did not burn the slot.
  dispatch({ v: 1, operationId: op.id, seq: 2, type: 'progress', value: 55, max: 100 });
  clock.advance(50);
  assert.equal(ctrl.getSnapshot().progress.percent, 55, 'an unrecognized type leaves its sequence usable');

  dispatch({ v: 1, operationId: op.id, seq: 3, type: 'error' });
  assert.equal(ctrl.getSnapshot().status, 'error');
  assert.equal(ctrl.getSnapshot().operationId, op.id);
  bridge.dispose();
  ctrl.dispose();
});

test('F36: bridge coalesces progress bursts to a bounded application rate', () => {
  const clock = createFakeClock();
  const listeners = new Set();
  const fakePort = {
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn)
  };
  const dispatch = (data) => {
    for (const fn of [...listeners]) fn({ data });
  };

  const ctrl = createLoadingController({ scheduler: clock });
  const op = ctrl.start({ max: 1000 });
  let emissions = 0;
  const unsub = ctrl.subscribe(() => emissions++);
  const before = emissions;

  const bridge = createWorkerProgressBridge(fakePort, ctrl, { scheduler: clock, coalesceMs: 100 });
  for (let seq = 1; seq <= 20; seq++) {
    dispatch({ v: 1, operationId: op.id, seq, type: 'progress', value: seq * 10, max: 1000 });
  }
  assert.equal(emissions - before, 0, 'bursts are buffered inside the coalescing window');
  clock.advance(100);
  assert.equal(emissions - before, 1, 'only the latest value of the window is applied');
  assert.equal(ctrl.getSnapshot().progress.value, 200);
  clock.assertClean();

  // Terminal messages flush the buffered value before settling.
  dispatch({ v: 1, operationId: op.id, seq: 21, type: 'progress', value: 640, max: 1000 });
  dispatch({ v: 1, operationId: op.id, seq: 22, type: 'complete' });
  assert.equal(ctrl.getSnapshot().progress.value, 640);
  assert.equal(ctrl.getSnapshot().status, 'success');
  assert.equal(bridge.operationId, null);
  clock.assertClean();

  unsub();
  ctrl.dispose();
});

test('F36: transport cancellation is a request until acknowledged', () => {
  const clock = createFakeClock();
  const listeners = new Set();
  const fakePort = {
    addEventListener: (_t, fn) => listeners.add(fn),
    removeEventListener: (_t, fn) => listeners.delete(fn)
  };
  const dispatch = (data) => {
    for (const fn of [...listeners]) fn({ data });
  };

  const ctrl = createLoadingController({ scheduler: clock });
  const op = ctrl.start({ max: 100 });
  const optionRequests = [];
  const eventRequests = [];
  const bridge = createWorkerProgressBridge(fakePort, ctrl, {
    scheduler: clock,
    onCancelRequest: (req) => optionRequests.push(req)
  });
  const off = bridge.onCancelRequest((req) => eventRequests.push(req));

  bridge.requestCancel();
  assert.equal(bridge.cancelRequested, true);
  assert.deepEqual(optionRequests, [{ operationId: op.id }]);
  assert.deepEqual(eventRequests, [{ operationId: op.id }]);
  assert.equal(ctrl.getSnapshot().status, 'pending', 'requesting does not pretend the worker acknowledged');
  assert.equal(op.isCurrent(), true);

  // Unacknowledged cancellation leaves progress flow intact.
  dispatch({ v: 1, operationId: op.id, seq: 1, type: 'progress', value: 70, max: 100 });
  clock.advance(50);
  assert.equal(ctrl.getSnapshot().progress.percent, 70);
  assert.equal(bridge.cancelRequested, true);

  // The worker's cancel envelope is the acknowledgement: settle as cancelled.
  dispatch({ v: 1, operationId: op.id, seq: 2, type: 'cancel' });
  assert.equal(ctrl.getSnapshot().status, 'cancelled');
  assert.equal(bridge.cancelRequested, false);
  assert.equal(bridge.operationId, null);

  off();
  bridge.dispose();
  ctrl.dispose();
});

test('F37 & F38 & F39: Handoff snapshots, session record/replay, and timing calibrator', () => {
  let t = 1000;
  const raw = createHandoffSnapshot({ jobRef: 'job-42', stageId: 'index', percent: 55, userScope: 'u1', ttlMs: 5000, now: () => t });
  assert.equal(restoreHandoffSnapshot(raw, { userScope: 'u1', now: () => 2000 })?.state, 'reconnecting');
  assert.equal(restoreHandoffSnapshot(raw, { userScope: 'u2', now: () => 2000 }), null);
  assert.equal(restoreHandoffSnapshot(raw, { userScope: 'u1', now: () => 7000 }), null);

  const clock = createFakeClock();
  const ctrl = createLoadingController({ scheduler: clock });
  const rec = createSessionRecorder(ctrl, { now: () => clock.now() });
  const op = ctrl.start();
  clock.advance(50);
  op.setProgress(50, 100);
  clock.advance(50);
  op.succeed();
  const trace = rec.stop();
  ctrl.dispose();

  const replayClock = createFakeClock();
  const replayed = replaySession(trace, replayClock);
  assert.equal(replayed.at(-1), 'success');

  const cal = createTimingCalibrator({ minSamples: 3 });
  cal.record('search', 100, 'success');
  cal.record('search', 200, 'cancelled'); // excluded
  assert.equal(cal.recommend('search'), null);
  cal.record('search', 300, 'success');
  cal.record('search', 600, 'success');
  const recCfg = cal.recommend('search');
  assert.equal(recCfg.sampleCount, 3);
  assert.ok(recCfg.suggestedSlowThresholdMs >= 500);
});

test('F40 & F41: RTL layout isolation and strict-CSP static export', () => {
  const doc = domino.createDocument('<div id="rtl"></div>');
  const el = doc.getElementById('rtl');
  applyRtlLayout(el, { dir: 'rtl', progressMirrored: true, captionText: 'جاري التحميل 50%' });
  assert.equal(el.getAttribute('dir'), 'rtl');
  assert.equal(el.getAttribute('data-wavelo-progress-dir'), 'rtl');
  assert.equal(el.querySelector('bdi').textContent, 'جاري التحميل 50%');

  const csp = exportStaticStrictCsp([
    { className: 'btn-spin', type: 'ring', size: '16px', color: '#fff' }
  ]);
  assert.match(csp.css, /\.btn-spin\{--wavelo-size:16px;--wavelo-color:#fff\}/);
  assert.equal(csp.diagnostics.length, 0);
  assert.equal(csp.classCount, 1, 'classCount counts the rules actually emitted');

  // Rejected values produce a diagnostic and no rule, so classCount never overstates
  // what a style-src-attr 'none' page has to carry.
  const rejected = exportStaticStrictCsp([
    { className: 'btn-spin', type: 'ring', size: '16px; color: red' },
    { className: 'has space', type: 'ring', color: '#fff' },
    { className: 'ok', type: 'ring' }
  ]);
  assert.equal(rejected.classCount, 0);
  assert.equal(rejected.diagnostics.length, 2);
});
