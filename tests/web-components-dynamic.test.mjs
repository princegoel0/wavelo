import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { behavioralDataAttributes, loaderAttributes } from '../packages/core/dist/index.js';

const { outputFiles } = await build({
  stdin: {
    contents: `
      import * as core from '@wavelo/core';
      import { defineWaveloElements, WaveloLoaderElement } from '@wavelo/web-components';
      window.Wavelo = { ...core, defineWaveloElements, WaveloLoaderElement };
    `,
    resolveDir: fileURLToPath(new URL('../', import.meta.url)),
    sourcefile: 'web-components-dynamic-entry.ts',
    loader: 'ts'
  },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  logLevel: 'silent'
});
const bundle = new TextDecoder().decode(outputFiles[0].contents);

let browser;
let page;

test.before(async () => {
  browser = await chromium.launch();
});

test.beforeEach(async () => {
  page = await browser.newPage();
  await page.goto('about:blank');
  await page.addScriptTag({ content: bundle });
});

test.afterEach(async () => {
  await page?.close();
});

test.after(async () => {
  await browser?.close();
});

async function load(body) {
  await page.setContent(`<!doctype html><html><head></head><body>${body}</body></html>`);
  await page.evaluate(() => window.Wavelo.defineWaveloElements());
}

async function settle() {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

test('the built package shares and statically observes both behavioral attributes', async () => {
  assert.deepEqual(behavioralDataAttributes, ['data-wavelo-state', 'data-wavelo-constellation']);
  const observed = await page.evaluate(() => [...window.Wavelo.WaveloLoaderElement.observedAttributes]);
  assert.deepEqual(observed.slice().sort(), [...loaderAttributes, ...behavioralDataAttributes].sort());
});

test('state changes and removal update the rendered micro-interaction', async () => {
  await load('<wavelo-loader id="loader" type="success-ring" data-wavelo-state="loading"></wavelo-loader>');
  const read = () => page.locator('#loader .wavelo').evaluate(root => ({
    state: root.getAttribute('data-wavelo-state'),
    animation: getComputedStyle(root).animationName
  }));

  assert.deepEqual(await read(), { state: 'loading', animation: 'wavelo-spin' });
  await page.locator('#loader').evaluate(element => element.setAttribute('data-wavelo-state', 'success'));
  await settle();
  assert.deepEqual(await read(), { state: 'success', animation: 'none' });

  await page.locator('#loader').evaluate(element => element.setAttribute('data-wavelo-state', 'error'));
  await settle();
  assert.deepEqual(await read(), { state: 'error', animation: 'none' });

  await page.locator('#loader').evaluate(element => element.removeAttribute('data-wavelo-state'));
  await settle();
  assert.deepEqual(await read(), { state: null, animation: 'wavelo-spin' });
});

test('constellation changes and removal update geometry and restore the default', async () => {
  await load('<wavelo-loader id="loader" type="constellation"></wavelo-loader>');
  const read = () => page.locator('#loader .wavelo').evaluate(root => {
    const parts = [...root.querySelectorAll('.wavelo__part')];
    return {
      name: root.getAttribute('data-wavelo-constellation'),
      firstLeft: getComputedStyle(parts[0]).left,
      firstTop: getComputedStyle(parts[0]).top,
      visible: parts.filter(part => getComputedStyle(part).display !== 'none').length
    };
  });

  const initial = await read();
  assert.equal(initial.name, 'ursa-major');
  await page.locator('#loader').evaluate(element => element.setAttribute('data-wavelo-constellation', 'orion'));
  await settle();
  const orion = await read();
  assert.equal(orion.name, 'orion');
  assert.notEqual(orion.firstLeft, initial.firstLeft);
  assert.notEqual(orion.firstTop, initial.firstTop);

  await page.locator('#loader').evaluate(element => element.setAttribute('data-wavelo-constellation', 'cygnus'));
  await settle();
  const cygnus = await read();
  assert.equal(cygnus.name, 'cygnus');
  assert.equal(cygnus.visible, 5);

  await page.locator('#loader').evaluate(element => element.removeAttribute('data-wavelo-constellation'));
  await settle();
  assert.deepEqual(await read(), initial);
});

test('arbitrary analytics data attributes update and remove with coalesced renders', async () => {
  await load('<wavelo-loader id="loader" type="ring" data-analytics="checkout"></wavelo-loader>');
  const read = () => page.locator('#loader .wavelo').evaluate(root => ({
    analytics: root.getAttribute('data-analytics'),
    testid: root.getAttribute('data-testid'),
    note: root.getAttribute('data-note')
  }));
  assert.deepEqual(await read(), { analytics: 'checkout', testid: null, note: null });

  const burst = await page.locator('#loader').evaluate(async element => {
    let childMutations = 0;
    const observer = new MutationObserver(records => { childMutations += records.length; });
    observer.observe(element, { childList: true });
    element.setAttribute('data-analytics', 'product');
    element.setAttribute('data-testid', 'temporary');
    element.setAttribute('data-note', 'retained');
    element.setAttribute('label', 'Account loading');
    element.setAttribute('data-analytics', 'account');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    observer.disconnect();
    const root = element.querySelector('.wavelo');
    return {
      childMutations,
      analytics: root.getAttribute('data-analytics'),
      testid: root.getAttribute('data-testid'),
      note: root.getAttribute('data-note'),
      label: root.getAttribute('aria-label')
    };
  });
  assert.deepEqual(burst, {
    childMutations: 1,
    analytics: 'account',
    testid: 'temporary',
    note: 'retained',
    label: 'Account loading'
  });

  await page.locator('#loader').evaluate(element => {
    element.setAttribute('data-analytics', 'settings');
    element.removeAttribute('data-testid');
  });
  await settle();
  assert.deepEqual(await read(), { analytics: 'settings', testid: null, note: 'retained' });

  await page.locator('#loader').evaluate(element => element.removeAttribute('data-analytics'));
  await settle();
  assert.deepEqual(await read(), { analytics: null, testid: null, note: 'retained' });
});

test('disconnect stops observation and reconnect restores dynamic rendering', async () => {
  await load('<wavelo-loader id="loader" type="success-ring" data-wavelo-state="loading"></wavelo-loader>');
  const detached = await page.locator('#loader').evaluate(async element => {
    window.detachedLoader = element;
    element.remove();
    let childMutations = 0;
    const observer = new MutationObserver(records => { childMutations += records.length; });
    observer.observe(element, { childList: true });
    element.setAttribute('data-analytics', 'offline');
    element.setAttribute('data-wavelo-state', 'success');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    observer.disconnect();
    return { childMutations, children: element.childElementCount };
  });
  assert.deepEqual(detached, { childMutations: 0, children: 0 });

  const reconnected = await page.evaluate(() => {
    const element = window.detachedLoader;
    document.body.append(element);
    const root = element.querySelector('.wavelo');
    return { state: root.getAttribute('data-wavelo-state'), analytics: root.getAttribute('data-analytics') };
  });
  assert.deepEqual(reconnected, { state: 'success', analytics: 'offline' });

  await page.locator('#loader').evaluate(element => element.setAttribute('data-analytics', 'online'));
  await settle();
  assert.equal(await page.locator('#loader .wavelo').getAttribute('data-analytics'), 'online');
});

test('internal errors preserve last-good markup without observer loops', async () => {
  await load('<wavelo-loader id="loader" type="ring" data-analytics="stable"></wavelo-loader>');
  const result = await page.locator('#loader').evaluate(async element => {
    const good = element.innerHTML;
    const originalError = console.error;
    let errors = 0;
    let errorMutations = 0;
    let childMutations = 0;
    console.error = (...args) => {
      if (String(args[0]).startsWith('wavelo-loader:')) errors += 1;
      else originalError(...args);
    };
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.target === element && record.attributeName === 'data-wavelo-error') errorMutations += 1;
        if (record.type === 'childList') childMutations += 1;
      }
    });
    observer.observe(element, { attributes: true, childList: true });
    const frames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    try {
      element.setAttribute('stroke-width', '0');
      await frames();
      const failed = {
        markup: element.innerHTML,
        error: element.getAttribute('data-wavelo-error'),
        errors,
        errorMutations,
        childMutations
      };
      element.setAttribute('stroke-width', '4');
      await frames();
      await frames();
      return {
        good,
        failed,
        recovered: {
          markup: element.innerHTML,
          error: element.getAttribute('data-wavelo-error'),
          errors,
          errorMutations,
          childMutations
        }
      };
    } finally {
      observer.disconnect();
      console.error = originalError;
    }
  });

  assert.equal(result.failed.markup, result.good);
  assert.match(result.failed.error, /strokeWidth/);
  assert.deepEqual(
    { errors: result.failed.errors, errorMutations: result.failed.errorMutations, childMutations: result.failed.childMutations },
    { errors: 1, errorMutations: 1, childMutations: 1 }
  );
  assert.notEqual(result.recovered.markup, result.good);
  assert.equal(result.recovered.error, null);
  assert.deepEqual(
    { errors: result.recovered.errors, errorMutations: result.recovered.errorMutations, childMutations: result.recovered.childMutations },
    { errors: 1, errorMutations: 2, childMutations: 2 }
  );
});
