import assert from 'node:assert/strict';
import test from 'node:test';
import domino from 'domino';
import { createLoadingController } from '../packages/async/dist/index.js';
import { createStageProgress, createWorkflowGraph } from '../packages/async/dist/stages.js';
import { createBatchTransfer, formatTransferRate, observeResponseStream, observeXhrProgress } from '../packages/async/dist/transfer.js';
import { createAiStreamPresenter } from '../packages/async/dist/ai-stream.js';
import { createFakeClock } from '../packages/async/dist/testing.js';
import { renderSkeletonTree, reserveGeometry, skeletonFromSchema } from '../packages/async/dist/skeleton.js';
import { createLoadingBoundary, createMediaReadiness } from '../packages/async/dist/boundary.js';
import { bindLoadingButton } from '../packages/async/dist/action-button.js';
import { createLoadingDiagnostics, createTargetStyleManager, createVisibilityCoordinator } from '../packages/async/dist/runtime.js';
import { createThemePack, getLowMotionPose } from '../packages/async/dist/themes.js';
import { createCustomDesignRegistry } from '../packages/async/dist/registry-ext.js';
import { generateCapabilityManifest, generateConfigSchema } from '../packages/async/dist/schema.js';
import { exportLoaderBundle } from '../packages/async/dist/export-tool.js';
import { bindRouterNavigation, mapQueryState } from '../packages/async/dist/router.js';

test('F09 & F18: LoadingBoundary distinguishes pending vs refresh and retains content', () => {
  const doc = domino.createDocument('<div id="box"><p>Existing content</p></div>');
  const box = doc.getElementById('box');
  const boundary = createLoadingBoundary(box, {
    retainContent: true,
    renderPending: () => '<span>Refreshing...</span>',
    renderError: () => '<span>Failed</span>'
  });

  boundary.setState('refresh');
  assert.equal(box.getAttribute('aria-busy'), 'true');
  assert.match(box.innerHTML, /Existing content/);
  assert.match(box.innerHTML, /Refreshing/);

  boundary.setState('error', { error: new Error('network') });
  assert.equal(box.getAttribute('aria-busy'), null);
  assert.match(box.innerHTML, /Existing content/);
  assert.match(box.innerHTML, /Failed/);

  boundary.setState('content', { html: '<p>Fresh content</p>' });
  assert.equal(box.innerHTML, '<p>Fresh content</p>');
  boundary.destroy();
});

test('F10: bindLoadingButton prevents duplicate submits and manages aria-busy', async () => {
  const doc = domino.createDocument('<button id="save">Save</button>');
  const btn = doc.getElementById('save');
  const ctrl = createLoadingController();
  let calls = 0;
  let resolveAction;

  const unbind = bindLoadingButton(btn, ctrl, () => {
    calls++;
    return new Promise((r) => { resolveAction = r; });
  });

  btn.click();
  btn.click(); // duplicate click ignored while pending
  assert.equal(calls, 1);
  assert.equal(btn.disabled, true);
  assert.equal(btn.getAttribute('aria-busy'), 'true');

  resolveAction('done');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(btn.disabled, false);
  assert.equal(btn.getAttribute('aria-busy'), null);
  unbind();
  ctrl.dispose();
});

test('F11 & F12 & F13 & F28: serializable skeleton tree, geometry reservation, seeded responsiveness, and schema mapping', () => {
  const { tree, diagnostics } = skeletonFromSchema({ kind: 'table', columns: 3, rows: 2 });
  assert.equal(diagnostics.length, 0);
  const ssr = renderSkeletonTree(tree, { seed: 42, label: 'Loading table' });
  const client = renderSkeletonTree(tree, { seed: 42, label: 'Loading table' });
  assert.equal(ssr.html, client.html);
  assert.match(ssr.html, /role="status"/);

  const geo = reserveGeometry({ aspectRatio: '16 / 9', lines: 3, lineHeight: 1.5 });
  assert.equal(geo.aspectRatio, '16 / 9');

  const formDiag = skeletonFromSchema({ kind: 'form', fields: [{ type: 'textarea' }, { type: 'unknown-widget' }] });
  assert.equal(formDiag.diagnostics.length, 1);
});

