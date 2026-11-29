import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { allStyles } from '../packages/core/dist/css/index.js';
import { brandPresetIds, loaderRegistry, renderLoader } from '../packages/core/dist/index.js';

const entry = `
import * as core from '@wavelo/core';
import { defineWaveloElements, WaveloLoaderElement } from '@wavelo/web-components';
window.Wavelo = { ...core, defineWaveloElements, WaveloLoaderElement };
`;

const { outputFiles } = await build({
  stdin: { contents: entry, resolveDir: process.cwd(), sourcefile: 'browser-entry.ts', loader: 'ts' },
  bundle: true,
  format: 'iife',
  platform: 'browser',
  write: false,
  logLevel: 'silent'
});
const coreBundle = new TextDecoder().decode(outputFiles[0].contents);

let browser;
let page;

test.before(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
});

test.after(async () => {
  await browser?.close();
});

async function setContentPage(body, head = `<style>${allStyles}</style>`) {
  await page.setContent(`<!doctype html><html><head>${head}</head><body>${body}</body></html>`);
  await page.addScriptTag({ content: coreBundle });
}

test('brand animations, typography and all indicator combinations work with motion controls', async () => {
  const animations = ['wave', 'bounce', 'pulse', 'flip', 'shimmer', 'typewriter', 'none'];
  const indicators = ['ring', 'bar', 'dots', 'none'];
  for (const motion of ['normal', 'paused', 'reduced']) {
    await setContentPage(animations.flatMap(animation => indicators.map(indicator => renderLoader({ type: 'brand-loader', paused: motion === 'paused', reducedMotion: motion === 'reduced' ? 'always' : 'never', brand: { text: 'ACME', animation, indicator, fontSize: 36, fontFamily: 'Georgia, serif', fontWeight: 600, letterSpacing: 2, caption: 'Loading', textColor: '#123456' } }).html)).join(''));
    const results = await page.locator('.wavelo').evaluateAll(roots => roots.map(root => {
      const brand = root.querySelector('.wavelo__brand'), text = root.querySelector('.wavelo__brand-text');
      const s = getComputedStyle(text);
      return { mode: brand.dataset.animation, indicator: root.querySelector('.wavelo__brand-indicator')?.dataset.indicator ?? 'none', font: s.fontFamily, size: s.fontSize, weight: s.fontWeight, spacing: s.letterSpacing, width: text.getBoundingClientRect().width, animations: root.getAnimations({subtree:true}).map(a => ({name:a.animationName, state:a.playState, duration:a.effect.getTiming().duration, delay:a.effect.getTiming().delay, iterations:a.effect.getTiming().iterations})) };
    }));
    for (const r of results) {
      assert.equal(r.size, '36px'); assert.equal(r.weight, '600'); assert.equal(r.spacing, '2px'); assert.match(r.font, /Georgia/); assert.ok(r.width > 40);
      if (motion !== 'reduced' && (r.mode !== 'none' || r.indicator !== 'none')) assert.ok(r.animations.length, JSON.stringify(r));
      for (const a of r.animations) {
        if (motion === 'paused') assert.equal(a.state, 'paused');
        if (motion === 'reduced') assert.ok(a.duration <= .001 && a.delay === 0 && a.iterations === 1);
      }
    }
    if (motion === 'reduced') assert.ok((await page.locator('.wavelo__brand-char').evaluateAll(chars => chars.map(c=>getComputedStyle(c).opacity))).every(o=>o==='1'));
  }
});

test('named brand presets paint their promised treatment and explicit options win', async () => {
  const expected = {
    'brand-minimal': ['none', 'none', 'inline'],
    'brand-wave': ['wave', 'ring', 'stacked'],
    'brand-pulse': ['pulse', 'dots', 'inline'],
    'brand-shimmer': ['shimmer', 'ring', 'stacked'],
    'brand-typewriter': ['typewriter', 'bar', 'stacked'],
    'brand-progress': ['none', 'bar', 'stacked']
  };
  await setContentPage(brandPresetIds.map((id) => renderLoader({ type: id, brand: { text: 'ACME' }, ...(id === 'brand-progress' ? { value: 40, max: 100 } : {}) }).html).join(''));
  const results = await page.locator('.wavelo').evaluateAll((roots) => roots.map((root) => ({
    animation: root.querySelector('.wavelo__brand').dataset.animation,
    indicator: root.querySelector('.wavelo__brand-indicator')?.dataset.indicator ?? 'none',
    layout: root.querySelector('.wavelo__brand').dataset.layout,
    value: root.querySelector('.wavelo__brand-value')?.textContent ?? null
  })));
  for (const [index, id] of brandPresetIds.entries()) {
    const result = results[index];
    assert.deepEqual([result.animation, result.indicator, result.layout], expected[id], id);
  }
  assert.equal(results[brandPresetIds.indexOf('brand-progress')].value, '40%');

  await setContentPage(renderLoader({ type: 'brand-wave', brand: { text: 'ACME', animation: 'pulse', indicator: 'none' } }).html);
  assert.equal(await page.locator('.wavelo__brand').getAttribute('data-animation'), 'pulse');
  assert.equal(await page.locator('.wavelo__brand-indicator').count(), 0);
});

test('0.7.0 brand variants, determinate tracks and scroll designs render their contracts', async () => {
  const ids = ['brand-orbit', 'brand-scan', 'brand-aurora', 'progress-signal', 'progress-path', 'scroll-horizontal', 'scroll-chapters'];
  await setContentPage(ids.map((id) => renderLoader({ type: id, brand: { text: 'ACME' }, value: 50, max: 100 }).html).join(''));
  assert.equal(await page.locator('.wavelo--brand-orbit .wavelo__brand-orbit').count(), 1);
  const orbit = await page.locator('.wavelo--brand-orbit').evaluate(root => {
    const track = root.querySelector('.wavelo__brand-orbit');
    const bead = track.querySelector('i');
    const animation = bead.getAnimations()[0];
    const sample = time => {
      animation.currentTime = time;
      const beadRect = bead.getBoundingClientRect();
      const trackRect = track.getBoundingClientRect();
      return {
        x: beadRect.left + beadRect.width / 2 - trackRect.left,
        y: beadRect.top + beadRect.height / 2 - trackRect.top,
        contained: beadRect.left + beadRect.width / 2 >= trackRect.left - 1 && beadRect.left + beadRect.width / 2 <= trackRect.right + 1 && beadRect.top + beadRect.height / 2 >= trackRect.top - 1 && beadRect.top + beadRect.height / 2 <= trackRect.bottom + 1
      };
    };
    const duration = animation.effect.getComputedTiming().duration;
    return {
      trackAnimation: getComputedStyle(track).animationName,
      trackOverflow: getComputedStyle(track).overflow,
      beadAnimation: getComputedStyle(bead).animationName,
      offsetPath: getComputedStyle(bead).offsetPath,
      start: sample(0),
      middle: sample(duration / 2)
    };
  });
  assert.equal(orbit.trackAnimation, 'none');
  assert.equal(orbit.trackOverflow, 'visible');
  assert.equal(orbit.beadAnimation, 'wavelo-brand-orbit');
  assert.match(orbit.offsetPath, /inset\(/);
  assert.ok(orbit.start.contained && orbit.middle.contained, 'the orbiting bead center leaves its stationary track');
  assert.notEqual(orbit.start.x, orbit.middle.x);
  assert.equal(await page.locator('.wavelo--brand-scan .wavelo__brand-scan').count(), 1);
  const aurora = await page.locator('.wavelo--brand-aurora .wavelo__brand-text').evaluate(element => ({ background: getComputedStyle(element).backgroundImage, animation: getComputedStyle(element).animationName }));
  assert.match(aurora.background, /linear-gradient/);
  assert.equal(aurora.animation, 'wavelo-brand-shimmer');
  assert.equal(await page.locator('.wavelo--progress-signal .wavelo__part').count(), 5);
  assert.equal(await page.locator('.wavelo--progress-path .wavelo__part').count(), 1);
  assert.equal(await page.locator('.wavelo--scroll-chapters .wavelo__part').count(), 3);

  for (const value of [0, 50, 100]) {
    await setContentPage(renderLoader({ type: 'progress-signal', value, max: 100 }).html + renderLoader({ type: 'progress-path', value, max: 100 }).html);
    const levels = await page.locator('.wavelo--progress-signal .wavelo__part').evaluateAll(parts => parts.map(part => Number.parseFloat(part.style.getPropertyValue('--wavelo-progress'))));
    assert.deepEqual(levels, Array.from({ length: 5 }, (_, index) => Math.max(0, Math.min(100, (value / 100 * 5 - index) * 100))));
    assert.equal(await page.locator('.wavelo--progress-path .wavelo__part').evaluate(part => part.style.strokeDashoffset), String(100 - value));
  }

  await setContentPage(renderLoader({ type: 'scroll-horizontal' }).html + renderLoader({ type: 'scroll-chapters' }).html);
  const timelines = await page.locator('.wavelo').evaluateAll(roots => roots.map(root => root.getAnimations({ subtree: true }).map(animation => animation.timeline?.constructor?.name)));
  assert.ok(timelines.every(names => names.includes('ScrollTimeline')), JSON.stringify(timelines));
});

test('brand progress handles zero, completion, updates and safe text in custom elements', async () => {
  await page.goto('about:blank');
  await setContentPage('<wavelo-loader type="brand-loader"></wavelo-loader>');
  await page.evaluate(() => window.Wavelo.defineWaveloElements());
  for (const value of [0, 25, 100]) {
    await page.locator('wavelo-loader').evaluate((el, value) => {
      el.setAttribute('brand', JSON.stringify({text:'ACME <img src=x>', animation:'none', indicator:'bar', showValue:true}));
      el.setAttribute('value', String(value));
    }, value);
    assert.equal(await page.locator('.wavelo').getAttribute('role'), 'progressbar');
    assert.equal(await page.locator('.wavelo').getAttribute('aria-valuenow'), String(value));
    assert.equal(await page.locator('.wavelo__brand-value').textContent(), `${value}%`);
    assert.equal(await page.locator('img').count(), 0);
    const scale = await page.locator('.wavelo__brand-indicator i').first().evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a);
    assert.equal(scale, value/100);
  }
  await page.locator('wavelo-loader').evaluate(el => { el.removeAttribute('value'); el.setAttribute('brand', JSON.stringify({text:'ACME',animation:'none',indicator:'ring'})); });
  assert.equal(await page.locator('.wavelo').getAttribute('role'), 'status');
  assert.equal(await page.locator('.wavelo__brand-indicator').evaluate(el=>getComputedStyle(el).animationName), 'wavelo-spin');
  await page.goto('about:blank');
});

test('spatial loaders retain readable silhouettes throughout their animation cycles', async () => {
  const ids = ['tesseract', 'mobius-band', 'torus-ring', 'magnetic-field'];
  for (const size of [40, 80]) {
    await setContentPage(ids.map(type => renderLoader({type, size} ).html).join(''));
    const results = await page.locator('.wavelo').evaluateAll(roots => roots.map(root => {
      const animations = root.getAnimations({subtree:true});
      const silhouettes = Array.from({length:24}, (_,i) => {
        for (const a of animations) { a.pause(); a.currentTime = Number(a.effect.getTiming().duration)*i/24; }
        const boxes = [...root.querySelectorAll('.wavelo__part')].map(p=>p.getBoundingClientRect());
        return {width:Math.max(...boxes.map(b=>b.right))-Math.min(...boxes.map(b=>b.left)),height:Math.max(...boxes.map(b=>b.bottom))-Math.min(...boxes.map(b=>b.top))};
      });
      return {id:root.className, silhouettes};
    }));
    for (const r of results) for (const b of r.silhouettes) {
      assert.ok(b.width >= size*.45 && b.height >= size*.35, JSON.stringify({size,...r,box:b}));
    }
    assert.equal(await page.locator('.wavelo--magnetic-field .wavelo__part').count(),8);
    const poleWidths = await page.locator('.wavelo--magnetic-field').evaluate(root => Array.from({length:24}, (_,i) => {
      for (const a of root.getAnimations({subtree:true})) {a.pause();a.currentTime=Number(a.effect.getTiming().duration)*i/24;}
      return [...root.querySelectorAll('.wavelo__part')].slice(0,2).map(p=>p.getBoundingClientRect().width);
    }).flat());
    assert.ok(poleWidths.every(width=>width>=size*.1), 'magnetic poles remain visible when the field turns side-on');
    assert.equal(await page.locator('.wavelo--torus-ring .wavelo__part').first().evaluate(e=>getComputedStyle(e).borderTopColor==='rgba(0, 0, 0, 0)'),false);
    assert.ok((await page.locator('.wavelo--tesseract path').evaluateAll(es=>es.map(e=>getComputedStyle(e).vectorEffect))).every(v=>v==='non-scaling-stroke'));
  }
});

test('audit regression: every indeterminate default animates, including newly added stateful designs', async () => {
  const determinate = new Set(['segmented-bar', 'progress-bar', 'progress-ring', 'progress-steps', 'progress-top', 'progress-battery', 'progress-half-ring', 'progress-count', 'progress-dots-fill', 'progress-label-inline', 'progress-multi-step', 'progress-upload-multi', 'progress-skill', 'progress-orbit-fill', 'progress-signal', 'progress-path']);
  await setContentPage(loaderRegistry.map(l => `<div data-design="${l.id}">${renderLoader({ type: l.id }).html}</div>`).join(''));
  const missing = await page.evaluate(() => [...document.querySelectorAll('[data-design]')].filter(w => !w.firstElementChild.getAnimations({ subtree: true }).some(a => a instanceof CSSAnimation)).map(w => w.dataset.design));
  assert.deepEqual(missing.filter(id => !determinate.has(id)), []);
});

test('new compositions preserve their named geometry and move through distinct phases', async () => {
  const counts = { 'lotus-bloom': 5, 'signal-beacon': 3, 'conveyor-belt': 3, 'zipper-flow': 8, 'book-pages': 3, 'pixel-weave': 9 };
  for (const theme of ['light', 'dark']) {
    await setContentPage(Object.keys(counts).map(id => `<section data-design="${id}">${renderLoader({ type: id, size: 64, theme }).html}</section>`).join(''));
    const results = await page.evaluate(() => [...document.querySelectorAll('[data-design]')].map(w => {
      const root = w.firstElementChild, parts = [...root.querySelectorAll('.wavelo__part')];
      const animations = root.getAnimations({ subtree: true });
      const phases = [0, 600, 1200].map(time => {
        for (const a of animations) { a.pause(); a.currentTime = time; }
        return parts.map(p => { const s = getComputedStyle(p); return `${s.transform}/${s.opacity}`; }).join('|');
      });
      const boxes = parts.map(p => p.getBoundingClientRect());
      return { id: w.dataset.design, count: parts.length, phases: new Set(phases).size,
        visibleBoxes: boxes.every(b => b.width > 0 && b.height > 0),
        layout: getComputedStyle(root).display, rootAnimation: getComputedStyle(root).animationName,
        before: getComputedStyle(root, '::before').content, after: getComputedStyle(root, '::after').content };
    }));
    for (const r of results) {
      assert.equal(r.count, counts[r.id], r.id);
      assert.ok(r.visibleBoxes && r.phases > 1, `${r.id} / ${theme}`);
      if (['pixel-weave', 'zipper-flow'].includes(r.id)) assert.equal(r.layout, 'grid');
      if (r.id === 'book-pages') { assert.equal(r.rootAnimation, 'none'); assert.equal(r.before, '""'); assert.equal(r.after, '""'); }
      if (r.id === 'signal-beacon') assert.equal(r.after, '""');
    }
  }
  await setContentPage(['pixel-weave', 'zipper-flow'].map(type => renderLoader({ type, inline: true }).html).join(''));
  assert.deepEqual(await page.locator('.wavelo').evaluateAll(nodes => nodes.map(n => getComputedStyle(n).display)), ['inline-grid', 'inline-grid']);
});

