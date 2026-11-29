import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const rootDir = fileURLToPath(new URL('../', import.meta.url));
const { outputFiles } = await build({
  stdin: {
    contents: `
      import { StrictMode, act, createElement } from 'react';
      import { createRoot } from 'react-dom/client';
      import { useWaveloProgress } from './packages/react/src/hooks.ts';
      import { useLoadingController, useTaskGroup } from './packages/async/src/react.ts';

      let root;
      let current;
      let completeCount = 0;
      let renderCount = 0;

      function Harness({ options }) {
        renderCount++;
        current = useWaveloProgress({
          ...options,
          onComplete: () => { completeCount++; }
        });
        return null;
      }

      async function mount(options) {
        if (root) await act(async () => root.unmount());
        completeCount = 0;
        renderCount = 0;
        current = undefined;
        const container = document.createElement('div');
        document.body.replaceChildren(container);
        root = createRoot(container);
        await act(async () => {
          root.render(createElement(StrictMode, null, createElement(Harness, { options })));
        });
      }

      async function run(action, value) {
        await act(async () => {
          if (action === 'setProgress') current.setProgress(value);
          if (action === 'setFunctional') current.setProgress(previous => previous + value);
          if (action === 'finish') current.finish();
          if (action === 'reset') current.reset(value);
          if (action === 'start') current.start();
        });
      }

      function snapshot() {
        return {
          progress: current.progress,
          isComplete: current.isComplete,
          completeCount,
          renderCount
        };
      }

      window.reactProgress = { mount, run, snapshot };

      // --- @wavelo/async React hooks under StrictMode ---------------------

      let asyncRoot;
      let asyncCurrent = null;
      let asyncRenderCount = 0;
      let asyncIdentityStable = true;
      let asyncFirstRefs = null;

      function AsyncHarness() {
        asyncRenderCount++;
        const loading = useLoadingController();
        const tasks = useTaskGroup();
        if (asyncFirstRefs) {
          if (
            asyncFirstRefs.controller !== loading.controller ||
            asyncFirstRefs.start !== loading.start ||
            asyncFirstRefs.run !== loading.run ||
            asyncFirstRefs.reset !== loading.reset ||
            asyncFirstRefs.group !== tasks.group
          ) {
            asyncIdentityStable = false;
          }
        } else {
          asyncFirstRefs = {
            controller: loading.controller,
            start: loading.start,
            run: loading.run,
            reset: loading.reset,
            group: tasks.group
          };
        }
        asyncCurrent = { loading, tasks };
        return null;
      }

      async function asyncMount() {
        if (asyncRoot) await act(async () => asyncRoot.unmount());
        asyncRenderCount = 0;
        asyncCurrent = null;
        asyncIdentityStable = true;
        asyncFirstRefs = null;
        const container = document.createElement('div');
        document.body.replaceChildren(container);
        asyncRoot = createRoot(container);
        await act(async () => {
          asyncRoot.render(createElement(StrictMode, null, createElement(AsyncHarness)));
        });
      }

      async function asyncUnmount() {
        if (asyncRoot) {
          await act(async () => asyncRoot.unmount());
          asyncRoot = undefined;
        }
      }

      async function asyncRun(action) {
        await act(async () => {
          const controller = asyncCurrent.loading.controller;
          const group = asyncCurrent.tasks.group;
          if (action === 'succeed') {
            const op = controller.start({ value: 40, max: 100 });
            op.succeed('finished');
          }
          if (action === 'fail') {
            const op = controller.start();
            op.fail(new Error('boom'));
          }
          if (action === 'taskFail') {
            group.start('upload', { total: 10 });
            group.update('upload', 4, 10);
            group.fail('upload', new Error('disk full'));
          }
          if (action === 'lateSettle') {
            const late = controller.start();
            late.succeed('after-unmount');
          }
        });
      }

      function asyncSnapshot() {
        const loading = asyncCurrent.loading;
        const tasks = asyncCurrent.tasks;
        return {
          renderCount: asyncRenderCount,
          identityStable: asyncIdentityStable,
          snapshotStatus: loading.snapshot.status,
          snapshotPending: loading.snapshot.pending,
          snapshotData: loading.snapshot.data,
          snapshotError: loading.snapshot.error ? String(loading.snapshot.error.message ?? loading.snapshot.error) : null,
          controllerDisposed: loading.controller.getSnapshot().disposed,
          groupDisposed: tasks.group.getSnapshot().disposed,
          groupBusy: tasks.snapshot.busy,
          groupFailed: tasks.snapshot.failedCount,
          groupErrors: tasks.snapshot.errors.map(entry => ({ id: entry.id, name: entry.name, message: entry.message }))
        };
      }

      // A subscriber the application attached itself (not the hook) and an explicit
      // dispose() outside any effect: the proxy has to rebind it to a live controller
      // and the terminal dispose has to reach it.
      async function asyncExternalCycle() {
        const controller = asyncCurrent.loading.controller;
        const seen = [];
        const unsubscribe = controller.subscribe((snap) => seen.push({ status: snap.status, disposed: snap.disposed }));
        controller.dispose();
        // Reading the proxy right after a manual dispose is the remount case: a component
        // that is still mounted gets a live controller back rather than a dead one.
        const reboundLive = !controller.getSnapshot().disposed;
        const op = controller.start({ value: 10, max: 100 });
        op.succeed('rebound');
        const after = controller.getSnapshot();
        unsubscribe();
        return {
          seen,
          reboundLive,
          rebound: { status: after.status, data: after.data, disposed: after.disposed }
        };
      }

      window.asyncReactProgress = { asyncMount, asyncUnmount, asyncRun, asyncSnapshot, asyncExternalCycle };
    `,
    resolveDir: rootDir,
    sourcefile: 'browser-react-entry.tsx',
    loader: 'tsx'
  },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  logLevel: 'silent',
  define: { 'process.env.NODE_ENV': JSON.stringify('development') }
});
const reactBundle = new TextDecoder().decode(outputFiles[0].contents);

