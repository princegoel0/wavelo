// The configuration keys each design honours are measured, not guessed.
//
// Every key is applied to every design in Chromium and the rendered result is
// compared against the same design with defaults: computed geometry, borders,
// gradients, colours and animation declarations for the element, its parts and
// their pseudo-elements, plus the markup attributes the key changed. The inline
// `style` attribute is deliberately left out of the comparison — it echoes every
// configured token whether or not anything reads it.
//
// `registry.ts` reads the generated map, so the docs, the gallery and the adapter
// prop tables inherit a list that is true, and `npm run audit:customization`
// re-measures it in CI.
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { loaderRegistry, renderLoader } from '../packages/core/dist/index.js';
import { allStyles } from '../packages/core/dist/css/index.js';

const generatedPath = new URL('../packages/core/src/honoured-options.ts', import.meta.url);

/** Keys judged by how the design animates rather than by a style difference. */
const TIME_KEYS = ['duration', 'speed'];
const CONTROL_KEYS = ['paused', 'direction'];
const VISUAL_KEYS = new Set(['color', 'secondaryColor', 'backgroundColor', 'theme']);
/**
 * Keys that change markup or select the design, not a visual property, so they
 * are true for every design and are not measured: `label` writes `aria-label`,
 * `className` writes `class`, `data-testid` writes an attribute, `reducedMotion`
 * writes `data-wavelo-motion` (its effect depends on the operating-system
 * preference, which the earlier browser suite covers for all three modes),
 * `loading` removes the element and its stylesheet whatever the design, and
 * `style` is the general custom-property escape hatch.
 */
const STRUCTURAL = ['label', 'className', 'style', 'data-testid', 'reducedMotion', 'loading'];

const PROBES = {
  brand: { brand: { text: 'ACME', animation: 'bounce', indicator: 'bar', fontSize: 40, showValue: true } },
  size: { size: 300 },
  width: { width: 300 },
  height: { height: 60 },
  color: { color: '#ff0000' },
  secondaryColor: { secondaryColor: '#00ff00' },
  backgroundColor: { backgroundColor: '#0000ff' },
  speed: { speed: 4 },
  duration: { duration: '4s' },
  strokeWidth: { strokeWidth: 12 },
  theme: { theme: 'dark' },
  direction: { direction: 'reverse' },
  paused: { paused: true },
  value: { value: 70, max: 100 },
  max: { value: 40, max: 80 },
  labelledBy: { labelledBy: 'caption' },
  describedBy: { describedBy: 'hint' },
  valueText: { value: 70, max: 100, valueText: '70% done' },
  decorative: { decorative: true },
  count: { count: 4 },
  inline: { inline: true }
};

const PROPS = [
  'width', 'height', 'display', 'position', 'gap', 'gridTemplateColumns', 'flexDirection', 'alignItems', 'justifyContent',
  'strokeWidth', 'stroke',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'borderTopStyle', 'borderTopColor',
  'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'borderImageSource', 'borderRadius', 'backgroundImage',
  'backgroundColor', 'color', 'fill', 'opacity', 'transform', 'inset', 'clipPath', 'boxShadow', 'content',
  'verticalAlign', 'WebkitMaskImage', 'maskImage', 'counterReset', 'counterIncrement',
  'animationName', 'animationDuration', 'animationDirection', 'animationPlayState', 'animationDelay', 'animationIterationCount', 'animationTimeline'
];

/**
 * Pairs established by hand. If the measurement disagrees, the probe is broken and
 * this module refuses to generate anything.
 */