test('audit regression: pause and reduced motion reach every design and pseudo-element', async () => {
  for (const state of [undefined, 'loading', 'success', 'error', 'idle']) {
    for (const mode of ['paused', 'always', 'system']) {
      await page.emulateMedia({ reducedMotion: mode === 'system' ? 'reduce' : 'no-preference' });
      await setContentPage(loaderRegistry.map(l => `<div data-design="${l.id}">${renderLoader({ type: l.id, ...(state ? { 'data-wavelo-state': state } : {}), ...(mode === 'paused' ? { paused: true } : mode === 'always' ? { reducedMotion: 'always' } : {}) }).html}</div>`).join(''));
      const failures = await page.evaluate(mode => [...document.querySelectorAll('[data-design]')].flatMap(w => w.firstElementChild.getAnimations({ subtree: true }).filter(a => a instanceof CSSAnimation).flatMap(a => {
        const t = a.effect.getTiming();
        return (mode === 'paused' ? a.playState !== 'paused' : Number(t.duration) > .001 || t.iterations !== 1 || t.delay !== 0) ? [`${w.dataset.design}: ${a.animationName} ${a.effect.pseudoElement ?? ''}`] : [];
      })), mode);
      assert.deepEqual(failures, [], `${state ?? 'default'} / ${mode}`);
    }
  }
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

test('audit regression: repaired geometry retains depth, distinct layers and clear motion', async () => {
  const ids = ['cube', 'sphere-lattice', 'tesseract', 'voxel-cluster', 'mobius-band', 'eclipse-corona', 'spiral-galaxy', 'aurora-ribbon', 'circular', 'gradient-ring', 'monochrome', 'skeleton-code', 'skeleton-map', 'skeleton-chat', 'gooey-metaballs'];
  await setContentPage(ids.map(id => `<div data-design="${id}">${renderLoader({ type: id, size: 100, theme: 'dark' }).html}</div>`).join(''));
  const result = await page.evaluate(() => {
    const el = id => document.querySelector(`[data-design="${id}"] .wavelo`);
    const style = (id, pseudo) => getComputedStyle(el(id), pseudo);
    const parts = id => [...el(id).querySelectorAll('.wavelo__part')];
    const blobs = parts('gooey-metaballs');
    const distances = [];
    for (const time of [0, 400, 800]) {
      for (const a of el('gooey-metaballs').getAnimations({ subtree: true })) { a.pause(); a.currentTime = time; }
      const b = blobs.map(e => e.getBoundingClientRect());
      distances.push(Math.abs((b[0].left + b[0].width / 2) - (b[1].left + b[1].width / 2)));
    }
    return {
      isolation: ['cube', 'sphere-lattice', 'mobius-band', 'voxel-cluster'].map(id => style(id).isolation),
      hypercubePaths: el('tesseract').querySelectorAll('svg path').length,
      voxelFaces: el('voxel-cluster').querySelectorAll('.wavelo__face').length,
      bandSegments: parts('mobius-band').length,
      layerWidths: ['eclipse-corona', 'spiral-galaxy'].map(id => parseFloat(getComputedStyle(parts(id)[0]).width)),
      ribbonAnimation: style('aurora-ribbon').animationName,
      ribbonFill: getComputedStyle(parts('aurora-ribbon')[0]).backgroundColor,
      circularTrack: style('circular').borderTopColor,
      circularAccent: style('circular', '::before').borderTopColor,
      gradient: style('gradient-ring').backgroundImage,
      monochromeMask: style('monochrome').maskImage,
      codeNumber: getComputedStyle(parts('skeleton-code')[0], '::before').content,
      mapRoute: style('skeleton-map', '::after').maskImage,
      distances
    };
  });
  assert.deepEqual(result.isolation, ['auto', 'auto', 'auto', 'auto']);
  assert.equal(result.hypercubePaths, 3);
  assert.equal(result.voxelFaces, 24);
  assert.equal(result.bandSegments, 48);
  assert.ok(result.layerWidths[0] > 85 && result.layerWidths[1] > 25, JSON.stringify(result.layerWidths));
  assert.equal(result.ribbonAnimation, 'none');
  assert.equal(result.ribbonFill, 'rgba(0, 0, 0, 0)');
  assert.notEqual(result.circularTrack, result.circularAccent);
  assert.match(result.gradient, /conic-gradient/);
  assert.equal(result.monochromeMask, 'none');
  assert.match(result.codeNumber, /counter/);
  assert.notEqual(result.mapRoute, 'none');
  assert.ok(Math.max(...result.distances) > 45 && Math.min(...result.distances) < 5, JSON.stringify(result.distances));

  await setContentPage(renderLoader({ type: 'skeleton-chat' }).html);
  const overlap = await page.evaluate(() => {
    const root = document.querySelector('.wavelo');
    for (const a of root.getAnimations({ subtree: true })) { a.pause(); a.currentTime = 420; }
    const parts = [...root.children].map(el => el.getBoundingClientRect());
    return parts[1].bottom - parts[2].top;
  });
  assert.ok(overlap <= 0, `chat bubbles overlap by ${overlap}px`);
});

async function loadCases(cases, head) {
  const body = cases.map((item) => `<div data-case="${item.name}">${renderLoader(item.config).html}</div>`).join('');
  await setContentPage(body, head);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('[data-case]')].map((wrap) => {
      const root = wrap.querySelector('.wavelo');
      const target = [...wrap.querySelectorAll('*')].find((element) => getComputedStyle(element).animationName !== 'none') ?? root;
      const style = getComputedStyle(target);
      const live = document.getAnimations().find((animation) => animation.effect?.target === target);
      return {
        case: wrap.dataset.case,
        name: style.animationName,
        playState: style.animationPlayState,
        livePlayState: live ? live.playState : 'none',
        direction: style.animationDirection,
        duration: style.animationDuration,
        iterations: style.animationIterationCount
      };
    })
  );
  return new Map(rows.map((row) => [row.case, row]));
}

test('paused stops the animation on every kind of animating element', async () => {
  const rows = await loadCases([
    { name: 'ring', config: { type: 'ring', paused: true } },
    { name: 'dots', config: { type: 'three-dots', paused: true } },
    { name: 'bars', config: { type: 'equalizer', paused: true } },
    { name: 'skeleton', config: { type: 'skeleton-card', paused: true } },
    { name: 'orbit', config: { type: 'orbiting-dots', paused: true } },
    { name: 'running', config: { type: 'ring' } }
  ]);
  for (const name of ['ring', 'dots', 'bars', 'skeleton', 'orbit']) {
    assert.equal(rows.get(name).playState, 'paused', `${name} computed play-state`);
    assert.equal(rows.get(name).livePlayState, 'paused', `${name} live animation`);
  }
  assert.equal(rows.get('running').playState, 'running');
  assert.equal(rows.get('running').livePlayState, 'running');
});

test('reverse reverses the animation without disturbing structural counter-rotation', async () => {
  const rows = await loadCases([
    { name: 'ring', config: { type: 'ring', direction: 'reverse' } },
    { name: 'dots', config: { type: 'three-dots', direction: 'reverse' } },
    { name: 'bars', config: { type: 'equalizer', direction: 'reverse' } },
    { name: 'normal', config: { type: 'ring' } },
    { name: 'dual-ring', config: { type: 'dual-ring' } }
  ]);
  for (const name of ['ring', 'dots', 'bars']) assert.equal(rows.get(name).direction, 'reverse', name);
  assert.equal(rows.get('normal').direction, 'normal');
  const pseudo = await page.evaluate(() => {
    const element = document.querySelector('[data-case="dual-ring"] .wavelo');
    return getComputedStyle(element, '::after').animationDirection;
  });
  assert.equal(pseudo, 'reverse', 'dual-ring outer layer is authored to run the other way');
});

test('reducedMotion always reduces without an OS preference, and never overrides one', async () => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const rows = await loadCases([
    { name: 'auto', config: { type: 'ring', reducedMotion: 'auto' } },
    { name: 'always', config: { type: 'ring', reducedMotion: 'always' } },
    { name: 'never', config: { type: 'ring', reducedMotion: 'never' } },
    { name: 'dots', config: { type: 'three-dots', reducedMotion: 'always' } }
  ]);
  assert.equal(rows.get('auto').duration, '1s');
  assert.equal(rows.get('never').duration, '1s');
  assert.ok(Number.parseFloat(rows.get('always').duration) <= 0.001, `always: ${rows.get('always').duration}`);
  assert.equal(rows.get('always').iterations, '1');
  const inner = await page.evaluate(() => getComputedStyle(document.querySelector('[data-case="dots"] .wavelo__part')).animationDuration);
  assert.ok(Number.parseFloat(inner) <= 0.001, `inner part: ${inner}`);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await loadCases([
    { name: 'auto', config: { type: 'ring', reducedMotion: 'auto' } },
    { name: 'always', config: { type: 'ring', reducedMotion: 'always' } },
    { name: 'never', config: { type: 'ring', reducedMotion: 'never' } }
  ]);
  assert.ok(Number.parseFloat(reduced.get('auto').duration) <= 0.001);
  assert.ok(Number.parseFloat(reduced.get('always').duration) <= 0.001);
  assert.equal(reduced.get('never').duration, '1s', 'never must opt out of a system preference');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
});

test('theme selects the skeleton palette', async () => {
  const readPalette = async (config) => {
    await setContentPage(renderLoader({ type: 'skeleton-card', ...config }).html);
    return page.evaluate(() => getComputedStyle(document.querySelector('.wavelo__part')).backgroundImage);
  };
  const light = await readPalette({});
  assert.equal(light, await readPalette({ theme: 'light' }), 'the default theme must stay light');
  assert.match(light, /229, 231, 235/);
  const dark = await readPalette({ theme: 'dark' });
  assert.doesNotMatch(dark, /229, 231, 235/);
  assert.match(dark, /55, 65, 81/);

  await page.emulateMedia({ colorScheme: 'dark' });
  assert.match(await readPalette({ theme: 'system' }), /55, 65, 81/, 'system follows the preference');
  assert.equal(await readPalette({}), light, 'an unset theme must not react to the system preference');
  await page.emulateMedia({ colorScheme: 'light' });
});

test('a shared stylesheet slice is injected once per document, however many loaders use it', async () => {
  const hosts = Array.from({ length: 12 }, (_, index) => `<div id="host-${index}"></div>`).join('');
  await setContentPage(hosts, '');
  const counts = await page.evaluate(() => {
    const ids = ['three-dots', 'three-dots', 'fading-dots', 'multi-wave', 'three-dots', 'dot-matrix', 'staggered-dots', 'three-dots', 'skeleton-card', 'progress-bar', 'ring', 'ring'];
    ids.forEach((type, index) => {
      window.Wavelo.mountLoader(document.getElementById(`host-${index}`), { type, label: 'Loading' });
    });
    return {
      loaders: document.querySelectorAll('.wavelo').length,
      headSlices: document.querySelectorAll('head style[data-wavelo-style]').length,
      bodySlices: document.querySelectorAll('body style[data-wavelo-style]').length,
      totalCssBytes: [...document.querySelectorAll('style[data-wavelo-style]')].reduce((sum, element) => sum + element.textContent.length, 0)
    };
  });
  assert.equal(counts.loaders, 12);
  assert.equal(counts.bodySlices, 0, 'mountLoader must not leave a style element inside the host');
  // dots, wave, skeleton, progress, and ring slices join.
  assert.equal(counts.headSlices, 5, `expected five slices (dots, wave, skeleton, progress, ring), got ${counts.headSlices}`);
  assert.ok(counts.totalCssBytes < allStyles.length * 2, `injected CSS grew with the number of loaders: ${counts.totalCssBytes} bytes`);
});

test('the same slice requested twice adds no element', async () => {
  await setContentPage('<div id="one"></div><div id="two"></div>', '');
  const tags = await page.evaluate(() => {
    window.Wavelo.mountLoader(document.getElementById('one'), { type: 'ring', label: 'Loading' });
    window.Wavelo.mountLoader(document.getElementById('two'), { type: 'gradient-ring', label: 'Loading' });
    return document.querySelectorAll('style[data-wavelo-style]').length;
  });
  assert.equal(tags, 1, 'ring and gradient-ring share the ring slice');
});

test('a design keeps its own fill, display and duration when another kind shares the page', async () => {
  // Every slice carries the base, so two render kinds on one page means two copies of
  // it, and the second lands *after* the first kind's rules. The base also sets
  // `background`, `display` and `animation-duration`, so at equal specificity a design
  // would lose all three to a later sibling's copy: the hourglass rendered hollow and
  // on the wrong clock. The defaults sit at zero specificity to keep that impossible.
  const hosts = Array.from({ length: 6 }, (_, index) => `<div id="host-${index}"></div>`).join('');
  await setContentPage(hosts, '');
  const measured = await page.evaluate(() => {
    const types = ['sand-timer', 'ring', 'three-dots', 'constellation', 'metronome', 'progress-bar'];
    types.forEach((type, index) => { window.Wavelo.mountLoader(document.getElementById(`host-${index}`), { type }); });
    const pick = (type) => {
      const element = [...document.querySelectorAll('.wavelo')].find((node) => node.classList.contains(`wavelo--${type}`));
      const style = getComputedStyle(element);
      return { background: style.backgroundColor, display: style.display, duration: style.animationDuration, width: style.width };
    };
    return { hourglass: pick('sand-timer'), stars: pick('constellation'), arm: pick('metronome') };
  });
  assert.notEqual(measured.hourglass.background, 'rgba(0, 0, 0, 0)', 'the glass keeps its own tint instead of the later base copy of a transparent background');
  assert.equal(measured.hourglass.duration, '6s', 'the hourglass drains over six times the configured duration');
  assert.equal(measured.stars.display, 'block', 'constellation positions its own parts');
  assert.equal(measured.arm.duration, '1.2s', 'the metronome swings on its own clock');
  assert.notEqual(measured.arm.width, '40px', 'the arm is narrower than the box it swings in');
});

test('a design renders the same with only the stylesheet slice its entry point ships', async () => {
  const properties = ['animationName', 'animationDuration', 'animationTimingFunction', 'animationDelay', 'animationTimeline', 'width', 'height', 'borderRadius', 'borderTopWidth', 'borderRightColor', 'backgroundImage', 'transform', 'opacity', 'display', 'position', 'gap'];
  // A view-timeline design takes its fill from where the element sits in the
  // viewport, which is not the same thing on a page of 83 designs and a page of
  // one. What this test claims is that the shipped slice carries the same rules, so
  // the properties a timeline drives are left out for those designs while the
  // bindings that produce them - including which timeline is named - are compared.
  const positionDriven = { 'progress-scroll': ['width'], 'progress-view': ['width', 'transform'], 'scroll-horizontal': ['transform'], 'scroll-chapters': ['transform'] };
  const script = `(() => {
    // A scroll-driven animation reads its progress from its timeline, and
    // assigning it a numeric currentTime throws; pausing holds it where it is.
    for (const animation of document.getAnimations()) { animation.pause(); if (animation.timeline === document.timeline) animation.currentTime = 0; }
    const shape = (wrap) => {
      const root = wrap.querySelector('.wavelo');
      const skip = ${JSON.stringify(positionDriven)}[wrap.dataset.design] ?? [];
      const list = ${JSON.stringify(properties)}.filter((property) => !skip.includes(property));
      const read = (element) => list.map((property) => getComputedStyle(element)[property]).join('|');
      return { root: read(root), parts: [...root.querySelectorAll('.wavelo__part')].map(read).join('||') };
    };
    return [...document.querySelectorAll('[data-design]')].map(shape);
  })()`;

  await setContentPage(loaderRegistry.map((loader) => `<div data-design="${loader.id}">${renderLoader({ type: loader.id, label: loader.name }).html}</div>`).join(''));
  const shared = await page.evaluate(script);
  const byDesign = new Map(loaderRegistry.map((loader, index) => [loader.id, shared[index]]));

  for (const loader of loaderRegistry) {
    const result = renderLoader({ type: loader.id, label: loader.name });
    await page.setContent(`<!doctype html><html><head><style>${result.css}</style></head><body><div data-design="${loader.id}">${result.html}</div></body></html>`);
    const [isolated] = await page.evaluate(script);
    assert.deepEqual(isolated, byDesign.get(loader.id), `${loader.id} renders differently from its own slice alone`);
  }
});

test('the custom element renders from attributes and re-renders on change', async () => {
  await setContentPage('<wavelo-loader id="element" type="ring" label="Loading data"></wavelo-loader>', '');
  const first = await page.evaluate(() => {
    window.Wavelo.defineWaveloElements();
    const element = document.getElementById('element');
    window.Wavelo.defineWaveloElements();
    return {
      markup: element.innerHTML,
      slices: document.querySelectorAll('style[data-wavelo-style]').length,
      registered: customElements.get('wavelo-loader') === window.Wavelo.WaveloLoaderElement
    };
  });
  assert.match(first.markup, /class="wavelo wavelo--ring wavelo--ring"/);
  assert.match(first.markup, /aria-label="Loading data"/);
  assert.equal(first.registered, true, 'defining twice must not throw or re-register');

  const updated = await page.evaluate(async () => {
    const element = document.getElementById('element');
    element.setAttribute('type', 'progress-bar');
    element.setAttribute('value', '30');
    element.setAttribute('max', '60');
    element.setAttribute('paused', '');
    await new Promise((resolveFrame) => requestAnimationFrame(resolveFrame));
    const style = getComputedStyle(element.querySelector('.wavelo'));
    return {
      markup: element.innerHTML,
      role: element.querySelector('.wavelo').getAttribute('role'),
      playState: style.animationPlayState,
      slices: document.querySelectorAll('style[data-wavelo-style]').length
    };
  });
  assert.match(updated.markup, /aria-valuenow="30"/);
  assert.match(updated.markup, /wavelo--progress-bar/);
  assert.equal(updated.role, 'progressbar');
  assert.equal(updated.playState, 'paused');
  assert.equal(updated.slices, 2, 'the progress slice joins the ring slice without duplicating it');
});

test('data attributes survive the browser round trip', async () => {
  await setContentPage(renderLoader({ type: 'ring', label: 'Loading', 'data-testid': 'probe', 'data-analytics': 'section "a"' }).html);
  const attrs = await page.evaluate(() => {
    const element = document.querySelector('.wavelo');
    return { testid: element.getAttribute('data-testid'), analytics: element.getAttribute('data-analytics'), nestedScripts: element.querySelectorAll('script').length };
  });
  assert.deepEqual(attrs, { testid: 'probe', analytics: 'section "a"', nestedScripts: 0 });
});

