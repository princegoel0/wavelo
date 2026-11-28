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