const SELF_CHECKS = [
  ['ring', 'strokeWidth', true],
  ['ring', 'secondaryColor', false],
  ['ring', 'paused', true],
  ['ring', 'size', true],
  ['circular', 'secondaryColor', true],
  ['skeleton-card', 'strokeWidth', false],
  ['skeleton-card', 'theme', true],
  ['progress-top', 'size', false],
  ['progress-top', 'width', false],
  ['progress-scroll', 'duration', false],
  ['progress-scroll', 'speed', false],
  ['progress-scroll', 'paused', true],
  ['progress-scroll', 'direction', true],
  // The view-driven bar belongs to neither the clock nor a caller-supplied value:
  // the browser decides from the element's own travel through the scrollport.
  ['progress-view', 'duration', false],
  ['progress-view', 'speed', false],
  ['progress-view', 'value', false],
  ['progress-view', 'paused', true],
  ['progress-view', 'direction', true],
  ['scroll-horizontal', 'duration', false],
  ['scroll-horizontal', 'speed', false],
  ['scroll-horizontal', 'value', false],
  ['scroll-horizontal', 'paused', true],
  ['scroll-horizontal', 'direction', true],
  ['scroll-chapters', 'duration', false],
  ['scroll-chapters', 'speed', false],
  ['scroll-chapters', 'value', false],
  ['scroll-chapters', 'paused', true],
  ['scroll-chapters', 'direction', true],
  ['progress-signal', 'value', true],
  ['progress-signal', 'duration', false],
  ['progress-path', 'value', true],
  ['progress-path', 'duration', false],
  ['progress-path', 'strokeWidth', true],
  ['progress-bar', 'value', true],
  ['progress-bar', 'duration', false],
  ['dot-matrix', 'size', true],
  // A design may pin a size to its shape, but it must not silently cap a size the
  // caller gave it: these are the boxes whose floors and ceilings became defaults.
  ['dot-matrix', 'width', true],
  ['progress-bar', 'height', true],
  ['skeleton-line', 'height', true],
  ['skeleton-card', 'height', true],
  ['progress-top', 'height', true],
  ['ring', 'labelledBy', true],
  ['ring', 'decorative', true],
  ['ring', 'valueText', false],
  ['progress-bar', 'valueText', true],
  // `count` only reaches the designs built from repeating tracks.
  ['skeleton-line', 'count', true],
  ['skeleton-card', 'count', true],
  ['progress-steps', 'count', true],
  ['skeleton-avatar', 'count', false],
  ['image-placeholder', 'count', false],
  ['ring', 'count', false],
  // `inline` aligns an inline-level box and gives a block or grid box an inline
  // twin; a fixed overlay is on nobody's text line, so it changes nothing there.
  ['ring', 'inline', true],
  ['skeleton-line', 'inline', true],
  ['skeleton-card', 'inline', true],
  ['progress-scroll', 'inline', true],
  ['fullscreen', 'inline', false],
  // The tranche added with the streaming lane. Two of the new designs carve their ring
  // out of a conic gradient with a mask, so a stroke that never touches a border still
  // has to be measured as honoured — which is why the mask is one of the properties.
  ['comet-orbit', 'strokeWidth', true],
  ['neon-ring', 'strokeWidth', true],
  ['thinking-glow', 'strokeWidth', true],
  ['token-stream', 'strokeWidth', true],
  ['trip-orbit', 'strokeWidth', true],
  ['stream-cursor', 'strokeWidth', false],
  ['liquid-blob', 'duration', true],
  ['neural-grid', 'size', true],
  ['ai-shimmer', 'theme', true],
  ['typing-dots', 'count', false],
  ['ai-shimmer', 'count', false],
  ['skeleton-inbox', 'count', true],
  ['skeleton-inbox', 'height', false],
  ['skeleton-code', 'strokeWidth', false],
  // The progress tranche. A counted bar is the interesting case: its number is drawn by
  // a CSS counter, whose computed `content` never resolves, so the probe reads the
  // counter-reset that consumes the registered integer instead — which only a design
  // that actually uses the token can report.
  ['progress-count', 'value', true],
  ['progress-label-inline', 'valueText', true],
  ['progress-ai-generate', 'value', false],
  ['progress-ai-generate', 'duration', true],
  ['progress-battery', 'duration', false],
  ['progress-battery', 'strokeWidth', true],
  ['progress-half-ring', 'strokeWidth', true],
  ['progress-half-ring', 'value', true],
  ['progress-wave-fill', 'value', true],
  ['progress-wave-fill', 'duration', true],
  ['progress-dots-fill', 'count', true],
  ['progress-multi-step', 'count', true],
  ['progress-upload-multi', 'count', true],
  ['progress-orbit-fill', 'count', true],
  ['progress-skill', 'value', true],
  // The motion tranche. Anything whose shape is pinned by its own name must refuse
  // `count`, and a design that reads the stroke for something other than a border —
  // a constellation's line, a clock hand's width — still has to report it.
  ['rubber-band', 'strokeWidth', true],
  ['clock-spinner', 'secondaryColor', true],
  ['clock-spinner', 'duration', true],
  ['solar-system', 'secondaryColor', true],
  ['constellation', 'strokeWidth', true],
  ['heartbeat', 'strokeWidth', false],
  ['heartbeat', 'width', true],
  ['sand-timer', 'strokeWidth', false],
  ['eye-blink', 'height', true],
  ['metronome', 'width', true],
  ['breathing', 'width', true],
  ['pendulum', 'count', false],
  ['fireflies', 'count', false],
  ['fire-rise', 'color', false],
  ['skeleton-line', 'color', false],
  ['prism-refraction', 'color', false],
  ['dot-matrix', 'secondaryColor', false],
  ['typing-dots', 'secondaryColor', false],
  ['image-placeholder', 'backgroundColor', false],
  ['coin-flip', 'secondaryColor', true],
  ['constellation', 'secondaryColor', true],
  ['ring', 'color', true],
  ['skeleton-line', 'theme', true]
];