test('every determinate design reflects its value in the browser', async () => {
  const ids = loaderRegistry.filter((loader) => loader.kind === 'progress').map((loader) => loader.id);
  const values = [0, 50, 100];
  const body = ids
    .flatMap((id) => values.map((value) => `<div data-key="${id}@${value}">${renderLoader({ type: id, value, max: 100, label: 'Working', valueText: `${value}% done` }).html}</div>`))
    .join('');
  await setContentPage(body);

  const rows = await page.evaluate(() => {
    const viewport = window.innerWidth;
    return [...document.querySelectorAll('[data-key]')].map((wrap) => {
      const root = wrap.querySelector('.wavelo');
      const parts = [...root.querySelectorAll('.wavelo__part')];
      const rootStyle = getComputedStyle(root);
      const rect = root.getBoundingClientRect();
      const animated = parts.find((part) => getComputedStyle(part).animationName !== 'none') ?? root;
      const live = document.getAnimations().find((animation) => animation.effect?.target === animated);
      return {
        key: wrap.dataset.key,
        role: root.getAttribute('role'),
        valuenow: root.getAttribute('aria-valuenow'),
        position: rootStyle.position,
        rootWidth: rect.width,
        rootHeight: rect.height,
        viewport,
        backgroundImage: rootStyle.backgroundImage,
        partCount: parts.length,
        partWidth: parts.length ? parts[0].getBoundingClientRect().width : 0,
        partWidths: parts.map((part) => part.getBoundingClientRect().width),
        partAfterWidths: parts.map((part) => Number.parseFloat(getComputedStyle(part, '::after').width)),
        partHeight: parts.length ? parts[0].getBoundingClientRect().height : 0,
        counterReset: rootStyle.counterReset,
        afterContent: getComputedStyle(root, '::after').content,
        filled: parts.filter((part) => part.dataset.waveloStep === 'filled').length,
        animation: getComputedStyle(animated).animationName,
        playState: live ? live.playState : 'none'
      };
    });
  });
  const at = (id, value) => rows.find((row) => row.key === `${id}@${value}`);

  for (const id of ids) {
    for (const value of values) {
      const row = at(id, value);
      assert.equal(row.role, 'progressbar', `${id}@${value} role`);
      assert.equal(row.valuenow, String(value), `${id}@${value} aria-valuenow`);
    }
  }

  // The ring must be a circle: a rectangular conic gradient reads as a pie, not a ring.
  for (const value of values) {
    const row = at('progress-ring', value);
    assert.equal(row.rootWidth, row.rootHeight, `progress-ring@${value} is ${row.rootWidth}x${row.rootHeight}, not square`);
    assert.ok(row.backgroundImage.includes('conic-gradient'), `progress-ring@${value} has no conic fill`);
    assert.ok(row.backgroundImage.includes(`${value}%`), `progress-ring@${value} fill does not match the value: ${row.backgroundImage}`);
  }

  // Steps are discrete: the number of filled steps must follow the value.
  const expectedFilled = { 0: 0, 50: 3, 100: 5 };
  for (const value of values) {
    const row = at('progress-steps', value);
    assert.equal(row.partCount, 5, 'progress-steps must render five steps');
    assert.equal(row.filled, expectedFilled[value], `progress-steps@${value} filled ${row.filled} of 5`);
  }

  // Bar-shaped designs must fill in proportion to the value, not saturate early.
  for (const id of ['progress-bar', 'segmented-bar', 'progress-upload', 'page-transition']) {
    const widths = values.map((value) => at(id, value).partWidth);
    const track = at(id, 100).partWidth;
    assert.ok(widths[0] < widths[1] && widths[1] < widths[2], `${id} fill is not monotonic in value: ${widths}`);
    assert.ok(Math.abs(widths[1] - track / 2) <= 1, `${id} at 50 fills ${widths[1]}px of a ${track}px track`);
    assert.ok(Math.abs(widths[2] - track) <= 1, `${id} at 100 fills ${widths[2]}px of a ${track}px track`);
  }

  // Two designs carry motion to signal activity, and both must actually run.
  assert.equal(at('progress-upload', 50).animation, 'wavelo-upload');
  assert.equal(at('page-transition', 50).animation, 'wavelo-transition');
  for (const id of ['progress-upload', 'page-transition']) {
    assert.equal(at(id, 50).playState, 'running', `${id} animation is not running`);
  }

  // The top-of-page bar is fixed and spans the viewport, by design.
  const top = at('progress-top', 50);
  assert.equal(top.position, 'fixed');
  assert.equal(top.rootWidth, top.viewport, 'progress-top must span the viewport');
  assert.ok(Math.abs(top.partWidth - top.viewport / 2) <= 1, `progress-top at 50 fills ${top.partWidth}px of ${top.viewport}px`);

  // The tranche. Every one of these is exempt from "must be animating" in the visual
  // audit, because a level that reports 40% should sit still — so the level itself is
  // what has to be measured here, or the exemption would be a free pass.
  for (const id of ['progress-battery', 'progress-skill', 'progress-label-inline', 'progress-count']) {
    const widths = values.map((value) => at(id, value).partWidth);
    const track = at(id, 100).partWidth;
    assert.ok(widths[0] < widths[1] && widths[1] < widths[2], `${id} level is not monotonic in value: ${widths}`);
    assert.ok(Math.abs(widths[1] - track / 2) <= 1, `${id} at 50 fills ${widths[1]}px of a ${track}px track`);
  }
  // A liquid level is a height rather than a width.
  const heights = values.map((value) => at('progress-wave-fill', value).partHeight);
  assert.ok(heights[0] < heights[1] && heights[1] < heights[2], `wave fill is not monotonic: ${heights}`);
  // A gauge sweeps half a turn, so the stop is half the value.
  for (const value of values) {
    const halfImage = at('progress-half-ring', value).backgroundImage;
    assert.ok(halfImage.includes('conic-gradient'), `progress-half-ring@${value} has no conic fill`);
    assert.ok(halfImage.includes(`${value / 2}%`), `progress-half-ring@${value} does not sweep ${value / 2}% of a turn: ${halfImage}`);
  }
  // Discrete units, counted.
  const discrete = {
    'progress-dots-fill': { 0: 0, 50: 3, 100: 5 },
    'progress-multi-step': { 0: 0, 50: 3, 100: 5 },
    'progress-orbit-fill': { 0: 0, 50: 3, 100: 6 }
  };
  for (const [id, expected] of Object.entries(discrete)) {
    for (const value of values) {
      assert.equal(at(id, value).filled, expected[value], `${id}@${value} filled ${at(id, value).filled}`);
    }
  }
  // A queue divides one value: at half of three files, one is done, one is half, one waits.
  const queue = at('progress-upload-multi', 50).partAfterWidths;
  assert.ok(Math.abs(queue[1] - queue[0] / 2) <= 1, `the second file at 50% of a queue is ${queue[1]}px against ${queue[0]}px`);
  assert.equal(queue[2], 0, 'a file the value has not reached must be empty');
  // The counted bar prints the percentage; the labelled bar prints the caller's text.
  for (const value of values) {
    assert.match(at('progress-count', value).counterReset, new RegExp(`wavelo-count ${value}$`), `counter at ${value}: ${at('progress-count', value).counterReset}`);
  }
  assert.match(at('progress-label-inline', 50).afterContent, /50% done/, 'the printed label is not the value text');
});

test('the scroll-driven bar follows the document scroll position without JavaScript', async () => {
  // The second bar sits inside an `overflow: hidden` wrapper, which is itself a
  // scroll container: a `scroll(nearest)` timeline would bind to it, find nothing
  // to scroll and go inactive. `scroll(root block)` must keep tracking the page.
  const markup = renderLoader({ type: 'progress-scroll', label: 'Reading progress' }).html;
  const body =
    `<div id="bar">${markup}</div>` +
    `<div id="boxed" style="height:6rem;display:grid;place-items:center;overflow:hidden">${markup}</div>` +
    '<div style="height:3000px"></div>';
  await setContentPage(body);
  const settle = () => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const read = () =>
    page.evaluate(() => {
      const probe = (id) => {
        const root = document.querySelector(`#${id} .wavelo`);
        const part = root.querySelector('.wavelo__part');
        const animation = document.getAnimations().find((entry) => entry.effect?.target === part);
        return {
          track: root.getBoundingClientRect().width,
          fill: part.getBoundingClientRect().width,
          timeline: getComputedStyle(part).animationTimeline,
          clockDriven: animation ? animation.timeline === document.timeline : null,
          progress: animation ? String(animation.currentTime) : 'none',
          role: root.getAttribute('role'),
          valuenow: root.getAttribute('aria-valuenow')
        };
      };
      return { bar: probe('bar'), boxed: probe('boxed') };
    });

  const rows = [];
  for (const fraction of [0, 0.5, 1]) {
    await page.evaluate((value) => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      window.scrollTo(0, Math.round(value * max));
    }, fraction);
    await settle();
    rows.push(await read());
  }

  for (const placement of ['bar', 'boxed']) {
    const [top, middle, bottom] = rows.map((row) => row[placement]);
    assert.match(top.timeline, /^scroll\(/, `${placement}: the fill must be bound to a scroll timeline`);
    assert.equal(top.clockDriven, false, `${placement}: the fill must not run on the document clock`);
    assert.ok(top.fill <= 0.5, `${placement}: an unread page shows ${top.fill}px of progress`);
    assert.ok(Math.abs(middle.fill - middle.track / 2) <= 1, `${placement}: halfway down the page fills ${middle.fill}px of a ${middle.track}px track`);
    assert.ok(Math.abs(bottom.fill - bottom.track) <= 1, `${placement}: the end of the page fills ${bottom.fill}px of a ${bottom.track}px track`);
    assert.equal(bottom.progress, '100%', `${placement}: the timeline reports the end of the scroll range`);
  }
  // The percentage lives in the browser, not in JavaScript, so the markup must
  // not invent one: with no `value` the element stays a status rather than a
  // progressbar carrying a fabricated aria-valuenow.
  assert.equal(rows[0].bar.role, 'status');
  assert.equal(rows[0].bar.valuenow, null);
});

test('where scroll and view timelines are unsupported the same keyframes sweep on the clock', async () => {
  const cases = [
    { type: 'progress-scroll', selector: '#bar .wavelo__part', frame: 'wavelo-scroll-fill' },
    { type: 'progress-view', selector: '#bar .wavelo__part', frame: 'wavelo-view-fill' },
    { type: 'scroll-horizontal', selector: '#bar .wavelo__part', frame: 'wavelo-view-fill' },
    { type: 'scroll-chapters', selector: '#bar .wavelo__part i', frame: 'wavelo-chapter-fill' }
  ];
  for (const testCase of cases) {
    const result = renderLoader({ type: testCase.type, label: 'Reading progress' });
    // The fallback is what a browser without `animation-timeline` sees: the same
    // slice with the progressive-enhancement blocks removed.
    const fallback = result.css.replace(/@supports \(animation-timeline:[^{]*\)\{[\s\S]*?\}\s*\}/g, '');
    assert.ok(fallback.length < result.css.length, `${testCase.type} declares no timeline enhancement to fall back from`);
    assert.ok(!fallback.includes('animation-timeline'), `${testCase.type} still binds a timeline outside @supports`);
    assert.ok(fallback.includes(`@keyframes ${testCase.frame}`), `${testCase.type} lost its keyframes`);

    await setContentPage(`<div id="bar">${result.html}</div>`, `<style>${fallback}</style>`);
    const sample = () =>
      page.evaluate((selector) => {
        const element = document.querySelector(selector);
        const animation = document.getAnimations().find((entry) => entry.effect?.target === element);
        return { name: getComputedStyle(element).animationName, clockDriven: animation?.timeline === document.timeline, time: Number(animation?.currentTime) };
      }, testCase.selector);
    const first = await sample();
    await page.waitForTimeout(250);
    const second = await sample();

    assert.equal(first.name, testCase.frame, `${testCase.type} fallback animation`);
    assert.equal(first.clockDriven, true, `${testCase.type} must run on the document clock without a timeline`);
    assert.ok(second.time > first.time, `${testCase.type} fallback sweep did not advance: ${first.time} -> ${second.time}`);
  }
});

test('the gallery keeps its top-of-page bar inside the preview card', async () => {
  const galleryHtml = await readFile(resolve('apps/docs/dist/index.html'), 'utf8');
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end(galleryHtml);
  });
  await new Promise((resolveListen) => server.listen(0, resolveListen));
  const galleryPage = await browser.newPage();
  await galleryPage.goto(`http://127.0.0.1:${server.address().port}`);
  const contained = await galleryPage.evaluate(() => {
    const element = document.querySelector('.preview .wavelo--progress-top');
    if (!element) return { found: false };
    const preview = element.closest('.preview').getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    return {
      found: true,
      position: getComputedStyle(element).position,
      inside: rect.top >= preview.top - 1 && rect.bottom <= preview.bottom + 1 && rect.left >= preview.left - 1 && rect.right <= preview.right + 1
    };
  });
  assert.equal(contained.found, true, 'the gallery has no progress-top preview');
  assert.equal(contained.position, 'relative', 'the gallery must contain the fixed bar in its preview');
  assert.equal(contained.inside, true, 'progress-top escaped its preview card');
  await galleryPage.close();
  server.close();
});

test('the default palette, gradients and overlay scrim actually paint', async () => {
  const body = [
    ['ring', { type: 'ring', label: 'Loading' }],
    ['gradient-ring', { type: 'gradient-ring', label: 'Loading' }],
    ['overlay', { type: 'overlay', label: 'Loading' }],
    ['explicit', { type: 'ring', color: '#123456', label: 'Loading' }]
  ]
    .map(([key, config]) => `<div class="case" data-key="${key}">${renderLoader(config).html}</div>`)
    .join('');
  await page.setContent(
    `<!doctype html><html><head><style>${allStyles}</style></head><body><div data-key="inherited" style="--wavelo-color:#00ff00">${renderLoader({ type: 'ring', label: 'Loading' }).html}</div>${body}</body></html>`
  );
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('[data-key]')].map((wrap) => {
      const style = getComputedStyle(wrap.querySelector('.wavelo'));
      return { key: wrap.dataset.key, color: style.color, borderImage: style.borderImageSource, background: style.backgroundColor, backgroundImage: style.backgroundImage, mask: `${style.maskImage} ${style.webkitMaskImage}` };
    })
  );
  const at = (key) => rows.find((row) => row.key === key);

  assert.equal(at('ring').color, 'rgb(99, 102, 241)', 'the documented default colour must paint without configuration');
  assert.equal(at('explicit').color, 'rgb(18, 52, 86)', 'an explicit colour must win');
  assert.equal(at('inherited').color, 'rgb(0, 255, 0)', 'a page-level --wavelo-color must still override the default');
  assert.match(at('gradient-ring').backgroundImage, /conic-gradient/, 'gradient-ring must paint a gradient by default');
  assert.match(at('gradient-ring').mask, /radial-gradient/, 'and carve it into a ring, because border-image ignores border-radius');
  assert.notEqual(at('overlay').background, 'rgba(0, 0, 0, 0)', 'the section overlay must have a scrim');
});

test('every design paints something visible', async () => {
  // The head is built the way `ensureStyles` builds one: each render kind contributes
  // its own slice, and every slice carries its own copy of the base. A page's slice
  // order is its first-use order, so the same catalog can be styled more than one way,
  // and this checks both. It is a permissive test — a design counts as painting if any
  // of its root, parts or pseudos paints — so it is the targeted test above that pins
  // which of them must.
  const slices = [];
  const injected = new Set();
  const markup = loaderRegistry
    .map((loader) => {
      const result = renderLoader({ type: loader.id, label: loader.name });
      if (!injected.has(result.styleKey)) {
        injected.add(result.styleKey);
        slices.push(result.css);
      }
      return `<div data-design="${loader.id}">${result.html}</div>`;
    })
    .join('');
  for (const set of [slices, [...slices].reverse()]) {
    await setContentPage(markup, set.map((css) => `<style>${css}</style>`).join(''));
    const invisible = await page.evaluate(paintReport);
    assert.deepEqual(invisible, [], `these designs render nothing visible: ${invisible.join(', ')}`);
  }
});

test('no design has parts stacked on one another or squeezed out of round', async () => {
  // Four designs rendered a single blob for exactly one reason: a keyframe that animates
  // `transform` replaces the static transform that placed the part, so parts authored at
  // four angles or six heights arrived on top of one another. A computed-style signature
  // still differed, and the parts were still there in the DOM, so nothing else noticed.
  // Concentric rings legitimately share a centre, so a hit means same position *and* same
  // size.
  const markup = loaderRegistry
    .map((loader) => `<div data-design="${loader.id}">${renderLoader({ type: loader.id }).html}</div>`)
    .join('');
  await setContentPage(markup);
  for (const phase of [0, 0.25, 0.5, 0.75]) {
    const stacked = await page.evaluate((p) => {
      const out = [];
      for (const wrap of document.querySelectorAll('[data-design]')) {
        const parts = [...wrap.querySelectorAll('.wavelo__part')];
        if (parts.length < 3) continue;
        for (const animation of document.getAnimations()) {
          try {
            const duration = animation.effect?.getTiming?.().duration;
            if (typeof duration !== 'number') continue;
            animation.pause();
            animation.currentTime = p * duration;
          } catch {
            // scroll- and view-driven timelines reject absolute time; none of them is
            // what this scan is about.
          }
        }
        const boxes = parts.map((part) => part.getBoundingClientRect());
        const transforms = parts.map((part) => getComputedStyle(part).transform);
        // A part rounded by border-radius:50% is only a dot if its box is square. These
        // are flex items, so any row whose parts overflow the loader gets squeezed
        // sideways and draws an ellipse while still being called a dot.
        for (const [index, box] of boxes.entries()) {
          const shape = getComputedStyle(parts[index]);
          const round = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'].every(key => shape[key] === '50%');
          // Bordered loops are not dots, and projecting a circle in 3D naturally
          // changes its screen bounds. Inspect the filled dot's layout dimensions.
          if (round && Number.parseFloat(shape.borderTopWidth) === 0 && box.width > 1 && Math.abs(Number.parseFloat(shape.width) / Number.parseFloat(shape.height) - 1) > 0.06)
            out.push(`${wrap.dataset.design} part ${index + 1} is ${box.width.toFixed(1)}x${box.height.toFixed(1)}`);
        }
        // A stack is a shared box *and* a shared transform: an ellipse authored at 60° and one
        // at 120° fill the same axis-aligned box while being plainly different drawings, and
        // the bug this scan exists for — a keyframe replacing the transform that placed each
        // part — collapses the matrix as well as the box.
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++)
            if (Math.hypot(boxes[i].x - boxes[j].x, boxes[i].y - boxes[j].y) < 0.6 && Math.abs(boxes[i].width - boxes[j].width) < 0.6 && transforms[i] === transforms[j])
              out.push(`${wrap.dataset.design} parts ${i + 1} and ${j + 1} at ${p * 100}%`);
      }
      return out;
    }, phase);
    assert.deepEqual(stacked, [], `parts stacked on top of each other: ${stacked.join('; ')}`);
  }
});