test('F14 & F25: StageProgressModel and WorkflowGraph reject cycles and compute weighted progress', () => {
  const stages = createStageProgress([
    { id: 'upload', label: 'Uploading', weight: 2, total: 100 },
    { id: 'index', label: 'Indexing', weight: 1, total: 100 }
  ]);
  stages.start('upload');
  stages.update('upload', 50);
  assert.equal(stages.getSnapshot().percent, 33);
  stages.complete('upload');
  stages.skip('index');
  assert.equal(stages.getSnapshot().percent, 100);

  assert.throws(() => createWorkflowGraph([
    { id: 'a', label: 'A', dependencies: ['b'] },
    { id: 'b', label: 'B', dependencies: ['a'] }
  ]), /Cycle/);

  // A repeated id would make update/complete address only the first stage, so the
  // model rejects the definition instead of silently splitting the stage's progress.
  assert.throws(() => createStageProgress([
    { id: 'upload', label: 'Uploading', total: 100 },
    { id: 'upload', label: 'Re-uploading', total: 50 }
  ]), /unique stage ids/);

  const graph = createWorkflowGraph([
    { id: 'fetch', label: 'Fetch', total: 100 },
    { id: 'parse', label: 'Parse', dependencies: ['fetch'], total: 100 }
  ]);
  assert.deepEqual(graph.getSnapshot().orderedIds, ['fetch', 'parse']);
  graph.completeBranch('fetch');
  assert.equal(graph.getSnapshot().percent, 50);
  assert.equal(graph.toAccessibleList()[0], 'Fetch: completed');
});

test('F15 & F26: transfer helpers observe streams/XHR honestly and manage batch items', async () => {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    start(c) {
      c.enqueue(encoder.encode('hello'));
      c.enqueue(encoder.encode('world'));
      c.close();
    }
  });
  const res = new Response(body, { headers: { 'content-length': '10' } });
  const events = [];
  const wrapped = observeResponseStream(res, (e) => events.push(e));
  assert.equal(await wrapped.text(), 'helloworld');
  assert.equal(events.at(-1).percent, 100);

  const xhrListeners = new Map();
  const fakeXhr = {
    addEventListener: (t, fn) => xhrListeners.set(t, fn),
    removeEventListener: (t) => xhrListeners.delete(t)
  };
  const detach = observeXhrProgress(fakeXhr, (e) => events.push(e));
  xhrListeners.get('progress')({ lengthComputable: false, loaded: 50 });
  assert.equal(events.at(-1).indeterminate, true);
  detach();

  assert.equal(formatTransferRate(500, 1000, 1000).etaSeconds, 1);

  const batch = createBatchTransfer([{ id: 'f1', name: 'a.png', size: 100 }]);
  batch.updateProgress('f1', 50);
  assert.equal(batch.getSnapshot().percent, 50);
  batch.setStatus('f1', 'completed');
  assert.equal(batch.getSnapshot().completedCount, 1);
});

test('F16 & F17: AI stream presenter and router/query bindings', () => {
  const ai = createAiStreamPresenter({ now: () => 100 });
  ai.transition('tool_call', { toolName: 'search' });
  assert.equal(ai.getSnapshot().recommendedDesign, 'ai-tool-handoff');
  ai.transition('streaming');
  assert.equal(ai.getSnapshot().recommendedDesign, 'token-stream');

  const ctrl = createLoadingController();
  const router = bindRouterNavigation(ctrl);
  router.beginNavigation();
  router.beginNavigation(); // second navigation supersedes first
  router.finishNavigation();
  assert.equal(ctrl.getSnapshot().status, 'success');

  const q = mapQueryState(ctrl, { isPending: false, isFetching: true });
  assert.equal(q.backgroundRefreshing, true);
  router.dispose();
});

test('F19 & F21 & F24 & F27: visibility coordinator, target style manager, diagnostics, media readiness', () => {
  const doc = domino.createDocument('<head></head><div id="w"></div><img id="img">');
  const styles = createTargetStyleManager(doc, { nonce: 'abc' });
  const rel1 = styles.ensure('.x{color:red}');
  const rel2 = styles.ensure('.x{color:red}');
  assert.equal(doc.head.querySelectorAll('style').length, 1);
  rel1();
  assert.equal(doc.head.querySelectorAll('style').length, 1);
  rel2();
  assert.equal(doc.head.querySelectorAll('style').length, 0);

  const diag = createLoadingDiagnostics();
  const ctrl = createLoadingController();
  diag.registerController('main', ctrl);
  assert.equal(diag.inspect().operations.length, 1);
  ctrl.dispose();

  const vc = createVisibilityCoordinator();
  const unobs = vc.observe(doc.getElementById('w'));
  unobs();
  vc.dispose();

  const media = createMediaReadiness(doc.getElementById('img'), doc.getElementById('w'), { aspectRatio: '16 / 9' });
  media.load('https://example.com/a.png');
  assert.equal(media.getStatus(), 'loading');
  media.destroy();
});

