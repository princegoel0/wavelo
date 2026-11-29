import assert from 'node:assert/strict';
import test from 'node:test';
import domino from 'domino';
import { createLoadingController } from '../packages/async/dist/index.js';
import { createFakeClock } from '../packages/async/dist/testing.js';
import { applyRtlLayout, createAttentionCoordinator, createPartialReveal } from '../packages/async/dist/innovation-ui.js';
import { createStallMonitor, createTruthfulSmoother, createWorkerProgressBridge } from '../packages/async/dist/innovation-progress.js';
import { createHandoffSnapshot, createSessionRecorder, createTimingCalibrator, replaySession, restoreHandoffSnapshot } from '../packages/async/dist/innovation-session.js';
import { exportStaticStrictCsp } from '../packages/async/dist/export-tool.js';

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
  const bridge = createWorkerProgressBridge(fakePort, ctrl);
  for (const fn of listeners) {
    fn({ data: { v: 1, operationId: bridge.operationId, seq: 1, type: 'progress', value: 40, max: 100 } });
    fn({ data: { v: 1, operationId: bridge.operationId, seq: 1, type: 'progress', value: 99, max: 100 } }); // duplicate seq rejected
    fn({ data: { v: 1, operationId: 9999, seq: 2, type: 'complete' } }); // stale op rejected
  }
  assert.equal(ctrl.getSnapshot().progress.percent, 40);
  bridge.dispose();
  ctrl.dispose();

  const smoother = createTruthfulSmoother({ stepFactor: 0.5 });
  assert.equal(smoother.push(60), 60);
  const mid = smoother.push(80);
  assert.ok(mid > 60 && mid <= 80);
  assert.equal(smoother.push(30), 30); // snaps immediately on lower authoritative value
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
});