function paintReport() {
  const paints = (element) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    if (rect.width < 0.5 || rect.height < 0.5) return false;
    const filled =
      style.backgroundImage !== 'none' ||
      !['rgba(0, 0, 0, 0)', 'transparent'].includes(style.backgroundColor) ||
      // SVG designs paint through `fill`, not background or border.
      !['', 'none', 'rgba(0, 0, 0, 0)', 'transparent'].includes(style.fill);
    const bordered = parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none' && !['rgba(0, 0, 0, 0)', 'transparent'].includes(style.borderTopColor);
    return filled || bordered;
  };
  const pseudoPaints = (element, which) => {
    const style = getComputedStyle(element, which);
    if (style.content === 'none') return false;
    return parseFloat(style.borderTopWidth) > 0 || style.backgroundImage !== 'none' || !['rgba(0, 0, 0, 0)', 'transparent'].includes(style.backgroundColor);
  };
  return [...document.querySelectorAll('[data-design]')]
    .filter((wrap) => {
      const root = wrap.querySelector('.wavelo');
      const parts = [...root.querySelectorAll('.wavelo__part')];
      return !(paints(root) || parts.some(paints) || pseudoPaints(root, '::before') || pseudoPaints(root, '::after'));
    })
    .map((wrap) => wrap.dataset.design);
}

test('each design renders what its name says', async () => {
  const body = [
    'ring', 'circular', 'segmented-ring', 'monochrome', 'gradient-ring', 'multi-arc', 'dual-ring', 'ripple-dot', 'three-dots',
    'dot-matrix', 'alternating-dots', 'grid-pulse', 'expanding-dot', 'pulsing-dots', 'background-operation',
    'equalizer', 'rotating-square', 'morphing-shapes', 'svg-star',
    'typing-dots', 'neural-grid', 'thinking-glow', 'stream-cursor', 'token-stream', 'ai-shimmer',
    'skeleton-inbox', 'skeleton-chat', 'skeleton-code', 'skeleton-metric',
    'comet-orbit', 'neon-ring', 'liquid-blob', 'trip-orbit', 'ellipse',
    'progress-battery', 'progress-half-ring', 'progress-wave-fill', 'progress-count', 'progress-dots-fill',
    'progress-multi-step', 'progress-upload-multi', 'progress-ai-generate',
    'progress-skill', 'progress-orbit-fill',
    'rubber-band', 'snake', 'clock-spinner', 'radar', 'sand-timer', 'eye-blink', 'metronome',
    'magnetic-dots', 'pendulum', 'constellation', 'bubble-rise', 'fireflies', 'solar-system',
    'orbiting-dots',
    'piano-keys', 'fire-rise', 'heartbeat', 'breathing',
    'dot-wave'
  ]
    .map((id) => `<div data-case="${id}">${renderLoader({ type: id, label: id }).html}</div>`)
    .join('');
  // The label design only has something to print when the caller supplies the text, so
  // it is rendered a second way here rather than changing the configuration every other
  // design is rendered with.
  const labelled = `<div data-case="labelled">${renderLoader({ type: 'progress-label-inline', value: 60, max: 100, label: 'Uploading', valueText: '60% done' }).html}</div>`;
  await setContentPage(`${body}${labelled}`);

  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('[data-case]')].map((wrap) => {
      const root = wrap.querySelector('.wavelo');
      const style = getComputedStyle(root);
      const parts = [...root.querySelectorAll('.wavelo__part')];
      // A side only counts when it is actually drawn: an element with no border
      // still reports currentColor, which is not a visible side.
      const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((side) => {
        const width = Number.parseFloat(style[`border${side}Width`]);
        return width > 0 && style[`border${side}Style`] !== 'none' && style[`border${side}Color`] !== 'rgba(0, 0, 0, 0)';
      });
      const partStyle = parts.length ? getComputedStyle(parts[0]) : null;
      const pseudo = (which) => {
        const s = getComputedStyle(root, which);
        return s.content === 'none' ? null : { inset: s.inset, animation: s.animationName, direction: s.animationDirection, background: s.backgroundImage + s.backgroundColor, border: s.borderTopWidth, mask: `${s.maskImage} ${s.webkitMaskImage}`, content: s.content, duration: s.animationDuration, clip: s.clipPath };
      };
      return {
        id: wrap.dataset.case,
        parts: parts.length,
        svg: root.querySelectorAll('svg').length,
        synapses: root.querySelectorAll('.wavelo__synapse').length,
        planeTransform: root.querySelector('.wavelo__plane') ? getComputedStyle(root.querySelector('.wavelo__plane')).transform : '-',
        perspective: style.perspective,
        sides: sides.length,
        sideNames: sides.join(''),
        borderWidth: style.borderTopWidth,
        borderStyle: style.borderTopStyle,
        radius: style.borderRadius,
        borderImage: style.borderImageSource,
        backgroundImage: style.backgroundImage,
        backgroundColor: style.backgroundColor,
        gridColumns: style.gridTemplateColumns,
        animation: style.animationName,
        clipPath: style.clipPath,
        mask: `${style.maskImage} ${style.webkitMaskImage}`,
        partBackground: parts.length ? getComputedStyle(parts[0]).backgroundImage : 'none',
        partFill: parts.length ? getComputedStyle(parts[0]).fill : '-',
        partRadius: partStyle ? partStyle.borderRadius : '-',
        partBorderWidth: partStyle ? partStyle.borderTopWidth : '-',
        partRightColor: partStyle ? partStyle.borderRightColor : '-',
        counterReset: style.counterReset,
        partCounter: partStyle ? partStyle.counterIncrement : '-',
        partAfterContent: partStyle ? getComputedStyle(parts[0], '::after').content : '-',
        partAfterAnimation: partStyle ? getComputedStyle(parts[0], '::after').animationName : '-',
        partTransforms: parts.map((part) => getComputedStyle(part).transform),
        partDurations: parts.map((part) => getComputedStyle(part).animationDuration),
        partHeights: parts.map((part) => getComputedStyle(part).height),
        boxWidth: style.width,
        boxHeight: style.height,
        partDelays: parts.map((part) => getComputedStyle(part).animationDelay),
        partAnimations: [...new Set(parts.map((part) => getComputedStyle(part).animationName))],
        before: pseudo('::before'),
        after: pseudo('::after')
      };
    })
  );
  const at = (id) => rows.find((row) => row.id === id);

  assert.equal(at('ring').borderWidth, '3px');

  // Arc length is the number of visible border sides.
  assert.equal(at('circular').sides, 4, 'circular must be a closed border');
  assert.ok(at('circular').before, 'circular must carry its sweeping accent arc');
  assert.equal(at('circular').before.animation, 'wavelo-spin');

  assert.equal(at('segmented-ring').borderStyle, 'dashed');
  assert.equal(at('segmented-ring').sides, 4, 'a segmented ring is a complete dashed circle');
  assert.match(at('monochrome').backgroundImage, /conic-gradient/, 'monochrome must be a half-filled disc');
  assert.match(at('gradient-ring').backgroundImage ?? '', /conic-gradient/);

  // Layered arcs: the element plus both pseudo-elements, at three insets.
  const multi = at('multi-arc');
  assert.ok(multi.before && multi.after, 'multi-arc must layer three arcs');
  assert.notEqual(multi.before.inset, multi.after.inset);
  assert.equal(at('dual-ring').sides, 0, 'dual-ring is built from its two pseudo arcs');

  // A ripple from a dot: solid centre plus an expanding ring.
  const ripple = at('ripple-dot');
  assert.equal(ripple.before.animation, 'wavelo-pulse');
  assert.match(ripple.before.background, /rgb/, 'the centre dot must be filled');
  assert.equal(ripple.after.animation, 'wavelo-ripple');

  // Counts promised by the names.
  assert.equal(at('three-dots').parts, 3);
  assert.equal(at('dot-matrix').parts, 9);
  assert.deepEqual(at('dot-matrix').partAnimations, ['wavelo-dot-node']);
  assert.equal(at('dot-matrix').partAfterAnimation, 'wavelo-dot-ripple');
  assert.equal(at('alternating-dots').parts, 5);
  assert.equal(new Set(at('alternating-dots').partAnimations).size, 2, 'odd and even groups move in counter-phase');
  assert.equal(at('grid-pulse').parts, 4);
  assert.equal(at('expanding-dot').parts, 1);

  // Matrix and grid must actually be grids, not a row of dots.
  assert.equal(at('dot-matrix').gridColumns.split(' ').length, 3, 'dot-matrix must be three columns');
  assert.equal(at('grid-pulse').gridColumns.split(' ').length, 2, 'grid-pulse must be two columns');

  // "Sequential pulse" must be staggered; the generic background indicator is not.
  assert.equal(new Set(at('pulsing-dots').partDelays).size, 3, 'pulsing-dots must stagger its three parts');
  assert.equal(new Set(at('background-operation').partDelays).size, 1, 'background-operation pulses in unison');
  assert.equal(at('expanding-dot').partAnimations[0], 'wavelo-scale-dot');

  assert.equal(at('equalizer').partBackground, 'none');

  assert.equal(at('morphing-shapes').animation, 'wavelo-morph');

  // The star is described as SVG, so it must be SVG.
  assert.equal(at('svg-star').svg, 1, 'svg-star must render an <svg> element');
  assert.equal(at('svg-star').parts, 1);
  assert.notEqual(at('svg-star').partFill, 'none');

  // The streaming lane. Each of these promises something in its name that the sheet
  // either delivers or does not, so the same contract the older designs answer to
  // applies to the new ones rather than stopping at the list written before them.
  assert.equal(at('typing-dots').parts, 3, 'typing-dots must be three dots');
  assert.equal(at('typing-dots').partRadius, '50%', 'typing-dots must draw dots');
  assert.deepEqual(at('typing-dots').partAnimations, ['wavelo-typing-dot']);
  assert.equal(new Set(at('typing-dots').partDelays).size, 3, 'typing-dots must lift them in sequence');
  assert.equal(at('neural-grid').parts, 9, 'a neural grid is nine nodes');
  assert.equal(at('neural-grid').svg, 1, 'neural synapses are SVG paths');
  assert.equal(at('neural-grid').synapses, 12, 'a three-by-three grid has twelve orthogonal links');
  assert.equal(at('neural-grid').gridColumns.split(' ').length, 3, 'neural-grid must be three columns');
  assert.equal(at('thinking-glow').parts, 1, 'thinking-glow is one orb');
  assert.equal(at('thinking-glow').before.animation, 'wavelo-think-halo', 'the halo leaves the orb');
  assert.equal(at('stream-cursor').parts, 1);
  assert.deepEqual(at('stream-cursor').partAnimations, ['wavelo-blink']);
  assert.notEqual(at('stream-cursor').partRadius, '50%', 'a block cursor is a block, not a dot');
  assert.equal(at('token-stream').parts, 5);
  assert.deepEqual(at('token-stream').partAnimations, ['wavelo-token']);
  assert.equal(new Set(at('token-stream').partDelays).size, 5, 'tokens must arrive one after another');
  assert.equal(at('ai-shimmer').parts, 3, 'the response card has three text lines');
  assert.equal(at('ai-shimmer').animation, 'none', 'the card surface stays still');
  assert.deepEqual(at('ai-shimmer').partAnimations, ['wavelo-response-shimmer']);
  assert.equal(new Set(at('ai-shimmer').partDelays).size, 3, 'response lines shimmer in sequence');
  assert.equal(at('skeleton-inbox').parts, 6, 'three inbox rows of avatar and subject');
  assert.equal(at('skeleton-inbox').gridColumns.split(' ').length, 2, 'an inbox row is avatar plus text');
  assert.equal(at('skeleton-inbox').partRadius, '50%', 'the first track of a row is an avatar');
  assert.equal(at('skeleton-chat').parts, 3, 'a thread defaults to three bubbles');
  assert.notEqual(at('skeleton-chat').partRadius, '50%', 'a bubble is a rounded rectangle, not a dot');
  assert.ok(at('skeleton-code').before, 'skeleton-code must draw a gutter beside the lines');
  assert.equal(at('skeleton-code').parts, 6);
  assert.equal(at('skeleton-metric').parts, 3, 'number, label and trend chip');
  assert.match(at('comet-orbit').before.mask, /radial-gradient/, 'the tail must be a ring, not a disc');
  assert.match(at('comet-orbit').before.background, /conic-gradient/);
  assert.match(at('neon-ring').animation, /wavelo-glow/, 'neon-ring must glow while it turns');
  assert.match(at('liquid-blob').radius, /%/, 'a blob is its corner radii');
  assert.ok(at('liquid-blob').radius.includes('/'), 'a blob sets horizontal and vertical radii apart');
  assert.equal(at('trip-orbit').parts, 3, 'trip-orbit is three arcs');
  assert.deepEqual(at('trip-orbit').partAnimations, ['wavelo-trip']);
  assert.ok(Number.parseFloat(at('trip-orbit').partBorderWidth) > 0, 'an arc is drawn with a border');
  assert.equal(at('trip-orbit').partRightColor, 'rgba(0, 0, 0, 0)', 'one side of an arc is open');

  // The progress tranche. Each of these promises a mechanism in its description, so the
  // mechanism is what gets checked: a mask that carves a band, a counter that stands in
  // for JavaScript, a crest that rolls on the compositor.
  assert.equal(at('progress-battery').parts, 1);
  assert.ok(at('progress-battery').after, 'a battery must draw its terminal');
  assert.ok(Number.parseFloat(at('progress-battery').borderWidth) > 0, 'the shell is a border, not a fill');
  assert.match(at('progress-half-ring').mask, /radial-gradient/, 'the gauge must be carved to a band');
  assert.match(at('progress-half-ring').backgroundImage, /conic-gradient/);
  assert.deepEqual(at('progress-wave-fill').partAnimations, ['wavelo-wave-roll'], 'the crest must roll on the water itself');
  assert.match(at('progress-count').counterReset, /^wavelo-count/, 'the number is a CSS counter, not a timer');
  assert.ok(at('labelled').after, 'the label needs somewhere to be printed');
  assert.match(at('labelled').after.content, /60% done/, 'the label is the same string aria-valuetext carries');
  assert.equal(at('progress-dots-fill').parts, 5);
  assert.equal(at('progress-dots-fill').partRadius, '50%', 'units drawn as dots');
  assert.equal(at('progress-multi-step').parts, 5);
  assert.equal(at('progress-multi-step').partCounter, 'wavelo-step 1', 'each step counts itself');
  assert.match(at('progress-multi-step').partAfterContent, /counter\(wavelo-step\)/, 'each step labels itself');
  assert.equal(at('progress-upload-multi').parts, 3, 'a queue shows one track per file');
  assert.equal(at('progress-ai-generate').parts, 1, 'an indeterminate band is one element');
  assert.deepEqual(at('progress-ai-generate').partAnimations, ['wavelo-generate']);
  assert.match(at('progress-ai-generate').partBackground, /linear-gradient/);
  assert.equal(at('progress-skill').parts, 1);
  assert.equal(at('progress-orbit-fill').parts, 6, 'six stations around the ring');
  assert.equal(new Set(at('progress-orbit-fill').partTransforms).size, 6, 'each station sits at its own angle');

  // The motion tranche. These are all named after a thing that moves in a particular
  // way, so each assertion is about the motion the name promises rather than the fact
  // that some animation exists.
  assert.equal(at('rubber-band').animation, 'wavelo-rubber');
  assert.equal(at('rubber-band').radius, '50%', 'a rubber band is still a ring');
  assert.ok(Number.parseFloat(at('ellipse').boxWidth) > Number.parseFloat(at('ellipse').boxHeight), 'an ellipse is wider than it is tall');
  assert.equal(at('ellipse').sides, 4, 'a closed hoop, not an arc with a gap taken out of it');
  assert.equal(at('ellipse').animation, 'wavelo-ellipse', 'it turns about its own axis; spinning flat leaves a uniform ring looking still');
  assert.equal(at('rotating-square').animation, 'wavelo-square', 'the kind default morphs to a circle, which is not a rotating square');
  assert.ok(Number.parseFloat(at('rotating-square').radius) < 15, 'a square keeps its corners; the kind default is 20% and its morph reaches 50%, i.e. a circle');
  assert.equal(at('gradient-ring').borderImage, 'none', 'border-image is not clipped by border-radius, so it drew a square, not a ring');
  assert.match(at('gradient-ring').mask, /radial-gradient/, 'the ring is carved from a gradient fill by a radial mask');
  assert.equal(at('comet-orbit').animation, 'wavelo-spin', 'the root turns, so the tail and its head cannot drift apart');
  assert.equal(at('comet-orbit').partAnimations.join(','), 'none', 'the dot rides the tail rather than orbiting on its own');
  assert.equal(at('snake').sides, 4, 'the room is closed on all four sides');
  assert.equal(at('snake').animation, 'none', 'the room holds still; the body moves inside it');
  assert.equal(at('snake').parts, 5, 'a head and four body segments');
  assert.deepEqual(at('snake').partAnimations, ['wavelo-snake'], 'every segment runs the same path');
  assert.equal(at('clock-spinner').before.animation, 'wavelo-spin', 'the minute hand must turn');
  assert.ok(Number.parseFloat(at('clock-spinner').borderWidth) > 0, 'hands need a dial to be a clock');
  assert.equal(at('clock-spinner').after.animation, 'wavelo-spin', 'the hour hand must turn');
  assert.notEqual(at('clock-spinner').before.duration, at('clock-spinner').after.duration, 'both hands turn at the same rate, so it is not a clock');
  assert.match(at('sand-timer').clipPath, /polygon/, 'an hourglass is a clipped silhouette');
  assert.equal(at('sand-timer').animation, 'wavelo-sand', 'the glass itself is what turns over');
  assert.ok(Number.parseFloat(at('sand-timer').backgroundColor.match(/[\d.]+\)$/)[0]) < 1, 'the empty glass must be translucent, or it reads as a solid silhouette rather than as glass');
  assert.equal(at('sand-timer').before.animation, 'wavelo-sand-top', 'the upper chamber drains');
  assert.equal(at('sand-timer').after.animation, 'wavelo-sand-bottom', 'the lower chamber fills');
  assert.deepEqual(at('sand-timer').partAnimations, ['wavelo-sand-stream'], 'the visible stream is animated');
  assert.match(at('sand-timer').before.clip, /polygon/, 'the upper sand is clipped to its own chamber');
  assert.notEqual(at('sand-timer').before.clip, at('sand-timer').after.clip, 'one chamber, drawn twice, is not an hourglass');
  assert.match(at('eye-blink').clipPath, /polygon/, 'the opening is an almond, not an ellipse');
  assert.equal(at('eye-blink').animation, 'none', 'the eye holds still; the lid and the iris move');
  assert.equal(at('eye-blink').before.animation, 'wavelo-eye-look', 'the iris glances aside');
  assert.equal(at('eye-blink').after.animation, 'wavelo-blink-eye', 'the lid closes over the opening');
  assert.equal(at('eye-blink').after.inset, '0px', 'the lid is the whole opening, so closing it hides the eye');
  assert.ok(Number.parseFloat(at('eye-blink').boxWidth) > Number.parseFloat(at('eye-blink').boxHeight), 'an eye is wider than it is tall');
  assert.equal(at('metronome').animation, 'wavelo-metronome');
  assert.equal(at('magnetic-dots').parts, 5);
  assert.deepEqual(at('magnetic-dots').partAnimations, ['wavelo-magnet']);
  assert.equal(at('pendulum').parts, 1, 'one bob, not a row');
  assert.deepEqual(at('pendulum').partAnimations, ['wavelo-pendulum']);
  assert.equal(at('constellation').parts, 7);
  assert.ok(at('constellation').before && at('constellation').after, 'a constellation must draw its connecting lines');
  assert.equal(at('constellation').before.animation, 'wavelo-constellation-line');
  assert.deepEqual(at('constellation').partAnimations, ['wavelo-constellation']);
  assert.deepEqual(at('bubble-rise').partAnimations, ['wavelo-bubble']);
  assert.equal(new Set(at('bubble-rise').partDelays).size, 8, 'bubbles must leave at different times');
  assert.equal(at('fireflies').parts, 10);
  assert.deepEqual(at('fireflies').partAnimations, ['wavelo-firefly']);
  assert.equal(new Set(at('fireflies').partDelays).size, 10, 'ten motes on different paths');
  assert.equal(at('solar-system').parts, 5);
  assert.equal(at('solar-system').perspective, '500px', 'the orbital plane has perspective');
  assert.notEqual(at('solar-system').planeTransform, 'none', 'the orbital plane is tilted in 3D');
  assert.ok(at('solar-system').before, 'a solar system needs its sun');
  assert.deepEqual(at('solar-system').partAnimations, ['wavelo-orbit-ring']);
  assert.equal(new Set(at('solar-system').partDurations).size, 5, 'five planetary orbits must take five different periods');
  assert.equal(at('orbiting-dots').parts, 5, 'orbiting-dots renders 5 stations');
  assert.ok(at('orbiting-dots').before, 'orbiting-dots has a central reference anchor');
  assert.deepEqual(at('orbiting-dots').partAnimations, ['wavelo-orbit']);
  assert.equal(new Set(at('orbiting-dots').partDelays).size, 1, 'orbiting-dots shares one timeline without delay collisions');
  assert.deepEqual(at('piano-keys').partAnimations, ['wavelo-piano']);
  assert.equal(new Set(at('piano-keys').partDelays).size, 5, 'keys land at different points in the cycle');
  assert.deepEqual(at('fire-rise').partAnimations, ['wavelo-fire']);
  assert.match(at('fire-rise').partBackground, /rgb\(194, 65, 12\)/, 'flames start from deep orange rather than red');
  assert.equal(at('radar').parts, 3, 'radar carries multiple pings');
  assert.equal(at('radar').animation, 'none', 'the dial and ping bearings stay still');
  assert.equal(at('radar').after.animation, 'wavelo-radar', 'the phosphor sweep rotates');
  assert.match(at('radar').after.background, /conic-gradient/, 'radar paints a directional afterglow');
  assert.equal(new Set(at('radar').partDelays).size, 3, 'pings are staggered');
  assert.ok(at('heartbeat').before, 'the trace is drawn by the element itself');
  assert.match(at('heartbeat').before.clip, /polygon/, 'an ECG trace is a clipped polyline');
  assert.equal(at('heartbeat').before.animation, 'wavelo-heart');
  assert.equal(at('breathing').parts, 1, 'one bar, breathing');
  assert.deepEqual(at('breathing').partAnimations, ['wavelo-breathe']);
  assert.equal(at('dot-wave').parts, 5, 'dot-wave is five dots');
  assert.equal(at('dot-wave').partRadius, '50%', 'dot-wave renders circular dots');
  assert.deepEqual(at('dot-wave').partAnimations, ['wavelo-dot-wave']);
  assert.equal(new Set(at('dot-wave').partDelays).size, 5, 'five dots staggered along the wave');
});