async function fingerprintPage(browser, overrides) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  try {
    const body = loaderRegistry
      .map((design) => {
        const config = { type: design.id, label: design.name };
        if (overrides) Object.assign(config, overrides);
        return `<div data-id="${design.id}">${renderLoader(config).html}</div>`;
      })
      .join('');
    await page.setContent(`<!doctype html><html><head><style>${allStyles}body{margin:0}</style></head><body>${body}</body></html>`);
    // A scroll- or view-driven animation is sampled while frames render, so reading in
    // the task that set the content catches some loads before the first sample and
    // others after it. The frozen transform then differs between two identical pages,
    // and the probe credits a key that no rule actually reads. Let two frames land from
    // the same scroll offset before pausing anything.
    await page.evaluate(
      () =>
        new Promise((settle) => {
          window.scrollTo(0, 0);
          requestAnimationFrame(() => requestAnimationFrame(settle));
        })
    );
    const cells = await page.evaluate((propertyList) => {
      // A scroll-driven animation takes its progress from its timeline, and
      // assigning it a numeric currentTime throws, so only document-timeline
      // animations are wound back; pausing already holds the scroll-driven one.
      for (const animation of document.getAnimations()) {
        animation.pause();
        if (animation.timeline === document.timeline) animation.currentTime = 0;
      }
      const read = (element, pseudo) => {
        const style = getComputedStyle(element, pseudo ?? null);
        return propertyList.map((property) => style[property]).join('|');
      };
      const cells = {};
      for (const wrap of document.querySelectorAll('[data-id]')) {
        const root = wrap.querySelector('.wavelo');
        const parts = [...root.querySelectorAll('*')];
        const elements = [[root, null], [root, '::before'], [root, '::after']];
        for (const part of parts) elements.push([part, null], [part, '::before'], [part, '::after']);
        const own = document.getAnimations().filter((animation) => {
          const target = animation.effect?.target;
          if (!target) return false;
          const host = target.hostElement ?? target;
          return host === root || root.contains(host);
        });
        const animates = elements.some(([element, pseudo]) => getComputedStyle(element, pseudo ?? null).animationName !== 'none');
        const scrollDriven = own.some((animation) => animation.timeline !== document.timeline);
        cells[wrap.dataset.id] = {
          render: elements.map(([element, pseudo]) => read(element, pseudo)).join('##'),
          // Attributes the key can genuinely change. `style` echoes every token the
          // renderer was handed whether or not anything reads it, `class` names the
          // mechanism a key switches on (its effect is still caught by the computed
          // styles), and `data-wavelo-theme`/`data-wavelo-motion` are mechanism too.
          attributes: [...root.attributes]
            .filter((attribute) => attribute.name !== 'style' && attribute.name !== 'class' && !attribute.name.startsWith('data-wavelo-'))
            .map((attribute) => `${attribute.name}=${attribute.value}`)
            .sort()
            .join(' '),
          animates,
          scrollDriven
        };
      }
      return cells;
    }, PROPS);
    return cells;
  } finally {
    await page.close();
  }
}

