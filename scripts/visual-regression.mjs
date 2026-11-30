import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { validateVisualBaseline } from './visual-baseline.mjs';
import { loaderRegistry } from '@wavelo/core';
import { chromium } from 'playwright';

const isUpdate = process.argv.includes('--update-baselines');
const baselineDir = resolve('tests', 'visual-baselines');
const platform = process.platform;
const baselineName = platform === 'win32' ? 'catalog-baselines.json' : `catalog-baselines.${platform}.json`;
const baselinePath = resolve(baselineDir, baselineName);
const candidatePath = resolve('release-audit', `visual-baselines.${platform}.json`);
const diffDir = resolve('release-audit', 'visual-diffs');

await mkdir(baselineDir, { recursive: true });

const html = await readFile(resolve('apps/docs/dist/index.html'), 'utf8');
const server = createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(html);
});
await new Promise((r) => server.listen(0, r));
const address = server.address();
if (!address || typeof address === 'string') {
  throw new Error('Unable to start local gallery server for visual regression');
}

console.log(`Starting visual regression audit for ${loaderRegistry.length} designs in headless Chromium...`);
const startTime = performance.now();

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1
});

try {
  await page.goto(`http://127.0.0.1:${address.port}`, { waitUntil: 'load' });

  // Disable content-visibility so all cards instantiate their geometry immediately.
  // Baselines cover static geometry; the browser suites separately verify motion.
  await page.addStyleTag({
    content: `
      .card { content-visibility: visible !important; }
      *, *::before, *::after { animation: none !important; transition: none !important; }
    `
  });

  const currentResults = {};
  const chunkSize = 10;
  const captureColumns = 4;
  const captureColumnGap = 320;
  const captureRowGap = 340;
  for (let i = 0; i < loaderRegistry.length; i += chunkSize) {
    const chunk = loaderRegistry.slice(i, i + chunkSize);
    const cards = await Promise.all(chunk.map(async (loader) => {
      const locator = page.locator(`.card[data-id="${loader.id}"] .preview`);
      const geometry = await locator.evaluate((preview) => {
        const card = preview.closest('.card');
        if (!card) throw new Error('Visual preview is missing its gallery card');
        const rect = card.getBoundingClientRect();
        return {
          inlineStyle: card.getAttribute('style'),
          width: rect.width,
          height: rect.height
        };
      });
      return { id: loader.id, category: loader.category, dimension: loader.dimension, locator, ...geometry };
    }));

    try {
      // Pin cards in non-overlapping integer-positioned lanes so unrelated page
      // copy and fractional grid offsets cannot change a preview's pixel hash.
      await Promise.all(cards.map(({ locator, width, height }, lane) => locator.evaluate(
        (preview, placement) => {
          const card = preview.closest('.card');
          if (!card) throw new Error('Visual preview is missing its gallery card');
          card.style.position = 'fixed';
          card.style.top = `${placement.top}px`;
          card.style.left = `${placement.left}px`;
          card.style.width = `${placement.width}px`;
          card.style.height = `${placement.height}px`;
          card.style.margin = '0';
          card.style.zIndex = '2147483647';
        },
        {
          top: 16 + Math.floor(lane / captureColumns) * captureRowGap,
          left: 16 + (lane % captureColumns) * captureColumnGap,
          width,
          height
        }
      )));

      const captures = await Promise.all(cards.map(async ({ id, category, dimension, locator }) => {
        const buf = await locator.screenshot({ type: 'png' });
        return { id, category, dimension, buf, hash: createHash('sha256').update(buf).digest('hex') };
      }));
      for (const { id, category, dimension, buf, hash } of captures) {
        currentResults[id] = { id, category, dimension, size: buf.length, hash, _buffer: buf };
      }
    } finally {
      await Promise.all(cards.map(({ locator, inlineStyle }) => locator.evaluate((preview, style) => {
        const card = preview.closest('.card');
        if (!card) throw new Error('Visual preview is missing its gallery card');
        if (style === null) card.removeAttribute('style');
        else card.setAttribute('style', style);
      }, inlineStyle)));
    }
  }

  const elapsed = ((performance.now() - startTime) / 1000).toFixed(2);
  const serialized = Object.fromEntries(Object.entries(currentResults).map(([id, data]) => [id, {
    id: data.id,
    category: data.category,
    dimension: data.dimension,
    size: data.size,
    hash: data.hash
  }]));

  if (isUpdate) {
    await writeFile(baselinePath, JSON.stringify(serialized, null, 2), 'utf8');
    console.log(`✔ Successfully updated golden baselines for ${loaderRegistry.length} designs in ${elapsed}s.`);
    console.log(`Saved: ${baselinePath}`);
  } else {
    // Verification mode never creates or repairs baselines. A missing, corrupt, incomplete,
    // or metadata-stale baseline is a failed gate; only --update-baselines may write them.
    let baselineData;
    try {
      baselineData = JSON.parse(await readFile(baselinePath, 'utf8'));
    } catch (error) {
      await mkdir(resolve('release-audit'), { recursive: true });
      await writeFile(candidatePath, JSON.stringify(serialized, null, 2), 'utf8');
      throw new Error(`Visual baselines are missing or corrupt: ${baselinePath}. Candidate written to ${candidatePath}; run npm run test:visual:update intentionally.`, { cause: error });
    }
    validateVisualBaseline(baselineData, loaderRegistry);

    const regressions = [];
    for (const loader of loaderRegistry) {
      const baseline = baselineData[loader.id];
      const current = currentResults[loader.id];
      if (!baseline) {
        regressions.push({ id: loader.id, reason: 'Missing baseline record' });
      } else if (baseline.hash !== current.hash) {
        regressions.push({
          id: loader.id,
          expectedHash: baseline.hash,
          actualHash: current.hash,
          expectedSize: baseline.size,
          actualSize: current.size
        });
        // Save diff screenshot artifact
        await mkdir(diffDir, { recursive: true });
        await writeFile(resolve(diffDir, `${loader.id}-regression.png`), current._buffer);
      }
    }

    if (regressions.length > 0) {
      await mkdir(resolve('release-audit'), { recursive: true });
      await writeFile(candidatePath, JSON.stringify(serialized, null, 2), 'utf8');
      console.error(`\n❌ Visual regression detected across ${regressions.length} design(s):`);
      for (const reg of regressions) {
        console.error(`  - ${reg.id}: expected hash ${reg.expectedHash?.slice(0, 10)}... got ${reg.actualHash?.slice(0, 10)}... (diff saved to release-audit/visual-diffs/${reg.id}-regression.png)`);
      }
      console.error(`\nIf these visual changes were intentional, update the baselines with:`);
      console.error(`  npm run test:visual:update\n`);
      process.exitCode = 1;
    } else {
      console.log(`✔ Visual regression audit passed: ${loaderRegistry.length}/${loaderRegistry.length} designs match golden baselines in ${elapsed}s.`);
    }
  }
} finally {
  await browser.close();
  server.close();
}