test('PRD must-fix designs implement their named motion', async () => {
  const ids = ['radar', 'dot-matrix', 'alternating-dots', 'solar-system', 'fire-rise', 'sand-timer', 'ai-shimmer', 'neural-grid'];
  await setContentPage(ids.map(id => `<div data-case="${id}">${renderLoader({ type: id, label: id }).html}</div>`).join(''));
  const result = await page.evaluate(() => {
    const root = id => document.querySelector(`[data-case="${id}"] .wavelo`);
    const seek = (element, fraction) => {
      const animation = element.getAnimations()[0];
      if (!animation) return 0;
      const duration = animation.effect.getComputedTiming().duration;
      animation.currentTime = duration * fraction;
      return duration;
    };
    const matrixDot = root('dot-matrix').querySelector('.wavelo__part:nth-child(5)');
    const rippleAnimation = document.getAnimations().find(animation => animation.animationName === 'wavelo-dot-ripple' && animation.effect.target === matrixDot);
    const rippleDuration = rippleAnimation.effect.getComputedTiming().duration;
    rippleAnimation.currentTime = 0;
    const rippleStart = getComputedStyle(matrixDot, '::after').transform;
    const rippleOpacityStart = getComputedStyle(matrixDot, '::after').opacity;
    rippleAnimation.currentTime = rippleDuration * .5;
    const rippleEnd = getComputedStyle(matrixDot, '::after').transform;
    const rippleOpacityEnd = getComputedStyle(matrixDot, '::after').opacity;

    const alternating = [...root('alternating-dots').querySelectorAll('.wavelo__part')];
    const separation = fraction => {
      for (const dot of alternating) seek(dot, fraction);
      const centers = alternating.map(dot => dot.getBoundingClientRect().x + dot.getBoundingClientRect().width / 2);
      const odd = centers.filter((_, index) => index % 2 === 0).reduce((sum, value) => sum + value, 0) / 3;
      const even = centers.filter((_, index) => index % 2 === 1).reduce((sum, value) => sum + value, 0) / 2;
      return even - odd;
    };

    const ping = root('radar').querySelector('.wavelo__part');
    seek(ping, .12);
    const pingPeak = getComputedStyle(ping).opacity;
    seek(ping, .55);
    const pingDecay = getComputedStyle(ping).opacity;

    const stream = root('sand-timer').querySelector('.wavelo__part');
    seek(stream, 0);
    const streamStart = getComputedStyle(stream).transform;
    seek(stream, .5);
    const streamEnd = getComputedStyle(stream).transform;

    const synapse = root('neural-grid').querySelector('.wavelo__synapse');
    seek(synapse, 0);
    const synapseStart = getComputedStyle(synapse).strokeDashoffset;
    seek(synapse, .2);
    const synapseEnd = getComputedStyle(synapse).strokeDashoffset;

    return {
      rippleStart,
      rippleEnd,
      rippleOpacityStart,
      rippleOpacityEnd,
      matrixDelays: [...root('dot-matrix').querySelectorAll('.wavelo__part')].map(dot => Number(Number.parseFloat(getComputedStyle(dot).animationDelay).toFixed(3))),
      matrixRippleDelays: [...root('dot-matrix').querySelectorAll('.wavelo__part')].map(dot => Number(Number.parseFloat(getComputedStyle(dot, '::after').animationDelay).toFixed(3))),
      separationRest: separation(0),
      separationPeak: separation(.25),
      pingPeak,
      pingDecay,
      streamStart,
      streamEnd,
      streamWidth: getComputedStyle(stream).width,
      synapseStart,
      synapseEnd,
      synapseCount: root('neural-grid').querySelectorAll('.wavelo__synapse').length,
      aiDelays: [...root('ai-shimmer').querySelectorAll('.wavelo__part')].map(line => Number.parseFloat(getComputedStyle(line).animationDelay)),
      aiRootAnimation: getComputedStyle(root('ai-shimmer')).animationName,
      solarPerspective: getComputedStyle(root('solar-system')).perspective,
      solarPlane: getComputedStyle(root('solar-system').querySelector('.wavelo__plane')).transform,
      solarDurations: [...root('solar-system').querySelectorAll('.wavelo__part')].map(planet => Number.parseFloat(getComputedStyle(planet).animationDuration)),
      fireGradient: getComputedStyle(root('fire-rise').querySelector('.wavelo__part')).backgroundImage,
      fireOrigin: getComputedStyle(root('fire-rise').querySelector('.wavelo__part')).transformOrigin,
      fireHeight: Number.parseFloat(getComputedStyle(root('fire-rise').querySelector('.wavelo__part')).height)
    };
  });
  assert.notEqual(result.rippleStart, result.rippleEnd, 'dot-matrix rings expand');
  assert.ok(Number(result.rippleOpacityEnd) < Number(result.rippleOpacityStart), 'dot-matrix rings fade as they expand');
  assert.deepEqual(result.matrixDelays, [.288, .144, .288, .144, 0, .144, .288, .144, .288], 'node pulses follow the radial phase');
  assert.deepEqual(result.matrixRippleDelays, result.matrixDelays, 'node and ripple phases stay aligned');
  assert.ok(result.separationPeak > result.separationRest, 'alternating dot groups move apart');
  assert.ok(Number(result.pingPeak) > Number(result.pingDecay), 'radar pings decay after the sweep');
  assert.notEqual(result.streamStart, result.streamEnd, 'sand stream changes scale');
  assert.equal(result.streamWidth, '2px');
  assert.notEqual(result.synapseStart, result.synapseEnd, 'neural synapses draw and fade');
  assert.equal(result.synapseCount, 12);
  assert.deepEqual(result.aiDelays, [...result.aiDelays].sort((a, b) => a - b));
  assert.equal(new Set(result.aiDelays).size, 3);
  assert.equal(result.aiRootAnimation, 'none');
  assert.equal(result.solarPerspective, '500px');
  assert.match(result.solarPlane, /matrix3d/);
  assert.deepEqual(result.solarDurations, [...result.solarDurations].sort((a, b) => a - b));
  assert.match(result.fireGradient, /rgb\(194, 65, 12\)/);
  assert.ok(Math.abs(Number.parseFloat(result.fireOrigin.split(' ').at(-1)) - result.fireHeight) <= 1, 'flames grow from their base');
});

test('no two designs in the catalog render identically', async () => {
  await setContentPage(
    loaderRegistry.map((loader) => `<div data-case="${loader.id}">${renderLoader({ type: loader.id, label: loader.name }).html}</div>`).join('')
  );
  const signatures = await page.evaluate(() => {
    const describe = (element, pseudo) => {
      const style = getComputedStyle(element, pseudo ?? null);
      const rect = element.getBoundingClientRect();
      return [
        Math.round(rect.width), Math.round(rect.height), style.borderRadius, style.borderTopWidth, style.borderTopStyle,
        ['Top', 'Right', 'Bottom', 'Left'].map((side) => getComputedStyle(element, pseudo ?? null)[`border${side}Color`]).join('/'),
        style.borderImageSource, style.clipPath, style.backgroundImage, style.backgroundColor, style.animationName,
        style.animationDelay, style.fill, style.display, style.gridTemplateColumns, style.transform, style.inset, style.content
      ].join('~');
    };
    return [...document.querySelectorAll('[data-case]')].map((wrap) => {
      const root = wrap.querySelector('.wavelo');
      const descendants = [...root.querySelectorAll('*')];
      return {
        id: wrap.dataset.case,
        signature: [
          describe(root),
          descendants.length,
          descendants.map((element) => `${describe(element)}@${element.tagName}`).join(','),
          describe(root, '::before'),
          describe(root, '::after')
        ].join('##')
      };
    });
  });
  const groups = new Map();
  for (const row of signatures) {
    if (!groups.has(row.signature)) groups.set(row.signature, []);
    groups.get(row.signature).push(row.id);
  }
  const duplicates = [...groups.values()].filter((ids) => ids.length > 1);
  assert.deepEqual(duplicates, [], `these designs render identically: ${duplicates.map((ids) => ids.join(' == ')).join('; ')}`);
});