async function measureVisualKey(browser, overrides) {
  const baseline = {};
  const variant = {};
  for (const design of loaderRegistry) {
    const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
    try {
      const baseConfig = { type: design.id, label: design.name };
      const variantConfig = { ...baseConfig, ...overrides };
      const wrap = (kind, config) => `<div data-kind="${kind}" style="position:fixed;left:0;top:0;width:400px;height:400px;visibility:hidden">${renderLoader(config).html}</div>`;
      await page.setContent(`<!doctype html><html><head><style>${allStyles}body{margin:0}</style></head><body>${wrap('baseline', baseConfig)}${wrap('variant', variantConfig)}</body></html>`);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const baselineFrames = [];
      const variantFrames = [];
      for (const phase of [0, .37, .73]) {
        await page.evaluate((fraction) => {
          for (const animation of document.getAnimations()) {
            animation.pause();
            const duration = animation.effect?.getComputedTiming().duration;
            if (typeof duration === 'number' && Number.isFinite(duration)) animation.currentTime = duration * fraction;
          }
        }, phase);
        await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        // Both instances share one document and timeline, so a phase cannot drift between them.
        for (const [kind, frames] of [['baseline', baselineFrames], ['variant', variantFrames]]) {
          await page.evaluate((visible) => {
            for (const element of document.querySelectorAll('[data-kind]')) element.style.visibility = element.dataset.kind === visible ? 'visible' : 'hidden';
          }, kind);
          frames.push(await page.screenshot());
        }
      }
      baseline[design.id] = createHash('sha256').update(Buffer.concat(baselineFrames)).digest('hex');
      variant[design.id] = createHash('sha256').update(Buffer.concat(variantFrames)).digest('hex');
    } finally {
      await page.close();
    }
  }
  return { baseline, variant };
}

/** Maps design id to the configuration keys that measurably change its render. */
export async function measureHonouredKeys(browser) {
  const baseline = await fingerprintPage(browser, null);
  const table = Object.fromEntries(loaderRegistry.map((design) => [design.id, new Set(STRUCTURAL)]));

  for (const [key, overrides] of Object.entries(PROBES)) {
    const visual = VISUAL_KEYS.has(key);
    const measured = visual ? await measureVisualKey(browser, overrides) : await fingerprintPage(browser, overrides);
    for (const design of loaderRegistry) {
      if (visual) {
        if (measured.baseline[design.id] !== measured.variant[design.id]) table[design.id].add(key);
        continue;
      }
      const before = baseline[design.id];
      const after = measured[design.id];
      if (TIME_KEYS.includes(key)) {
        const changed = before.render !== after.render || before.attributes !== after.attributes;
        if (before.animates && !before.scrollDriven && changed) table[design.id].add(key);
      } else if (CONTROL_KEYS.includes(key)) {
        const changed = before.render !== after.render || before.attributes !== after.attributes;
        if (before.animates && changed) table[design.id].add(key);
      } else if (before.render !== after.render || before.attributes !== after.attributes) {
        table[design.id].add(key);
      }
    }
  }

  const serializable = Object.fromEntries(Object.entries(table).map(([id, keys]) => [id, [...keys].sort()]));
  const failures = SELF_CHECKS.filter(([id, key, expectHonoured]) => serializable[id]?.includes(key) !== expectHonoured);
  if (failures.length) {
    throw new Error(`customization probe disagrees with hand-measured cases: ${failures.map(([id, key, expect]) => `${id}/${key} expected ${expect ? 'honoured' : 'inert'}`).join('; ')}`);
  }
  return serializable;
}

