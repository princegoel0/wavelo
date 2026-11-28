import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { renderLoader } from '../packages/core/dist/index.js';
import { allStyles } from '../packages/core/dist/css/index.js';

const outputDirectory = resolve('release-audit');
await mkdir(outputDirectory, { recursive: true });

const browser = await chromium.launch();
const results = [];

const html = (body) => `<!doctype html><html><head><style>${allStyles}body{margin:0;padding:24px;background:#0b1020;color:#a5b4fc}.stage{display:flex;flex-wrap:wrap;gap:16px;align-items:center}</style></head><body>${body}</body></html>`;

async function profile(name, context, body, action) {
  const page = await context.newPage();
  try {
    await page.setContent(html(body));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('HeapProfiler.collectGarbage');
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((metric) => [metric.name, metric.value]));
    const before = await metrics();
    const frames = await page.evaluate((duration) => new Promise((settle) => {
      const intervals = [];
      let start = 0;
      let previous = 0;
      const frame = (time) => {
        if (!start) start = time;
        if (previous) intervals.push(time - previous);
        previous = time;
        if (time - start >= duration) {
          const sorted = [...intervals].sort((a, b) => a - b);
          settle({
            count: intervals.length,
            averageMs: intervals.reduce((sum, value) => sum + value, 0) / intervals.length,
            p95Ms: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * .95))],
            longFrames: intervals.filter((value) => value > 50).length
          });
        } else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }), 1500);
    if (action) await action(page);
    await cdp.send('HeapProfiler.collectGarbage');
    const after = await metrics();
    const delta = (key) => after[key] - before[key];
    const row = {
      name,
      frames,
      layouts: delta('LayoutCount'),
      styleRecalculations: delta('RecalcStyleCount'),
      cpuMs: (delta('TaskDuration') + delta('ScriptDuration') + delta('LayoutDuration') + delta('RecalcStyleDuration')) * 1000,
      heapGrowthMb: (delta('JSHeapUsedSize')) / 1024 / 1024,
      nodeGrowth: delta('Nodes'),
      listenerGrowth: delta('JSEventListeners')
    };
    results.push(row);
  } finally {
    await page.close();
  }
}

const motion = ['ring', 'neural-grid', 'solar-system', 'dot-matrix']
  .flatMap((id) => Array.from({ length: 2 }, () => renderLoader({ type: id, label: id }).html))
  .join('');

const skeletons = Array.from({ length: 40 }, () => renderLoader({ type: 'skeleton-card', count: 3, loading: true }).html).join('');

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });

  await profile('desktop-simultaneous-motion', desktop, `<div class="stage">${motion}</div>`);
  await profile('mobile-simultaneous-motion', mobile, `<div class="stage">${motion}</div>`);
  await profile('large-skeleton-list', desktop, `<div class="stage">${skeletons}</div>`);
  await profile('repeated-mount-unmount', desktop, '<div id="mount" class="stage"></div>', async (page) => {
    await page.evaluate(() => {
      const mount = document.querySelector('#mount');
      for (let index = 0; index < 50; index++) {
        const spinner = document.createElement('span');
        spinner.className = 'wavelo wavelo--ring';
        spinner.style.cssText = 'width:24px;height:24px;border:3px solid currentColor;border-right-color:transparent;border-radius:50%';
        mount.append(spinner);
        mount.replaceChildren();
      }
    });
  });
  await profile('theme-and-config-updates', desktop, `<div class="stage">${motion}</div>`, async (page) => {
    await page.evaluate(() => {
      const roots = [...document.querySelectorAll('.wavelo')];
      for (let index = 0; index < 20; index++) {
        for (const [position, root] of roots.entries()) {
          root.setAttribute('data-wavelo-theme', index % 2 ? 'dark' : 'light');
          root.style.setProperty('--wavelo-color', index % 2 ? '#a5b4fc' : '#38bdf8');
          root.style.setProperty('--wavelo-size', `${24 + (index + position) % 24}px`);
        }
      }
    });
  });

  await desktop.close();
  await mobile.close();
} finally {
  await browser.close();
}

const failures = [];
for (const row of results) {
  if (row.frames.count < 20) failures.push(`${row.name}: insufficient frame samples`);
  if (row.frames.p95Ms > 500) failures.push(`${row.name}: p95 frame time ${row.frames.p95Ms.toFixed(1)}ms exceeds 500ms in headless Chromium`);
  if (row.heapGrowthMb > 64) failures.push(`${row.name}: heap grew ${row.heapGrowthMb.toFixed(1)}MB`);
  if (row.name.includes('motion') && row.layouts > 10) failures.push(`${row.name}: ${row.layouts} layouts during motion`);
  if (row.name === 'repeated-mount-unmount' && (row.nodeGrowth > 20 || row.listenerGrowth > 5)) {
    failures.push(`${row.name}: cleanup left ${row.nodeGrowth} nodes and ${row.listenerGrowth} listeners behind`);
  }
}

const report = {
  timestamp: new Date().toISOString(),
  environment: 'Headless Chromium with software rendering; mobile is emulated, not a physical device. Thresholds are structural regression guards, not real-device FPS claims.',
  results,
  failures
};
await writeFile(resolve(outputDirectory, 'runtime-profile.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log('Runtime profile (desktop + emulated mobile):');
for (const row of results) {
  console.log(`  ${row.name}: ${row.frames.count} frames, p95 ${row.frames.p95Ms.toFixed(1)}ms, ${row.layouts} layouts, heap +${row.heapGrowthMb.toFixed(1)}MB, nodes +${row.nodeGrowth}, listeners +${row.listenerGrowth}`);
}
if (failures.length) {
  console.error(failures.map((failure) => `  FAIL ${failure}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('Runtime profile passed structural performance and cleanup thresholds.');
}