test('documentation gallery renders and has no axe violations', async () => {
  const axe = await readFile(resolve('node_modules/axe-core/axe.min.js'), 'utf8');
  const galleryHtml = await readFile(resolve('apps/docs/dist/index.html'), 'utf8');
  assert.ok(galleryHtml.includes(`data-wavelo-style`), 'the gallery embeds one stylesheet element');
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html' });
    response.end(galleryHtml);
  });
  await new Promise((resolveListen) => server.listen(0, resolveListen));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const galleryPage = await browser.newPage();
  try {
    const consoleErrors = [];
    const pageErrors = [];
    galleryPage.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    galleryPage.on('pageerror', (error) => pageErrors.push(error.message));
    await galleryPage.emulateMedia({ reducedMotion: 'reduce' });
    await galleryPage.goto(`http://127.0.0.1:${address.port}`);
    assert.equal(await galleryPage.locator('.card').count(), loaderRegistry.length);
    // The playground stages a live clone of the selected design, so the page holds one
    // loader more than the catalog has cards.
    assert.equal(await galleryPage.locator('.card .wavelo').count(), loaderRegistry.length);
    assert.equal(await galleryPage.locator('.wavelo').count(), loaderRegistry.length + 1);
    const reducedDuration = await galleryPage.locator('.card .wavelo').first().evaluate((element) => getComputedStyle(element).animationDuration);
    assert.ok(Number.parseFloat(reducedDuration) <= 0.000001, `unexpected reduced-motion duration: ${reducedDuration}`);
    await galleryPage.emulateMedia({ reducedMotion: 'no-preference' });
    await galleryPage.addScriptTag({ content: axe });
    const report = await galleryPage.evaluate(async () => await window.axe.run());
    assert.deepEqual(report.violations, []);
    // The playground writes tokens on the box around the loader, so driving it proves
    // the same path a page's own CSS takes.
    await galleryPage.selectOption('#design', 'ring');
    await galleryPage.locator('#size').evaluate((element) => {
      element.value = '96';
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await galleryPage.locator('#dark').evaluate((element) => {
      element.checked = true;
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const staged = await galleryPage.evaluate(() => {
      const loader = document.querySelector('#stage .wavelo');
      return {
        width: Math.round(loader.getBoundingClientRect().width),
        theme: loader.getAttribute('data-wavelo-theme'),
        token: document.querySelector('#stage').style.getPropertyValue('--wavelo-size'),
        code: document.querySelector('#code').textContent
      };
    });
    assert.equal(staged.width, 96, 'the size control reaches the staged loader');
    assert.equal(staged.token, '96px', 'it gets there through the token, not an inline width');
    assert.equal(staged.theme, 'dark', 'the dark-surface switch is the theme option');
    assert.match(staged.code, /"type": "ring"/);
    assert.match(staged.code, /"size": 96/);
    assert.match(staged.code, /"theme": "dark"/);
    await galleryPage.selectOption('#design', 'brand-loader');
    await galleryPage.locator('#brand-text').fill('NOVA <safe>');
    await galleryPage.selectOption('#brand-animation', 'shimmer');
    await galleryPage.selectOption('#brand-indicator', 'bar');
    await galleryPage.locator('#brand-determinate').check();
    assert.equal(await galleryPage.locator('#stage .wavelo__brand-text').textContent(), 'NOVA <safe>');
    assert.equal(await galleryPage.locator('#stage .wavelo').getAttribute('role'), 'progressbar');
    for (const fw of ['core', 'react', 'vue', 'svelte', 'angular', 'vanilla', 'web-components']) {
      await galleryPage.locator(`.fw-tab[data-fw="${fw}"]`).click();
      const code = await galleryPage.locator('#code').textContent();
      assert.ok(code.includes('"brand":') && code.includes('"animation": "shimmer"'), fw);
      assert.ok(code.includes('\n') && !code.includes('\\n'), `${fw}: real line breaks in copyable code`);
      assert.ok(!code.includes('<safe>'), `${fw}: escape markup in generated code`);
    }
    await galleryPage.locator('#brand-fontSize').fill('-1');
    assert.match(await galleryPage.locator('#brand-error').textContent(), /fontSize/);
    await galleryPage.locator('#brand-fontSize').fill('36');
    assert.equal(await galleryPage.locator('#brand-error').textContent(), '');

    // F08: Studio configuration JSON round-trip (including nested brand options)
    const exportedJson = await galleryPage.evaluate(() => window.waveloStudioRoundTrip.exportConfig());
    const exported = JSON.parse(exportedJson);
    assert.equal(exported.version, 1);
    assert.equal(exported.type, 'brand-loader');
    assert.equal(exported.brand.text, 'NOVA <safe>');
    assert.equal(exported.brand.animation, 'shimmer');
    await galleryPage.selectOption('#design', 'ring');
    await galleryPage.evaluate((json) => window.waveloStudioRoundTrip.importConfig(json), exportedJson);
    assert.equal(await galleryPage.locator('#stage .wavelo__brand-text').textContent(), 'NOVA <safe>');
    const invalidErr = await galleryPage.evaluate(() => {
      try {
        window.waveloStudioRoundTrip.importConfig('{"version":99}');
        return '';
      } catch (e) {
        return e.message;
      }
    });
    assert.match(invalidErr, /version/i);

    // F32: the collection reports what reached storage, and an oversized payload is
    // reported as over the cap rather than as corruption.
    await galleryPage.evaluate(() => localStorage.removeItem('wavelo-studio-collection-v1'));
    const saved = await galleryPage.evaluate(() => window.waveloCollections.saveCurrent('keep'));
    assert.deepEqual(saved, { status: 'saved', count: 1 });
    assert.deepEqual(
      await galleryPage.evaluate(() => window.waveloCollections.load().items.map((item) => item.name)),
      ['keep']
    );
    const overLimit = await galleryPage.evaluate(
      (json) => window.waveloCollections.validate(json),
      JSON.stringify({ version: 1, items: Array.from({ length: 51 }, (_, index) => ({ name: `x${index}`, config: { type: 'ring' } })) })
    );
    assert.equal(overLimit.overLimit, true);
    assert.equal(overLimit.valid, false);
    assert.equal(overLimit.count, 51);
    const staleReport = await galleryPage.evaluate(() =>
      window.waveloCollections.validate(JSON.stringify({ version: 1, items: [{ name: 'gone', config: { type: 'not-a-design' } }] }))
    );
    assert.deepEqual(staleReport.staleIds, ['not-a-design']);
    assert.equal(staleReport.overLimit, false);
    assert.equal(staleReport.valid, false);
    const collectionErr = await galleryPage.evaluate(() => {
      try {
        window.waveloCollections.validate('{"version":2,"items":[]}');
        return '';
      } catch (e) {
        return e.message;
      }
    });
    assert.match(collectionErr, /Invalid collection format/);
    await galleryPage.evaluate(() => localStorage.removeItem('wavelo-studio-collection-v1'));

    // The export button reports a clipboard rejection instead of claiming a copy.
    const exportToast = await galleryPage.evaluate(async () => {
      const original = navigator.clipboard ? { value: navigator.clipboard } : undefined;
      try {
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: () => Promise.reject(new Error('denied')) }
        });
        document.querySelector('#export-config').click();
        await new Promise((resolve) => setTimeout(resolve, 20));
        return document.querySelector('#toast').textContent;
      } finally {
        if (original) Object.defineProperty(navigator, 'clipboard', { ...original, configurable: true });
      }
    });
    assert.match(exportToast, /Could not export/);
    assert.match(exportToast, /denied/);

    await galleryPage.selectOption('#design', 'brand-orbit');
    assert.equal(await galleryPage.locator('#stage .wavelo--brand-orbit .wavelo__brand-orbit').count(), 1);
    assert.match(await galleryPage.locator('#code').textContent(), /"type": "brand-orbit"/);

    await galleryPage.selectOption('#design', 'progress-signal');
    await galleryPage.locator('#progress').evaluate((element) => {
      element.value = '80';
      element.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const signalLevels = await galleryPage.locator('#stage .wavelo--progress-signal .wavelo__part').evaluateAll(parts => parts.map(part => part.style.getPropertyValue('--wavelo-progress')));
    assert.deepEqual(signalLevels, ['100%', '100%', '100%', '100%', '0%']);

    await galleryPage.selectOption('#design', 'progress-path');
    assert.equal(await galleryPage.locator('#stage .wavelo--progress-path .wavelo__part').evaluate(part => part.style.strokeDashoffset), '20');
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(pageErrors, []);
  } finally {
    await galleryPage.close();
    server.close();
  }
});

test('a bad attribute value keeps the last good loader on screen', async () => {
  const scoped = await browser.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  scoped.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  scoped.on('pageerror', (error) => pageErrors.push(error.message));
  await scoped.setContent(`<!doctype html><html><head><style>${allStyles}</style></head><body><wavelo-loader id="el" type="ring" label="Loading"></wavelo-loader></body></html>`);
  await scoped.addScriptTag({ content: coreBundle });
  const first = await scoped.evaluate(() => {
    window.Wavelo.defineWaveloElements();
    return document.querySelector('#el .wavelo')?.className ?? null;
  });
  assert.match(first, /wavelo--ring/, 'the element must render before the bad value arrives');

  const after = await scoped.evaluate(async () => {
    const element = document.getElementById('el');
    element.setAttribute('size', 'giant');
    await Promise.resolve();
    return {
      rendered: Boolean(element.querySelector('.wavelo')),
      className: element.querySelector('.wavelo')?.className ?? null,
      error: element.getAttribute('data-wavelo-error')
    };
  });
  assert.equal(after.rendered, true, 'an invalid attribute value must not blank the loader');
  assert.match(after.className, /wavelo--ring/, 'the loader must keep showing its last valid render');
  assert.match(after.error, /Invalid dimension/, `expected a diagnostic, got ${after.error}`);
  assert.equal(pageErrors.length, 0, `the element must not throw out of its callback: ${pageErrors.join('; ')}`);
  assert.equal(consoleErrors.length, 1, `expected exactly one console error, got ${consoleErrors.length}`);
  assert.match(consoleErrors[0], /Invalid dimension/);

  // And it recovers: a corrected value replaces the diagnostic.
  const recovered = await scoped.evaluate(async () => {
    const element = document.getElementById('el');
    element.setAttribute('size', '48');
    await Promise.resolve();
    return { style: element.querySelector('.wavelo').getAttribute('style'), error: element.getAttribute('data-wavelo-error') };
  });
  assert.match(recovered.style, /--wavelo-size:48px/);
  assert.equal(recovered.error, null, 'the diagnostic attribute must clear once the value is valid');
  await scoped.close();
});

test('the style attribute configures custom properties without stealing host styling', async () => {
  const scoped = await browser.newPage();
  await scoped.setContent(`<!doctype html><html><head><style>${allStyles}</style></head><body>
    <wavelo-loader id="token" type="skeleton-line" label="Loading" style="--wavelo-radius:2px"></wavelo-loader>
    <wavelo-loader id="host" type="skeleton-line" label="Loading" style="margin-top:1rem"></wavelo-loader>
  </body></html>`);
  await scoped.addScriptTag({ content: coreBundle });
  const read = await scoped.evaluate(() => {
    window.Wavelo.defineWaveloElements();
    const token = document.getElementById('token');
    const host = document.getElementById('host');
    return {
      tokenOnInner: (token.querySelector('.wavelo').getAttribute('style') ?? '').includes('--wavelo-radius:2px'),
      hostMargin: getComputedStyle(host).marginTop,
      // A host property that is not a --wavelo-* token stays host styling and is
      // not fed to the renderer, where it would be rejected.
      hostInnerHasMargin: (host.querySelector('.wavelo').getAttribute('style') ?? '').includes('margin'),
      hostHasStyleAttribute: host.querySelector('.wavelo').hasAttribute('style')
    };
  });
  assert.equal(read.tokenOnInner, true, 'a --wavelo-* property in the attribute must reach the rendered element');
  assert.equal(read.hostMargin, '16px', 'ordinary host styling in the same attribute must still apply');
  assert.equal(read.hostInnerHasMargin, false, 'non-token declarations must not be treated as configuration');
  assert.equal(read.hostHasStyleAttribute, false, 'a loader with nothing configured must not carry a style attribute');
  await scoped.close();
});

test('a determinate value animates because the progress token is registered', async () => {
  await setContentPage(
    `<div id="before">${renderLoader({ type: 'progress-bar', label: 'Working', value: 10 }).html}</div>` +
    `<div id="moving">${renderLoader({ type: 'progress-bar', label: 'Working', value: 10 }).html}</div>`
  );
  const transitioned = await page.evaluate(() => {
    // The library registers the property; the transition it declares is what a
    // value change animates through.
    return getComputedStyle(document.querySelector('#before .wavelo')).transitionProperty.includes('--wavelo-progress');
  });
  assert.equal(transitioned, true, 'the base sheet must transition --wavelo-progress');

  const samples = await page.evaluate(async () => {
    const element = document.querySelector('#moving .wavelo');
    const read = () => Number.parseFloat(getComputedStyle(element).getPropertyValue('--wavelo-progress'));
    element.style.setProperty('transition', '--wavelo-progress 800ms linear');
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const start = read();
    element.style.setProperty('--wavelo-progress', '90%');
    await new Promise((resolve) => setTimeout(resolve, 200));
    const middle = read();
    await new Promise((resolve) => setTimeout(resolve, 900));
    return { start, middle, end: read() };
  });
  assert.ok(Math.abs(samples.start - 10) < 1, `expected to start at 10%, saw ${samples.start}`);
  assert.ok(samples.middle > 15 && samples.middle < 85, `the value did not interpolate: ${samples.middle}`);
  assert.ok(samples.end > 89, `the value never reached the target: ${samples.end}`);
});

test('the accessibility options work through element attributes', async () => {
  await setContentPage(
    '<p id="caption">Uploading your archive</p>' +
    '<wavelo-loader id="named" type="progress-bar" labelled-by="caption" described-by="caption" value="70" max="100" value-text="70 of 100 MB"></wavelo-loader>' +
    '<wavelo-loader id="quiet" type="ring" label="Loading" decorative></wavelo-loader>'
  );
  const read = await page.evaluate(() => {
    window.Wavelo.defineWaveloElements();
    const named = document.getElementById('named').querySelector('.wavelo');
    const quiet = document.getElementById('quiet').querySelector('.wavelo');
    const pick = (element) => ['role', 'aria-labelledby', 'aria-describedby', 'aria-valuenow', 'aria-valuetext', 'aria-label', 'aria-hidden'].reduce((all, name) => {
      const value = element.getAttribute(name);
      if (value !== null) all[name] = value;
      return all;
    }, {});
    return { named: pick(named), quiet: pick(quiet), captionText: document.getElementById('caption').textContent };
  });
  assert.equal(read.named.role, 'progressbar');
  assert.equal(read.named['aria-labelledby'], 'caption', 'a referenced caption names the bar');
  assert.equal(read.named['aria-describedby'], 'caption');
  assert.equal(read.named['aria-valuenow'], '70');
  assert.equal(read.named['aria-valuetext'], '70 of 100 MB', 'the reading must survive the attribute path');
  assert.equal(read.named['aria-label'], undefined);
  assert.deepEqual(read.quiet, { 'aria-hidden': 'true' }, 'a decorative loader exposes nothing else');
  assert.equal(read.captionText, 'Uploading your archive');
});

test('a counted skeleton line becomes a stack of tracks that each paint', async () => {
  await setContentPage(
    '<div id="stack">' + renderLoader({ type: 'skeleton-line', count: 3, label: 'Loading' }).html + '</div>' +
    '<div id="plain">' + renderLoader({ type: 'skeleton-line', label: 'Loading' }).html + '</div>' +
    '<div id="spinner">' + renderLoader({ type: 'ring', inline: true, label: 'Loading' }).html + '</div>' +
    '<div id="inline-line">' + renderLoader({ type: 'skeleton-line', inline: true, label: 'Loading' }).html + '</div>'
  );
  const read = await page.evaluate(() => {
    const box = (id) => {
      const element = document.querySelector(`#${id} .wavelo`);
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      return {
        display: style.display,
        verticalAlign: style.verticalAlign,
        width: Math.round(rect.width),
        height: Math.round(rect.height)
      };
    };
    const tracks = [...document.querySelectorAll('#stack .wavelo__part')].map((part) => {
      const style = getComputedStyle(part);
      const rect = part.getBoundingClientRect();
      return {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        gradient: style.backgroundImage.includes('linear-gradient'),
        animates: style.animationName !== 'none'
      };
    });
    return { stack: box('stack'), tracks, plain: box('plain'), spinner: box('spinner'), inlineLine: box('inline-line') };
  });
  assert.equal(read.stack.display, 'grid', 'a counted line stacks its tracks');
  assert.equal(read.tracks.length, 3);
  for (const track of read.tracks) {
    assert.ok(track.gradient, 'a track must paint the skeleton gradient itself');
    assert.ok(track.animates, 'a track must shimmer');
    assert.equal(track.height, 12, 'each track is the height of the line it replaces');
  }
  assert.ok(read.tracks[2].width < read.tracks[0].width, 'the last line ends the block short');
  assert.equal(read.plain.display, 'block', 'one line is still the painted box itself');
  assert.equal(read.plain.height, 12);
  assert.equal(read.spinner.verticalAlign, 'middle', 'a spinner in a sentence sits on the line');
  assert.equal(read.inlineLine.display, 'inline-block');
  assert.ok(read.inlineLine.width <= 100 && read.inlineLine.height <= 17, `an inline line must be text-sized, saw ${read.inlineLine.width}x${read.inlineLine.height}`);
});

test('a loader that is not loading adds nothing to the document', async () => {
  await setContentPage('<div id="hidden"></div><div id="shown"></div>');
  const read = await page.evaluate(() => {
    const sheets = () => document.querySelectorAll('style[data-wavelo-style]').length;
    const before = sheets();
    window.Wavelo.mountLoader(document.getElementById('hidden'), { type: 'ring', label: 'Loading', loading: false });
    const afterHidden = sheets();
    window.Wavelo.mountLoader(document.getElementById('shown'), { type: 'ring', label: 'Loading' });
    return {
      hiddenHtml: document.getElementById('hidden').innerHTML,
      hiddenSheets: afterHidden - before,
      shownHtml: document.getElementById('shown').innerHTML,
      sheets: sheets() - before,
      emptySheet: document.querySelector('style[data-wavelo-style="811c9dc5"]') !== null
    };
  });
  assert.equal(read.hiddenHtml, '', 'nothing is mounted for a loader that is not loading');
  assert.equal(read.hiddenSheets, 0, 'a hidden loader must not add a stylesheet');
  assert.equal(read.sheets, 1, 'the visible loader still gets its one slice');
  assert.match(read.shownHtml, /wavelo--ring/);
  assert.equal(read.emptySheet, false, 'the empty slice must never be injected');
});

test('the custom element reads loading, count and inline from attributes', async () => {
  await setContentPage('<wavelo-loader id="line" type="skeleton-line" count="4" inline></wavelo-loader>');
  const read = await page.evaluate(async () => {
    window.Wavelo.defineWaveloElements();
    const element = document.getElementById('line');
    const tracks = () => element.querySelectorAll('.wavelo__part').length;
    const shown = {
      tracks: tracks(),
      inline: element.querySelector('.wavelo').classList.contains('wavelo-inline'),
      display: getComputedStyle(element.querySelector('.wavelo')).display
    };
    element.setAttribute('loading', 'false');
    await new Promise((resolve) => queueMicrotask(resolve));
    const hidden = { tracks: tracks(), html: element.innerHTML, emptySlices: document.querySelectorAll('style[data-wavelo-style="811c9dc5"]').length };
    element.removeAttribute('loading');
    await new Promise((resolve) => queueMicrotask(resolve));
    return { shown, hidden, restored: tracks() };
  });
  assert.equal(read.shown.tracks, 4, 'the count attribute must set the track count');
  assert.equal(read.shown.inline, true);
  assert.equal(read.shown.display, 'inline-grid', 'an inline stack stays inline and keeps its rows');
  assert.equal(read.hidden.tracks, 0);
  assert.equal(read.hidden.html, '');
  assert.equal(read.hidden.emptySlices, 0, 'hiding through the attribute must not inject the empty slice');
  assert.equal(read.restored, 4, 'removing the attribute brings the loader back');
});

test('a configured size is kept, and the new tokens reach the rules that read them', async () => {
  await setContentPage(
    '<div id="tall">' + renderLoader({ type: 'progress-bar', label: 'Loading', height: 32, value: 50 }).html + '</div>' +
    '<div id="styled">' + renderLoader({ type: 'progress-bar', label: 'Loading', style: { '--wavelo-radius': '2px' } }).html + '</div>' +
    '<div id="paced">' + renderLoader({ type: 'ring', label: 'Loading', style: { '--wavelo-ease': 'steps(4, end)' } }).html + '</div>' +
    '<div id="layered">' + renderLoader({ type: 'progress-top', label: 'Loading', style: { '--wavelo-height': '9px', '--wavelo-z-index': '3' } }).html + '</div>' +
    '<div id="plain-top">' + renderLoader({ type: 'progress-top', label: 'Loading' }).html + '</div>' +
    '<div id="dark">' + renderLoader({ type: 'ring', label: 'Loading', theme: 'dark' }).html + '</div>' +
    '<div id="light">' + renderLoader({ type: 'ring', label: 'Loading' }).html + '</div>' +
    '<div id="dark-scrim">' + renderLoader({ type: 'overlay', label: 'Loading', theme: 'dark' }).html + '</div>' +
    '<div id="light-scrim">' + renderLoader({ type: 'overlay', label: 'Loading' }).html + '</div>'
  );
  const read = await page.evaluate(() => {
    const at = (id) => {
      const element = document.querySelector(`#${id} .wavelo`);
      const style = getComputedStyle(element);
      const part = element.querySelector('.wavelo__part');
      return {
        height: Math.round(element.getBoundingClientRect().height),
        radius: style.borderTopLeftRadius,
        ease: style.animationTimingFunction,
        z: style.zIndex,
        color: style.color,
        paint: `${style.backgroundImage}|${style.backgroundColor}`,
        fill: part ? Math.round(part.getBoundingClientRect().width) : null
      };
    };
    return Object.fromEntries(['tall', 'styled', 'paced', 'layered', 'plain-top', 'dark', 'light', 'dark-scrim', 'light-scrim'].map((id) => [id, at(id)]));
  });
  assert.equal(read.tall.height, 32, 'a 32-pixel bar is 32 pixels, not a capped 16');
  assert.equal(read.tall.fill, 64, 'the half-filled track fills half of the real width');
  assert.equal(read.styled.radius, '2px', 'a squared bar takes the radius');
  assert.match(read.paced.ease, /steps\(4/, 'the timing function is the page’s to choose');
  assert.equal(read.layered.height, 9, 'the top bar takes a configured thickness');
  assert.equal(read.layered.z, '3', 'a page can layer it under its own chrome');
  assert.equal(read['plain-top'].z, '9999', 'and it covers the page by default');
  assert.equal(read.dark.color, 'rgb(165, 180, 252)', 'a dark theme picks a colour that reads on dark');
  assert.equal(read.light.color, 'rgb(99, 102, 241)', 'the light default is unchanged');
  assert.notEqual(read['dark-scrim'].paint, read['light-scrim'].paint, 'the overlay scrim follows the theme');
  assert.notEqual(read['light-scrim'].paint, 'none|rgba(0, 0, 0, 0)', 'the overlay still draws a scrim in light');
});

const nextFrame = () => page.evaluate(() => new Promise((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(resolveFrame))));

test('progress-view fills as its own element travels through the viewport', async () => {
  const bar = renderLoader({ type: 'progress-view', label: 'Section progress' }).html;
  await setContentPage(
    `<div style="height:300vh"></div><section style="height:120vh">${bar}</section><div style="height:300vh"></div>`
  );
  const read = () =>
    page.evaluate(() => {
      const root = document.querySelector('.wavelo--progress-view');
      const part = root.querySelector('.wavelo__part');
      const animation = document.getAnimations().find((candidate) => candidate.effect?.target === part);
      return {
        width: Math.round(part.getBoundingClientRect().width),
        track: Math.round(root.getBoundingClientRect().width),
        timeline: animation ? (animation.timeline === document.timeline ? 'document' : 'view') : 'none'
      };
    });

  await page.evaluate(() => window.scrollTo(0, 0));
  await nextFrame();
  const below = await read();
  assert.equal(below.timeline, 'view', 'the bar must be driven by a view timeline, not the clock');
  assert.ok(below.width <= 2, `a bar below the viewport is empty, saw ${below.width}px`);

  await page.evaluate(() => document.querySelector('.wavelo--progress-view').scrollIntoView({ block: 'center' }));
  await nextFrame();
  const middle = await read();
  assert.ok(middle.width > middle.track * 0.05 && middle.width < middle.track * 0.95, `mid-travel fill should be partway, saw ${middle.width}/${middle.track}`);

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await nextFrame();
  const past = await read();
  assert.ok(past.width >= past.track - 1, `a bar scrolled past should be full, saw ${past.width}/${past.track}`);
});

test('the route progress bar creeps, takes a value, finishes and removes itself', async () => {
  await setContentPage('<p>the application</p>');
  const read = await page.evaluate(async () => {
    const { createRouteProgress } = window.Wavelo;
    const bar = createRouteProgress({}, { trickle: 20, ceiling: 90, hold: 60 });
    const percent = () => Number.parseFloat((bar.element.querySelector('.wavelo').getAttribute('style') ?? '').match(/--wavelo-progress:\s*([\d.]+)%/)?.[1] ?? -1);
    const sheets = () => document.querySelectorAll('style[data-wavelo-style]').length;

    bar.start();
    const initialNode = bar.element.querySelector('.wavelo');
    const start = {
      connected: bar.visible,
      design: initialNode.className,
      percent: percent(),
      announced: initialNode.getAttribute('aria-hidden'),
      sheets: sheets()
    };
    await new Promise((resolveWait) => setTimeout(resolveWait, 150));
    const creeping = percent();
    bar.set(42);
    const pinned = percent();
    const sameNode = bar.element.querySelector('.wavelo') === initialNode;
    bar.done();
    const filled = percent();
    const stillUp = bar.visible;
    await new Promise((resolveWait) => setTimeout(resolveWait, 120));
    const after = { visible: bar.visible, inDocument: document.querySelector('[data-wavelo-route-progress]') !== null, sheets: sheets() };
    bar.destroy();

    const named = createRouteProgress({ label: 'Loading page' }, {});
    named.start();
    const announced = named.element.querySelector('.wavelo');
    const role = announced.getAttribute('role');
    const valueAnnounced = announced.getAttribute('aria-valuenow');
    named.destroy();

    const hostile = createRouteProgress({ type: 'ring', value: 50, max: 10, loading: false }, {});
    hostile.start();
    const hostileRoot = hostile.element.querySelector('.wavelo');
    const owned = {
      design: hostileRoot.className,
      percent: Number.parseFloat((hostileRoot.getAttribute('style') ?? '').match(/--wavelo-progress:([\d.]+)%/)?.[1] ?? -1),
      visible: hostile.visible
    };
    hostile.destroy();
    return { start, creeping, pinned, sameNode, filled, stillUp, after, role, valueAnnounced, owned };
  });
  assert.equal(read.start.connected, true, 'start() puts the bar on the page');
  assert.match(read.start.design, /wavelo--progress-top/, 'the route bar is the top-of-page design');
  assert.equal(read.start.percent, 0);
  assert.equal(read.start.announced, 'true', 'a route change is announced by the page, not by the bar');
  assert.equal(read.start.sheets, 1, 'one slice, however many renders the bar makes');
  assert.ok(read.creeping > 0 && read.creeping < 90, `the bar should creep toward the ceiling, saw ${read.creeping}`);
  assert.equal(read.pinned, 42, 'a router that reports progress is believed');
  assert.equal(read.sameNode, true, 'updating progress patches the mounted node in place so CSS transitions run');
  assert.equal(read.filled, 100);
  assert.equal(read.stillUp, true, 'the completed bar holds briefly');
  assert.equal(read.after.visible, false, 'then it is gone');
  assert.equal(read.after.inDocument, false, 'and no element is left in the document');
  assert.equal(read.after.sheets, 1, 'finishing does not add a second stylesheet');
  assert.equal(read.role, 'progressbar', 'a labelled bar with a value is a progressbar');
  assert.equal(read.valueAnnounced, '0', 'and it reports the real percentage, not a guess');
  assert.match(read.owned.design, /wavelo--progress-top/, 'route config cannot replace the controller design');
  assert.equal(read.owned.percent, 0, 'route config cannot pin the controller value');
  assert.equal(read.owned.visible, true, 'route config cannot hide the controller bar');
});

test('a container-query size resolves against the loader’s own container', async () => {
  await setContentPage(
    '<div id="narrow" style="container-type:inline-size;width:200px">' + renderLoader({ type: 'ring', label: 'Loading', size: '25cqi' }).html + '</div>' +
    '<div id="wide" style="container-type:inline-size;width:600px">' + renderLoader({ type: 'ring', label: 'Loading', size: '25cqi' }).html + '</div>' +
    '<div id="themed" style="container-type:inline-size;width:400px"><div style="--wavelo-size:10cqi">' + renderLoader({ type: 'ring', label: 'Loading' }).html + '</div></div>'
  );
  // A container query resolves on the layout pass that follows insertion, so measure
  // after a frame: on a loaded CI runner the first read can answer from before it.
  await nextFrame();
  const widths = await page.evaluate(() => {
    const read = (id) => {
      const container = document.querySelector(`#${id}`);
      const element = container.querySelector('.wavelo');
      const style = getComputedStyle(element);
      return {
        // The used width, not the bounding rect: a spinning ring's rect is the box
        // that contains its rotation, which grows and shrinks with the angle.
        loader: Math.round(Number.parseFloat(style.width)),
        container: Math.round(container.getBoundingClientRect().width),
        computed: style.width,
        size: style.getPropertyValue('--wavelo-size').trim(),
        type: getComputedStyle(container).containerType
      };
    };
    return { narrow: read('narrow'), wide: read('wide'), themed: read('themed') };
  });
  // The message carries the container's own measurement, because a size that is a
  // percentage of a container is only meaningful next to the container it saw.
  const show = (entry) => `${entry.loader}px (container ${entry.container}px, container-type ${entry.type}, --wavelo-size ${entry.size}, width ${entry.computed})`;
  assert.equal(widths.narrow.loader, 50, `25cqi of a 200-pixel container, saw ${show(widths.narrow)}`);
  assert.equal(widths.wide.loader, 150, `the same option in a 600-pixel container, saw ${show(widths.wide)}`);
  assert.equal(widths.themed.loader, 40, `a container unit set on an ancestor, saw ${show(widths.themed)}`);
});

test('a page under a style-src CSP gets a nonce on every injected slice', async () => {
  const nonce = 'wavelo-test-nonce';
  const html =
    `<!doctype html><html><head><meta name="wavelo-csp-nonce" content="${nonce}"></head><body>` +
    `<div id="slot"></div>` +
    `<script nonce="${nonce}" src="/bundle.js"></script>` +
    `<script nonce="${nonce}">window.Wavelo.mountLoader(document.getElementById('slot'), { type: 'ring', label: 'Loading' });</script>` +
    `</body></html>`;
  const server = createServer((request, response) => {
    if (request.url === '/bundle.js') {
      response.writeHead(200, { 'content-type': 'text/javascript' });
      response.end(coreBundle);
      return;
    }
    response.writeHead(200, {
      'content-type': 'text/html',
      // No 'unsafe-inline': the only way a stylesheet can be applied is a nonce, so
      // an injected slice without one would leave the loader unstyled.
      'content-security-policy': `style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'`
    });
    response.end(html);
  });
  await new Promise((resolveListen) => server.listen(0, resolveListen));
  const cspPage = await browser.newPage();
  const blocked = [];
  cspPage.on('console', (message) => {
    if (message.type() === 'error' && /Content Security Policy/.test(message.text())) blocked.push(message.text());
  });
  await cspPage.goto(`http://127.0.0.1:${server.address().port}`);
  const read = await cspPage.evaluate(() => {
    const style = document.querySelector('style[data-wavelo-style]');
    const element = document.querySelector('#slot .wavelo');
    return {
      stamped: style?.hasAttribute('nonce') ?? false,
      border: getComputedStyle(element).borderTopWidth,
      display: getComputedStyle(element).display
    };
  });
  await cspPage.close();
  server.close();
  // The browser consumes the nonce value as it inserts the element, so the test asks
  // whether the attribute was stamped and - the claim that matters - whether a
  // page with no 'unsafe-inline' actually applied the injected sheet.
  assert.equal(read.stamped, true, 'the injected slice must carry the page nonce');
  assert.equal(read.border, '3px', 'the CSP must accept the injected stylesheet, or the ring is unstyled');
  assert.equal(read.display, 'inline-flex');
  assert.deepEqual(blocked, [], 'the page reported a CSP violation');
});

test('an unknown type on the element reports what was asked for', async () => {
  await setContentPage(
    '<wavelo-loader id="typo" type="rng" label="Loading"></wavelo-loader>' +
    '<wavelo-loader id="preset" type="download-progress" label="Loading"></wavelo-loader>' +
    '<wavelo-loader id="plain" label="Loading"></wavelo-loader>'
  );
  const read = await page.evaluate(() => {
    window.Wavelo.defineWaveloElements();
    const at = (id) => {
      const element = document.getElementById(id).querySelector('.wavelo');
      return { fallback: element.getAttribute('data-wavelo-fallback'), classes: element.className, label: element.getAttribute('aria-label') };
    };
    return { typo: at('typo'), preset: at('preset'), plain: at('plain') };
  });
  assert.equal(read.typo.fallback, 'rng', 'a mistyped attribute must be readable in the inspector');
  assert.match(read.typo.classes, /wavelo--inline/, 'the default design renders in its place');
  assert.equal(read.typo.label, 'Loading', 'the rest of the configuration still applies');
  assert.equal(read.preset.fallback, null, 'a preset that resolved is not a mistake');
  assert.match(read.preset.classes, /wavelo--progress-upload/);
  assert.equal(read.plain.fallback, null, 'asking for no design is not a mistake either');
});

test('tokens.css declares the defaults without changing any design', async () => {
  const ids = ['ring', 'three-dots', 'equalizer', 'fading-bars', 'dot-matrix', 'skeleton-card', 'skeleton-line', 'progress-bar', 'progress-ring', 'progress-top', 'progress-scroll', 'overlay', 'fullscreen', 'error-shake'];
  const body = ids.map((id) => `<div data-id="${id}">${renderLoader({ type: id, label: id }).html}</div>`).join('');
  const tokens = await readFile(resolve('packages/core/dist/tokens.css'), 'utf8');
  const properties = ['width', 'height', 'borderTopWidth', 'borderRadius', 'color', 'backgroundColor', 'backgroundImage', 'animationDuration', 'animationPlayState', 'animationDirection', 'animationTimingFunction', 'zIndex', 'opacity', 'transform'];
  const read = async (head) => {
    await setContentPage(body, head);
    await nextFrame();
    return page.evaluate(({ ids, propertyList }) => {
      for (const animation of document.getAnimations()) {
        animation.pause();
        if (animation.timeline === document.timeline) animation.currentTime = 0;
      }
      return ids.map((id) => {
        const style = getComputedStyle(document.querySelector(`[data-id="${id}"] .wavelo`));
        return propertyList.map((property) => `${property}:${style[property]}`).join(';');
      });
    }, { ids, propertyList: properties });
  };

  const plain = await read(`<style>${allStyles}</style>`);
  const withTokens = await read(`<style>${allStyles}</style><style>${tokens}</style>`);
  for (const [index, id] of ids.entries()) {
    assert.equal(withTokens[index], plain[index], `${id} renders differently with tokens.css loaded`);
  }

  // The point of declaring them is that a page can change them: one :root override
  // reaches every design that did not choose its own colour.
  const themed = await read(`<style>${allStyles}</style><style>${tokens}:root{--wavelo-color:#123456}</style>`);
  const colorOf = (row) => /color:([^;]*)/.exec(row)[1];
  assert.equal(colorOf(themed[ids.indexOf('ring')]), 'rgb(18, 52, 86)', 'a :root token override must reach an unconfigured loader');
  assert.notEqual(colorOf(plain[ids.indexOf('ring')]), 'rgb(18, 52, 86)');
});

test('specialized skeletons and micro-interactions render distinct geometry and react to data-wavelo-state', async () => {
  const specializedSkeletons = [
    'skeleton-product-card',
    'skeleton-product-page',
    'skeleton-cart',
    'skeleton-review',
    'skeleton-chart-bar',
    'skeleton-chart-line',
    'skeleton-chart-donut',
    'skeleton-data-table',
    'skeleton-kanban',
    'skeleton-timeline',
    'skeleton-calendar'
  ];

  const body = specializedSkeletons
    .map((id) => `<div data-skeleton="${id}">${renderLoader({ type: id }).html}</div>`)
    .join('');
  await setContentPage(body);
  await nextFrame();

  const partsCounts = await page.evaluate(() => {
    return Object.fromEntries(
      [...document.querySelectorAll('[data-skeleton]')].map((wrap) => {
        const id = wrap.dataset.skeleton;
        const parts = wrap.querySelectorAll('.wavelo__part');
        return [id, parts.length];
      })
    );
  });

  assert.equal(partsCounts['skeleton-product-card'], 4);
  assert.equal(partsCounts['skeleton-product-page'], 5);
  assert.equal(partsCounts['skeleton-cart'], 4);
  assert.equal(partsCounts['skeleton-review'], 4);
  assert.equal(partsCounts['skeleton-chart-bar'], 5);
  assert.equal(partsCounts['skeleton-chart-line'], 4);
  assert.equal(partsCounts['skeleton-chart-donut'], 3);
  assert.equal(partsCounts['skeleton-data-table'], 6);
  assert.equal(partsCounts['skeleton-kanban'], 6);
  assert.equal(partsCounts['skeleton-timeline'], 4);
  assert.equal(partsCounts['skeleton-calendar'], 7);

  // Micro-interactions state tests
  const microBody = [
    `<div id="ring-loading">${renderLoader({ type: 'success-ring', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="ring-success">${renderLoader({ type: 'success-ring', 'data-wavelo-state': 'success' }).html}</div>`,
    `<div id="ring-error">${renderLoader({ type: 'success-ring', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="generic-idle">${renderLoader({ type: 'ring', 'data-wavelo-state': 'idle' }).html}</div>`,
    `<div id="shake-loading">${renderLoader({ type: 'error-shake', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="shake-error">${renderLoader({ type: 'error-shake', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="button-loading">${renderLoader({ type: 'button-confirm', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="button-success">${renderLoader({ type: 'button-confirm', 'data-wavelo-state': 'success' }).html}</div>`,
    `<div id="offline-loading">${renderLoader({ type: 'offline-dot', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="offline-success">${renderLoader({ type: 'offline-dot', 'data-wavelo-state': 'success' }).html}</div>`,
    `<div id="offline-error">${renderLoader({ type: 'offline-dot', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="save-loading">${renderLoader({ type: 'save-indicator', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="save-success">${renderLoader({ type: 'save-indicator', 'data-wavelo-state': 'success' }).html}</div>`,
    `<div id="save-error">${renderLoader({ type: 'save-indicator', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="undo-loading">${renderLoader({ type: 'undo-progress', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="undo-success">${renderLoader({ type: 'undo-progress', 'data-wavelo-state': 'success' }).html}</div>`,
    `<div id="undo-error">${renderLoader({ type: 'undo-progress', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="handoff-loading">${renderLoader({ type: 'ai-tool-handoff', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="handoff-approval">${renderLoader({ type: 'ai-tool-handoff', 'data-wavelo-state': 'approval' }).html}</div>`,
    `<div id="handoff-success">${renderLoader({ type: 'ai-tool-handoff', 'data-wavelo-state': 'success' }).html}</div>`,
    `<div id="handoff-error">${renderLoader({ type: 'ai-tool-handoff', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="image-dev-loading">${renderLoader({ type: 'ai-image-develop', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="image-dev-preview">${renderLoader({ type: 'ai-image-develop', 'data-wavelo-state': 'preview' }).html}</div>`,
    `<div id="image-dev-success">${renderLoader({ type: 'ai-image-develop', 'data-wavelo-state': 'success' }).html}</div>`,
    `<div id="image-dev-error">${renderLoader({ type: 'ai-image-develop', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="doc-extract-loading">${renderLoader({ type: 'document-extract', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="doc-extract-success">${renderLoader({ type: 'document-extract', 'data-wavelo-state': 'success' }).html}</div>`,
    `<div id="doc-extract-error">${renderLoader({ type: 'document-extract', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="video-player-loading">${renderLoader({ type: 'skeleton-video-player', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="video-player-ready">${renderLoader({ type: 'skeleton-video-player', 'data-wavelo-state': 'ready' }).html}</div>`,
    `<div id="video-player-error">${renderLoader({ type: 'skeleton-video-player', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="transcode-loading">${renderLoader({ type: 'media-transcode', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="transcode-ready">${renderLoader({ type: 'media-transcode', 'data-wavelo-state': 'ready' }).html}</div>`,
    `<div id="transcode-error">${renderLoader({ type: 'media-transcode', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="doc-viewer-loading">${renderLoader({ type: 'skeleton-document-viewer', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="doc-viewer-ready">${renderLoader({ type: 'skeleton-document-viewer', 'data-wavelo-state': 'ready' }).html}</div>`,
    `<div id="doc-viewer-error">${renderLoader({ type: 'skeleton-document-viewer', 'data-wavelo-state': 'error' }).html}</div>`,
    `<div id="eclipse-loading">${renderLoader({ type: 'eclipse-corona', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="galaxy-loading">${renderLoader({ type: 'spiral-galaxy', 'data-wavelo-state': 'loading' }).html}</div>`,
    `<div id="nebula-loading">${renderLoader({ type: 'nebula-drift', 'data-wavelo-state': 'loading' }).html}</div>`
  ].join('');

  await setContentPage(microBody);
  await nextFrame();

  const states = await page.evaluate(() => {
    const ringLoadingAnim = getComputedStyle(document.querySelector('#ring-loading .wavelo')).animationName;
    const ringSuccessAnim = getComputedStyle(document.querySelector('#ring-success .wavelo')).animationName;
    const ringSuccessColor = getComputedStyle(document.querySelector('#ring-success .wavelo')).borderColor;
    const ringErrorColor = getComputedStyle(document.querySelector('#ring-error .wavelo')).borderColor;
    const ringErrorAfterContent = getComputedStyle(document.querySelector('#ring-error .wavelo'), '::after').content;
    const ringTransition = getComputedStyle(document.querySelector('#ring-loading .wavelo')).transitionProperty;
    const buttonTransition = getComputedStyle(document.querySelector('#button-loading .wavelo')).transitionProperty;
    const genericIdleOpacity = getComputedStyle(document.querySelector('#generic-idle .wavelo')).opacity;

    const shakeLoadingColor = getComputedStyle(document.querySelector('#shake-loading .wavelo')).backgroundColor;
    const shakeErrorColor = getComputedStyle(document.querySelector('#shake-error .wavelo')).backgroundColor;

    const buttonSuccessParts = document.querySelector('#button-success .wavelo__part');
    const buttonSuccessDisplay = getComputedStyle(buttonSuccessParts).display;

    const offlineLoadingPartAnim = getComputedStyle(document.querySelector('#offline-loading .wavelo__part')).animationName;
    const offlineSuccessPartAnim = getComputedStyle(document.querySelector('#offline-success .wavelo__part')).animationName;
    const offlineSuccessColor = getComputedStyle(document.querySelector('#offline-success .wavelo__part')).backgroundColor;
    const offlineErrorColor = getComputedStyle(document.querySelector('#offline-error .wavelo__part')).backgroundColor;

    const saveLoadingAnim = getComputedStyle(document.querySelector('#save-loading .wavelo')).animationName;
    const saveSuccessAnim = getComputedStyle(document.querySelector('#save-success .wavelo')).animationName;
    const saveSuccessColor = getComputedStyle(document.querySelector('#save-success .wavelo')).borderColor;
    const saveErrorColor = getComputedStyle(document.querySelector('#save-error .wavelo')).borderColor;

    const undoLoadingPartAnim = getComputedStyle(document.querySelector('#undo-loading .wavelo__part')).animationName;
    const undoSuccessColor = getComputedStyle(document.querySelector('#undo-success .wavelo__part')).backgroundColor;
    const undoErrorColor = getComputedStyle(document.querySelector('#undo-error .wavelo__part')).backgroundColor;

    return {
      ringLoadingAnim,
      ringSuccessAnim,
      ringSuccessColor,
      ringErrorColor,
      ringErrorAfterContent,
      ringTransition,
      buttonTransition,
      genericIdleOpacity,
      shakeLoadingColor,
      shakeErrorColor,
      buttonSuccessDisplay,
      offlineLoadingPartAnim,
      offlineSuccessPartAnim,
      offlineSuccessColor,
      offlineErrorColor,
      saveLoadingAnim,
      saveSuccessAnim,
      saveSuccessColor,
      saveErrorColor,
      undoLoadingPartAnim,
      undoSuccessColor,
      undoErrorColor,
      handoffLoadingTravelAnim: getComputedStyle(document.querySelector('#handoff-loading .wavelo__part:nth-child(2)'), '::after').animationName,
      handoffApprovalTravelAnim: getComputedStyle(document.querySelector('#handoff-approval .wavelo__part:nth-child(2)'), '::after').animationName,
      handoffSuccessToolColor: getComputedStyle(document.querySelector('#handoff-success .wavelo__part:nth-child(3)')).borderColor,
      handoffErrorToolColor: getComputedStyle(document.querySelector('#handoff-error .wavelo__part:nth-child(3)')).borderColor,
      imageDevLoadingParts: document.querySelectorAll('#image-dev-loading .wavelo__part').length,
      imageDevLoadingAnim: getComputedStyle(document.querySelector('#image-dev-loading .wavelo__part')).animationName,
      imageDevPreviewAnim: getComputedStyle(document.querySelector('#image-dev-preview .wavelo__part')).animationName,
      imageDevPreviewOpacity: getComputedStyle(document.querySelector('#image-dev-preview .wavelo__part')).opacity,
      imageDevSuccessAnim: getComputedStyle(document.querySelector('#image-dev-success .wavelo__part')).animationName,
      imageDevSuccessColor: getComputedStyle(document.querySelector('#image-dev-success .wavelo')).borderColor,
      imageDevErrorColor: getComputedStyle(document.querySelector('#image-dev-error .wavelo')).borderColor,
      docExtractParts: document.querySelectorAll('#doc-extract-loading .wavelo__part').length,
      docExtractLoadingBeamAnim: getComputedStyle(document.querySelector('#doc-extract-loading .wavelo__part:nth-child(2)')).animationName,
      docExtractLoadingTokenAnim: getComputedStyle(document.querySelector('#doc-extract-loading .wavelo__part:nth-child(3)')).animationName,
      docExtractSuccessBeamOpacity: getComputedStyle(document.querySelector('#doc-extract-success .wavelo__part:nth-child(2)')).opacity,
      docExtractSuccessSchemaColor: getComputedStyle(document.querySelector('#doc-extract-success .wavelo__part:nth-child(4)')).borderColor,
      docExtractErrorDocColor: getComputedStyle(document.querySelector('#doc-extract-error .wavelo__part:nth-child(1)')).borderColor,
      videoPlayerParts: document.querySelectorAll('#video-player-loading .wavelo__part').length,
      videoPlayerLoadingBadgeAnim: getComputedStyle(document.querySelector('#video-player-loading .wavelo__part:nth-child(2)')).animationName,
      videoPlayerReadyBorderColor: getComputedStyle(document.querySelector('#video-player-ready .wavelo__part:nth-child(1)')).borderColor,
      videoPlayerReadyBadgeColor: getComputedStyle(document.querySelector('#video-player-ready .wavelo__part:nth-child(2)')).borderColor,
      videoPlayerErrorBorderColor: getComputedStyle(document.querySelector('#video-player-error .wavelo__part:nth-child(1)')).borderColor,
      transcodeParts: document.querySelectorAll('#transcode-loading .wavelo__part').length,
      transcodeReadyPart2Color: getComputedStyle(document.querySelector('#transcode-ready .wavelo__part:nth-child(2)')).borderColor,
      transcodeErrorPart2Color: getComputedStyle(document.querySelector('#transcode-error .wavelo__part:nth-child(2)')).borderColor,
      docViewerParts: document.querySelectorAll('#doc-viewer-loading .wavelo__part').length,
      docViewerReadyPart1Color: getComputedStyle(document.querySelector('#doc-viewer-ready .wavelo__part:nth-child(1)')).borderColor,
      docViewerErrorPart1Color: getComputedStyle(document.querySelector('#doc-viewer-error .wavelo__part:nth-child(1)')).borderColor,
      eclipseParts: document.querySelectorAll('#eclipse-loading .wavelo__part').length,
      galaxyParts: document.querySelectorAll('#galaxy-loading .wavelo__part').length,
      nebulaParts: document.querySelectorAll('#nebula-loading .wavelo__part').length
    };
  });

  assert.equal(states.ringLoadingAnim, 'wavelo-spin');
  assert.equal(states.ringSuccessAnim, 'none');
  assert.equal(states.ringSuccessColor, 'rgb(34, 197, 94)');
  assert.equal(states.ringErrorColor, 'rgb(239, 68, 68)');
  assert.ok(states.ringErrorAfterContent.includes('×') || states.ringErrorAfterContent.includes('\\00d7') || states.ringErrorAfterContent !== 'none');
  assert.ok(states.ringTransition.includes('border-color') || states.ringTransition.includes('all'));
  assert.ok(states.buttonTransition.includes('background-color') || states.buttonTransition.includes('all'));
  assert.equal(states.genericIdleOpacity, '0.55');
  assert.equal(states.shakeErrorColor, 'rgb(239, 68, 68)');
  assert.equal(states.buttonSuccessDisplay, 'none');

  assert.equal(states.offlineLoadingPartAnim, 'wavelo-pulse');
  assert.equal(states.offlineSuccessPartAnim, 'none');
  assert.equal(states.offlineSuccessColor, 'rgb(34, 197, 94)');
  assert.equal(states.offlineErrorColor, 'rgb(239, 68, 68)');

  assert.equal(states.saveLoadingAnim, 'wavelo-spin');
  assert.equal(states.saveSuccessAnim, 'none');
  assert.equal(states.saveSuccessColor, 'rgb(34, 197, 94)');
  assert.equal(states.saveErrorColor, 'rgb(239, 68, 68)');

  assert.equal(states.undoLoadingPartAnim, 'wavelo-drain');
  assert.equal(states.undoSuccessColor, 'rgb(34, 197, 94)');
  assert.equal(states.undoErrorColor, 'rgb(239, 68, 68)');

  assert.equal(states.handoffLoadingTravelAnim, 'wavelo-handoff-travel');
  assert.equal(states.handoffApprovalTravelAnim, 'none');
  assert.equal(states.handoffSuccessToolColor, 'rgb(34, 197, 94)');
  assert.equal(states.handoffErrorToolColor, 'rgb(239, 68, 68)');

  assert.equal(states.imageDevLoadingParts, 9);
  assert.equal(states.imageDevLoadingAnim, 'wavelo-tile-develop');
  assert.equal(states.imageDevPreviewAnim, 'none');
  assert.equal(states.imageDevPreviewOpacity, '0.18');
  assert.equal(states.imageDevSuccessAnim, 'none');
  assert.equal(states.imageDevSuccessColor, 'rgb(34, 197, 94)');
  assert.equal(states.imageDevErrorColor, 'rgb(239, 68, 68)');

  assert.equal(states.docExtractParts, 4);
  assert.equal(states.docExtractLoadingBeamAnim, 'wavelo-scan-beam');
  assert.equal(states.docExtractLoadingTokenAnim, 'wavelo-extract-token');
  assert.equal(states.docExtractSuccessBeamOpacity, '0');
  assert.equal(states.docExtractSuccessSchemaColor, 'rgb(34, 197, 94)');
  assert.equal(states.docExtractErrorDocColor, 'rgb(239, 68, 68)');

  assert.equal(states.videoPlayerParts, 4);
  assert.equal(states.videoPlayerLoadingBadgeAnim, 'wavelo-pulse');
  assert.equal(states.videoPlayerReadyBorderColor, 'rgb(34, 197, 94)');
  assert.equal(states.videoPlayerReadyBadgeColor, 'rgb(34, 197, 94)');
  assert.equal(states.videoPlayerErrorBorderColor, 'rgb(239, 68, 68)');

  assert.equal(states.transcodeParts, 3);
  assert.equal(states.transcodeReadyPart2Color, 'rgb(34, 197, 94)');
  assert.equal(states.transcodeErrorPart2Color, 'rgb(239, 68, 68)');

  assert.equal(states.docViewerParts, 4);
  assert.equal(states.docViewerReadyPart1Color, 'rgb(34, 197, 94)');
  assert.equal(states.docViewerErrorPart1Color, 'rgb(239, 68, 68)');

  assert.equal(states.eclipseParts, 3);
  assert.equal(states.galaxyParts, 4);
  assert.equal(states.nebulaParts, 3);
});

test('constellations render distinct astronomical star maps and connecting lines', async () => {
  const constellations = ['ursa-major', 'orion', 'cassiopeia', 'cygnus', 'ursa-minor'];
  const html = constellations
    .map((name) => `<div id="c-${name}">${renderLoader({ type: `constellation-${name}`, label: name }).html}</div>`)
    .join('');

  await setContentPage(html);

  const results = await page.evaluate(() => {
    const names = ['ursa-major', 'orion', 'cassiopeia', 'cygnus', 'ursa-minor'];
    return names.map((name) => {
      const el = document.querySelector(`#c-${name} .wavelo`);
      const before = getComputedStyle(el, '::before');
      const parts = Array.from(el.querySelectorAll('.wavelo__part'));
      const visibleParts = parts.filter((p) => getComputedStyle(p).display !== 'none');
      const firstStarLeft = getComputedStyle(parts[0]).left;
      return {
        name,
        attr: el.getAttribute('data-wavelo-constellation'),
        totalParts: parts.length,
        visibleParts: visibleParts.length,
        hasBeforeClip: before.clipPath !== 'none' && before.clipPath !== '',
        firstStarLeft
      };
    });
  });

  assert.equal(results.length, 5);
  for (const r of results) {
    assert.equal(r.attr, r.name);
    assert.equal(r.totalParts, 7);
    assert.ok(r.hasBeforeClip, `${r.name} must have a clip-path for connecting lines`);
  }
  assert.equal(results.find((r) => r.name === 'ursa-major').visibleParts, 7);
  assert.equal(results.find((r) => r.name === 'orion').visibleParts, 7);
  assert.equal(results.find((r) => r.name === 'cassiopeia').visibleParts, 5);
  assert.equal(results.find((r) => r.name === 'cygnus').visibleParts, 5);
  assert.equal(results.find((r) => r.name === 'ursa-minor').visibleParts, 7);

  const firstStarPositions = new Set(results.map((r) => r.firstStarLeft));
  assert.ok(firstStarPositions.size >= 4, 'Constellations must have unique star placements');
});

test('forced-colors active sets high contrast system colors and preserves part visibility', async () => {
  await page.emulateMedia({ forcedColors: 'active' });
  try {
    const html = `<div id="hc-test">${renderLoader({ type: 'ring', label: 'High contrast ring' }).html}</div>`;
    await setContentPage(html);
    const styles = await page.evaluate(() => {
      const el = document.querySelector('#hc-test .wavelo');
      const cs = getComputedStyle(el);
      return {
        forcedColorAdjust: cs.forcedColorAdjust,
        color: cs.getPropertyValue('--wavelo-color').trim(),
        skeletonBase: cs.getPropertyValue('--wavelo-skeleton-base').trim(),
        skeletonHighlight: cs.getPropertyValue('--wavelo-skeleton-highlight').trim()
      };
    });
    assert.equal(styles.forcedColorAdjust, 'none');
    assert.equal(styles.color, 'CanvasText');
    assert.equal(styles.skeletonBase, 'Canvas');
    assert.equal(styles.skeletonHighlight, 'Highlight');
  } finally {
    await page.emulateMedia({ forcedColors: 'none' });
  }
});