let browser;
let page;

test.before(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.evaluate(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; });
  await page.addScriptTag({ content: reactBundle });
});

test.after(async () => {
  await browser?.close();
});

const mount = options => page.evaluate(options => window.reactProgress.mount(options), options);
const run = (action, value) => page.evaluate(({ action, value }) => window.reactProgress.run(action, value), { action, value });
const snapshot = () => page.evaluate(() => window.reactProgress.snapshot());

const asyncMount = () => page.evaluate(() => window.asyncReactProgress.asyncMount());
const asyncUnmount = () => page.evaluate(() => window.asyncReactProgress.asyncUnmount());
const asyncRun = action => page.evaluate(action => window.asyncReactProgress.asyncRun(action), action);
const asyncSnapshot = () => page.evaluate(() => window.asyncReactProgress.asyncSnapshot());
const asyncExternalCycle = () => page.evaluate(() => window.asyncReactProgress.asyncExternalCycle());

async function waitForCompletion() {
  await page.waitForFunction(() => window.reactProgress.snapshot().isComplete, null, { timeout: 3000 });
  await page.waitForTimeout(150);
}

test('StrictMode completes numeric manual progress once per cycle', async () => {
  await mount({ mode: 'manual' });
  const mounted = await snapshot();
  assert.ok(mounted.renderCount >= 2, 'the harness must render under StrictMode');

  await run('setProgress', 100);
  const completed = await snapshot();
  assert.equal(completed.progress, 100);
  assert.equal(completed.isComplete, true);
  assert.equal(completed.completeCount, 1);

  await run('setProgress', 100);
  assert.equal((await snapshot()).completeCount, 1, 'staying at 100 must not complete again');

  await run('reset', 25);
  await run('setProgress', 100);
  const recompleted = await snapshot();
  assert.equal(recompleted.progress, 100);
  assert.equal(recompleted.isComplete, true);
  assert.equal(recompleted.completeCount, 2);
});

test('StrictMode completes functional manual progress once per cycle', async () => {
  await mount({ mode: 'manual' });
  await run('setFunctional', 100);
  assert.equal((await snapshot()).completeCount, 1);

  await run('setFunctional', 100);
  assert.equal((await snapshot()).completeCount, 1, 'a functional update at 100 must not complete again');

  await run('reset', 20);
  await run('setFunctional', 80);
  const recompleted = await snapshot();
  assert.equal(recompleted.progress, 100);
  assert.equal(recompleted.isComplete, true);
  assert.equal(recompleted.completeCount, 2);
});

test('StrictMode finish completes once and reset allows another completion', async () => {
  await mount({ mode: 'manual' });
  await run('finish');
  await run('finish');
  const completed = await snapshot();
  assert.equal(completed.progress, 100);
  assert.equal(completed.isComplete, true);
  assert.equal(completed.completeCount, 1);

  await run('reset', 0);
  await run('finish');
  assert.equal((await snapshot()).completeCount, 2);
  await run('finish');
  assert.equal((await snapshot()).completeCount, 2);
});