const serialize = (table) => {
  const names = [...new Set(Object.values(table).flat())].sort();
  if (names.length > 31) throw new Error(`the honoured-options bitset supports at most 31 keys, have ${names.length}`);
  const position = new Map(names.map((name, index) => [name, index]));
  const encode = (keys) => {
    let value = 0;
    for (const key of keys) value |= 1 << position.get(key);
    return (value >>> 0).toString(16).padStart(Math.ceil(names.length / 4), '0');
  };
  const encoded = Object.fromEntries(Object.entries(table).map(([id, keys]) => [id, encode(keys)]));
  return `// GENERATED by scripts/honoured-options.mjs from a Chromium render of every design.
// Do not edit: \`npm run audit:customization\` re-measures it and fails when it drifts.

/**
 * Every configuration key, in the order the bits below address them. Each design
 * maps to a hex bitset of the keys that measurably change its render, so the whole
 * table costs a few hundred bytes instead of repeating key names 82 times.
 */
export const honouredKeyNames: readonly string[] = ${JSON.stringify(names)};

/** Bitset per catalog id; \`registry.ts\` decodes it into \`LoaderDefinition.options\`. */
export const honouredOptions: Readonly<Record<string, string>> = ${JSON.stringify(encoded, null, 1).replace(/\n/g, '\n  ')};
`;
};

export async function writeHonouredOptions(browser) {
  const table = await measureHonouredKeys(browser);
  const content = serialize(table);
  const current = await readFile(generatedPath, 'utf8').catch(() => '');
  if (current === content) return { changed: false, designs: Object.keys(table).length };
  await writeFile(generatedPath, content, 'utf8');
  return { changed: true, designs: Object.keys(table).length };
}

export async function checkHonouredOptions(browser) {
  const table = await measureHonouredKeys(browser);
  const committed = await readFile(generatedPath, 'utf8').catch(() => undefined);
  if (committed === undefined) throw new Error('packages/core/src/honoured-options.ts is missing; run npm run catalog:generate');
  const normalize = (text) => text.replace(/\r\n/g, '\n');
  const matches = normalize(committed) === normalize(serialize(table));
  const drift = [];
  const names = JSON.parse(committed.match(/honouredKeyNames[^=]*=\s*(\[[^\]]*\])/)?.[1] ?? '[]');
  const encoded = JSON.parse(committed.match(/honouredOptions[^=]*=\s*(\{[\s\S]*?\});/)?.[1] ?? '{}');
  for (const [id, keys] of Object.entries(table)) {
    const previous = names.filter((_, index) => (Number.parseInt(encoded[id], 16) & (2 ** index)) !== 0);
    const added = keys.filter((key) => !previous.includes(key));
    const removed = previous.filter((key) => !keys.includes(key));
    if (added.length || removed.length) drift.push({ id, added, removed });
  }
  return { matches, table, drift };
}

const isCli = process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/honoured-options.mjs');
if (isCli) {
  const browser = await chromium.launch();
  try {
    if (process.argv.includes('--check')) {
      const result = await checkHonouredOptions(browser);
      if (!result.matches) {
        console.error('honoured-options.ts does not match what Chromium renders; run npm run catalog:generate');
        for (const row of result.drift.slice(0, 20)) {
          console.error(`  ${row.id}: +[${row.added.join(', ')}] -[${row.removed.join(', ')}]`);
        }
        process.exitCode = 1;
      } else {
        console.log(`honoured options match the render: ${Object.keys(result.table).length} designs`);
      }
    } else {
      const result = await writeHonouredOptions(browser);
      console.log(`honoured options ${result.changed ? 'rewritten' : 'unchanged'} for ${result.designs} designs`);
    }
  } finally {
    await browser.close();
  }
}
