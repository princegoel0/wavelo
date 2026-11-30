import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const pageUrl = pathToFileURL(resolve('apps/docs/dist/index.html')).href;
let browser;
let page;

test.before(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
  await page.goto(pageUrl);
});

test.after(async () => {
  await browser?.close();
});

test('AI tool handoff exposes its supported states and generates the selected state', async () => {
  await page.locator('#design').selectOption('ai-tool-handoff');
  assert.equal(await page.locator('#row-state').isVisible(), true);
  assert.deepEqual(
    await page.locator('#state-select option').evaluateAll((options) => options.map((option) => option.value)),
    ['loading', 'approval', 'success', 'error', 'denied']
  );

  for (const state of ['loading', 'approval', 'success', 'error', 'denied']) {
    await page.locator('#state-select').selectOption(state);
    assert.equal(await page.locator('#stage .wavelo').getAttribute('data-wavelo-state'), state);
    if (state !== 'loading') {
      assert.ok((await page.locator('#code').textContent()).includes(`"data-wavelo-state": "${state}"`));
    }
  }
});

test('Studio deep links, API docs, contrast copy, and design claims stay accurate', async () => {
  await page.goto('about:blank');
  await page.goto(`${pageUrl}#v=1&type=ai-tool-handoff&state=denied`);
  assert.equal(await page.locator('#design').inputValue(), 'ai-tool-handoff');
  assert.equal(await page.locator('#stage .wavelo').getAttribute('data-wavelo-state'), 'denied');

  await page.locator('.card[data-id="ai-tool-handoff"] .btn-info-card').click();
  const handoffDocs = await page.locator('#modal-content').textContent();
  assert.match(handoffDocs, /approval/);
  assert.match(handoffDocs, /denied/);
  assert.match(handoffDocs, /not an interactive approval control/);

  await page.locator('#close-modal').click();
  await page.locator('#design').selectOption('tesseract');
  assert.match(await page.locator('#stage-spec-badge').textContent(), /3D · Drag to tilt/);
  await page.locator('.card[data-id="tesseract"] .btn-info-card').click();
  const spatialDocs = await page.locator('#modal-content').textContent();
  assert.doesNotMatch(spatialDocs, /GPU compositor thread|0 layout recalculations/);
  assert.doesNotMatch(await page.locator('#stage-contrast-pill').textContent(), /\bWCAG\b|\bAA\b|\bAAA\b/);
  assert.match(await page.locator('#stage-contrast-pill').getAttribute('title'), /Primary loader color/);

  await page.locator('#close-modal').click();
  await page.locator('#design').selectOption('brand-loader');
  assert.match(await page.locator('#stage-contrast-pill').getAttribute('title'), /evaluated brand text, caption, and shimmer colors/);
  await page.locator('#design').selectOption('agent-tree');
  assert.equal(await page.locator('#stage-design-name').textContent(), 'Agent workflow graph');
  assert.match(await page.locator('.hero-pill').textContent(), /Motion Designs/);
  assert.doesNotMatch(await page.locator('.hero-pill').textContent(), /Production-Ready/);
});