test('F27: media readiness attaches one listener set and leaks none across source changes', () => {
  const doc = domino.createDocument('<head></head><div id="host"></div>');
  const host = doc.getElementById('host');

  // Instrumented media double: tracks live listener registrations exactly.
  const attached = new Map();
  let totalAdded = 0;
  const media = {
    src: '',
    setAttribute() {},
    getAttribute() { return null; },
    addEventListener(type, fn) {
      totalAdded++;
      if (!attached.has(type)) attached.set(type, new Set());
      attached.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      attached.get(type)?.delete(fn);
    },
    activeCount: () => [...attached.values()].reduce((n, set) => n + set.size, 0),
    emit(type) {
      const set = attached.get(type);
      if (!set) return;
      const fns = [...set];
      set.clear(); // once-handlers are removed by the DOM after firing
      for (const fn of fns) fn();
    }
  };

  const readiness = createMediaReadiness(media, host);
  readiness.load('https://example.com/one.png');
  assert.equal(media.activeCount(), 3, 'load/canplay/error for the current source');
  assert.equal(readiness.getStatus(), 'loading');

  // Rapid source changes: every superseded listener set is detached immediately,
  // so active registrations never accumulate beyond one generation.
  readiness.load('https://example.com/two.png');
  readiness.load('https://example.com/three.png');
  assert.equal(media.activeCount(), 3);

  // Only the current generation can settle status: the obsolete first/second
  // sources have no live listeners to fire (verified by activeCount and by the
  // fact that emitting now targets only the third load).
  media.emit('load');
  assert.equal(readiness.getStatus(), 'ready');
  assert.equal(media.activeCount(), 0, 'sibling once-listeners detach when one fires');

  // Error path for a subsequent source, then destroy cleans any pending set.
  readiness.load('https://example.com/four.png');
  assert.equal(media.activeCount(), 3);
  media.emit('error');
  assert.equal(readiness.getStatus(), 'error');
  assert.equal(media.activeCount(), 0);

  readiness.load('https://example.com/five.png');
  readiness.destroy();
  assert.equal(media.activeCount(), 0, 'destroy removes unfired listeners');
  readiness.destroy(); // idempotent
  assert.equal(media.activeCount(), 0);

  // Total registrations stay bounded: exactly three per load call (5 loads +
  // no re-additions during teardown), proving superseded listeners are removed
  // rather than re-attached.
  assert.equal(totalAdded, 15);
});

test('F20 & F22 & F23 & F29 & F30 & F31: theme packs, custom registry, schema, export tool, fake clock', () => {
  const theme = createThemePack({
    version: 1,
    name: 'acme',
    tokens: { '--wavelo-color': '#10b981' },
    defaults: { size: 32 }
  });
  assert.match(theme.toCss(), /--wavelo-color:#10b981/);
  assert.equal(getLowMotionPose('cube').pose, 'isometric-rest');

  const reg = createCustomDesignRegistry();
  assert.throws(() => reg.register({ id: 'ring', name: 'Bad', category: 'spinner', description: 'x', css: '', render: () => '' }));
  reg.register({ id: 'acme/pulse', name: 'Acme', category: 'spinner', description: 'x', css: '.x{}', render: () => '<span></span>' });
  assert.equal(reg.list().length, 1);

  const schema = generateConfigSchema();
  const manifest = generateCapabilityManifest();
  assert.equal(manifest.count, 188);
  assert.ok(schema.properties.type.enum.includes('ring'));

  const bundle = exportLoaderBundle(['ring', 'skeleton-card'], { layer: true });
  assert.ok(bundle.bytes.savedBytes > 0);
  assert.match(bundle.css, /^@layer wavelo \{/);

  const clock = createFakeClock();
  const ctrl = createLoadingController({ showDelay: 100, scheduler: clock });
  const op = ctrl.start();
  clock.advance(50);
  op.succeed();
  clock.assertClean();
  ctrl.dispose();
});