test('StrictMode linear intervals complete once, including after reset', async () => {
  await mount({ mode: 'linear', duration: 100, autoStart: true });
  await waitForCompletion();
  assert.equal((await snapshot()).completeCount, 1);

  await run('reset', 0);
  await run('start');
  await waitForCompletion();
  assert.equal((await snapshot()).completeCount, 2);
});

test('natural progress still waits for finish and manual autoStart stays idle', async () => {
  await mount({ mode: 'natural', duration: 100, autoStart: true });
  await page.waitForTimeout(220);
  const natural = await snapshot();
  assert.ok(natural.progress > 0 && natural.progress < 100);
  assert.equal(natural.completeCount, 0);
  await run('finish');
  assert.equal((await snapshot()).completeCount, 1);

  await mount({ mode: 'manual', duration: 50, autoStart: true });
  await page.waitForTimeout(150);
  assert.deepEqual(await snapshot(), { progress: 0, isComplete: false, completeCount: 0, renderCount: 2 });
  await run('setProgress', 40);
  assert.equal((await snapshot()).progress, 40);
});

test('@wavelo/async useLoadingController reaches terminal state after StrictMode remount', async () => {
  await asyncMount();
  const mounted = await asyncSnapshot();
  assert.ok(mounted.renderCount >= 2, 'the harness must render under StrictMode');
  assert.equal(mounted.identityStable, true, 'controller, group, and callbacks keep stable identity across renders');
  assert.equal(mounted.controllerDisposed, false, 'the proxy binds a live controller after the StrictMode remount');
  assert.equal(mounted.groupDisposed, false);
  assert.equal(mounted.snapshotStatus, 'idle');

  // The first operation started after the StrictMode remount must still work.
  await asyncRun('succeed');
  const completed = await asyncSnapshot();
  assert.equal(completed.snapshotStatus, 'success', 'post-remount operation reaches success and re-renders the hook');
  assert.equal(completed.snapshotData, 'finished');
  assert.equal(completed.snapshotPending, false);

  // A later operation reaches the error state on the same live controller.
  await asyncRun('fail');
  const failed = await asyncSnapshot();
  assert.equal(failed.snapshotStatus, 'error');
  assert.equal(failed.snapshotError, 'boom');
});

test('@wavelo/async useTaskGroup stays live across StrictMode remount and reports sanitized failures', async () => {
  await asyncMount();
  assert.equal((await asyncSnapshot()).groupDisposed, false);

  await asyncRun('taskFail');
  const snap = await asyncSnapshot();
  assert.equal(snap.groupBusy, false, 'group subscription drives hook state after remount');
  assert.equal(snap.groupFailed, 1);
  assert.deepEqual(snap.groupErrors, [{ id: 'upload', name: 'Error', message: 'disk full' }]);
});

test('@wavelo/async cleanup disposes the remounted controller and stops updates', async () => {
  await asyncMount();
  await asyncRun('succeed');
  assert.equal((await asyncSnapshot()).snapshotStatus, 'success');

  await asyncUnmount();
  const afterUnmount = await asyncSnapshot();
  assert.equal(afterUnmount.controllerDisposed, true, 'cleanup disposed the eventually-current controller, not just the first one');
  assert.equal(afterUnmount.groupDisposed, true);

  // Operations attempted after the real unmount stay inert: no resurrection,
  // no state emission, no re-render.
  await asyncRun('lateSettle');
  const late = await asyncSnapshot();
  assert.equal(late.controllerDisposed, true);
  assert.equal(late.snapshotStatus, 'success', 'rendered snapshot is frozen after unmount');
  assert.equal(late.snapshotPending, false);
});

test('@wavelo/async rebinds a manually disposed controller and notifies its outside subscribers', async () => {
  await asyncMount();
  const cycle = await asyncExternalCycle();

  // dispose() is a terminal event a subscriber has to see, or the UI keeps a spinner
  // nothing will ever clear.
  assert.equal(cycle.reboundLive, true, 'a mounted component gets a live controller back after dispose');
  assert.deepEqual(cycle.seen.at(0), { status: 'idle', disposed: true }, 'the dispose reaches an outside subscriber');

  // The proxy rebuilt the controller, so the operation after the dispose still emits.
  assert.deepEqual(cycle.rebound, { status: 'success', data: 'rebound', disposed: false });
  assert.deepEqual(cycle.seen.at(-1), { status: 'success', disposed: false }, 'the rebound controller notifies again');
  assert.equal((await asyncSnapshot()).controllerDisposed, false, 'the hook observes the rebound controller');
});
