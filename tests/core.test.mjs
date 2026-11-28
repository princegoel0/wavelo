import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { brandPresetIds, brandPresets, configFromAttributes, getCanonicalLoaderDefinition, loaderAttributes, loaderConfigKeys, loaderRegistry, presetRegistry, renderLoader, renderStylesheets, LoaderConfigurationError } from '../packages/core/dist/index.js';

test('brand text is escaped, segmented and labelled consistently', () => {
  const text = 'A👩‍💻e\u0301 & <x>';
  const r = renderLoader({ type: 'brand-loader', brand: { text, caption: '<img src=x>', fontFamily: '"My Font", sans-serif' } });
  assert.ok(r.html.includes('👩‍💻</span>') && r.html.includes('e\u0301</span>'));
  assert.ok(r.html.includes('&lt;img src=x&gt;') && !r.html.includes('<img'));
  assert.match(r.html, /role="status"/);
  assert.match(r.html, /aria-label="A👩‍💻é &amp; &lt;x&gt; loading"/);
  assert.match(r.html, /font-family:&quot;My Font&quot;, sans-serif/);
  const p = renderLoader({ type: 'brand-loader', value: 25, max: 50, brand: { showValue: true } });
  assert.match(p.html, /role="progressbar"/);
  assert.match(p.html, /aria-valuenow="25"/);
  assert.match(p.html, />50%<\/span>/);
  assert.match(p.html, /--brand-progress:0.5/);
  assert.doesNotMatch(renderLoader({ type: 'brand-loader', decorative: true }).html, /role="status"/);
  assert.equal(renderLoader({ type: 'brand-loader', loading: false }).html, '');
});

test('brand validation rejects invalid configuration and preserves attribute objects', async () => {
  for (const brand of [null, [], 'ACME', { animation: 'unknown' }, { indicator: 'svg' }, { amplitude: Infinity }, { delay: -1 }, { stagger: 3 }, { fontSize: -2 }, { fontFamily: 'serif; color:red' }, { textColor: 'red;display:none' }, { easing: 'cubic-bezier(2,0,0,1)' }, { text: 'a'.repeat(81) }, { text: 'a\nb' }, { showValue: 'true' }, { unknown: 1 }]) {
    assert.throws(() => renderLoader({ type: 'brand-loader', brand }), LoaderConfigurationError);
  }
  assert.throws(() => configFromAttributes({ brand: '{bad' }));
  assert.deepEqual(configFromAttributes({ brand: '{"text":"ACME","showValue":true}' }).brand, { text: 'ACME', showValue: true });
  const { mergeWaveloConfig } = await import('../packages/core/dist/index.js');
  assert.deepEqual(mergeWaveloConfig({ brand: { text: 'ACME', fontWeight: 700 } }, { brand: { animation: 'pulse', text: undefined } }).brand, { text: 'ACME', fontWeight: 700, animation: 'pulse' });
  const joined = renderLoader({ type: 'brand-loader', brand: { text: 'مرحبا', animation: 'shimmer' } });
  assert.match(joined.html, />مرحبا<\/span>/);
});

test('named brand presets resolve as one-word types and explicit brand options win', () => {
  assert.deepEqual(brandPresetIds, ['brand-minimal', 'brand-wave', 'brand-pulse', 'brand-shimmer', 'brand-typewriter', 'brand-progress']);
  assert.equal(Object.isFrozen(brandPresets), true);
  assert.ok(brandPresetIds.every((id) => Object.isFrozen(brandPresets[id])));
  for (const id of brandPresetIds) {
    const result = renderLoader({ type: id, brand: { text: 'ACME' } });
    assert.equal(result.definition.id, 'brand-loader', `${id} must render the brand loader`);
    assert.equal(result.resolution, 'preset', `${id} must resolve as a preset`);
    assert.equal(result.fallback, false);
    assert.match(result.html, /aria-label="ACME loading"/);
  }

  const minimal = renderLoader({ type: 'brand-minimal' });
  assert.match(minimal.html, /data-animation="none"/);
  assert.doesNotMatch(minimal.html, /wavelo__brand-indicator/);

  const overridden = renderLoader({ type: 'brand-wave', brand: { text: 'ACME', animation: 'pulse', indicator: 'none', fontWeight: 500 } });
  assert.match(overridden.html, /data-animation="pulse"/);
  assert.doesNotMatch(overridden.html, /wavelo__brand-indicator/);
  assert.match(overridden.html, /font-weight:500/);

  const progress = renderLoader({ type: 'brand-progress', value: 25, max: 100 });
  assert.match(progress.html, /role="progressbar"/);
  assert.match(progress.html, />25%<\/span>/);
});

test('catalog has distinct metadata and required categories', () => {
  assert.ok(new Set(loaderRegistry.map((loader) => loader.id)).size >= 60);
  const active = loaderRegistry.filter((loader) => !loader.deprecated);
  assert.ok(active.length >= 60);
  assert.equal(new Set(active.map((loader) => loader.visualSignature)).size, active.length);
  for (const loader of loaderRegistry.filter((loader) => loader.deprecated)) {
    assert.ok(loader.aliasOf);
    assert.ok(loaderRegistry.some((candidate) => candidate.id === loader.aliasOf && !candidate.deprecated));
  }
  for (const category of ['spinner', 'dots', 'bars', 'skeleton', 'progress', 'application', 'ai']) {
    assert.ok(loaderRegistry.some((loader) => loader.category === category));
  }
});

test('every design is labelled with the dimension its own motion runs in', async () => {
  const { allStyles } = await import('../packages/core/dist/css/index.js');
  const sheet = allStyles;
  const threeD = /rotate3d|rotateX\(|rotateY\(|translateZ\(|perspective\(/;
  // Keyframe bodies nest (every stop is a block), so a non-greedy match would capture
  // the first stop only. Count braces instead.
  const framesWithDepth = new Set();
  for (let at = sheet.indexOf('@keyframes'); at !== -1; at = sheet.indexOf('@keyframes', at + 1)) {
    const name = /^@keyframes\s+([a-z0-9-]+)/.exec(sheet.slice(at))?.[1];
    if (!name) continue;
    let cursor = sheet.indexOf('{', at) + 1;
    let depth = 1;
    let body = '';
    for (; cursor < sheet.length && depth; cursor++) {
      const character = sheet[cursor];
      if (character === '{') depth++;
      else if (character === '}') depth--;
      else body += character;
    }
    if (threeD.test(body)) framesWithDepth.add(name);
  }
  for (const loader of loaderRegistry) {
    assert.ok(['2d', '3d'].includes(loader.dimension), `${loader.id} has invalid dimension: ${loader.dimension}`);
    // Animated depth frames and static perspective/axis transforms both describe a 3D
    // render, so descendant rules count as well as the root's own animation names.
    const rules = [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, selector]) => selector.includes(`.wavelo--${loader.id}`))
      .map(([, , body]) => body).join(';');
    const animated = [...rules.matchAll(/animation(?:-name)?:\s*(?:var\([^)]*\)\s*,\s*)?([a-z][a-z0-9-]*)/g)]
      .map(([, name]) => name)
      .filter((name) => name.startsWith('wavelo-'));
    const deep = animated.some((name) => framesWithDepth.has(name));
    assert.equal(loader.dimension, deep ? '3d' : '2d', `${loader.id} animates ${animated.join(', ')} → ${deep ? '3d' : '2d'}, labelled ${loader.dimension}`);
  }
  const labelled = loaderRegistry.filter((loader) => loader.dimension === '3d').map((loader) => loader.id).sort();
  assert.deepEqual(labelled, ['atom-orbital', 'aurora-borealis', 'black-hole-accretion', 'coin-flip', 'crystal-cluster', 'cube', 'cylindrical-wave', 'dna-decode', 'dna-double-helix', 'ellipse', 'folding-squares', 'gyroscope', 'helix', 'hologram-pyramid', 'isometric-deck', 'liquid-mercury', 'magnetic-field', 'mobius-band', 'prism-refraction', 'quantum-superposition', 'rotating-square', 'solar-system', 'sphere-lattice', 'tesseract', 'torus-ring', 'vortex-tunnel', 'voxel-cluster'], 'the 3D set changed; update the gallery filter copy and the PRD taxonomy note with it');
});

test('the generated ID list matches the catalog', async () => {
  const { loaderIds } = await import('../packages/core/dist/ids.js');
  assert.deepEqual([...loaderIds].sort(), loaderRegistry.map((loader) => loader.id).sort());
});

test('every catalog ID renders its own design', () => {
  // The catalog used to carry 12 deprecated aliases that borrowed another
  // design's appearance while keeping a name that promised something else:
  // "Four dots" rendered three, "Thick stroke" rendered a 3px ring, "Dot matrix"
  // rendered three dots in a row. Every ID now has its own implementation, and
  // the browser suite asserts that no two designs render identically.
  assert.equal(loaderRegistry.filter((loader) => loader.deprecated).length, 0);
  assert.equal(loaderRegistry.filter((loader) => loader.aliasOf).length, 0);
  assert.equal(new Set(loaderRegistry.map((loader) => loader.id)).size, loaderRegistry.length);
  const markup = new Set(loaderRegistry.map((loader) => renderLoader({ type: loader.id, label: loader.name }).html));
  assert.equal(markup.size, loaderRegistry.length, 'two IDs render identical markup');
  for (const definition of loaderRegistry) {
    const result = renderLoader({ type: definition.id, label: definition.name });
    assert.equal(result.definition.id, definition.id);
    assert.equal(result.fallback, false, definition.id);
  }
});

test('designs whose names promise a count render that many parts', () => {
  const counts = {
    'three-dots': 3,
    'dot-matrix': 9,
    'grid-pulse': 4,
    'expanding-dot': 1,
    'dotted-circle': 8,
    helix: 18,
    'skeleton-card': 3,
    'skeleton-table': 6,
    'progress-steps': 5,
    'typing-dots': 3,
    'trip-orbit': 3,
    'neural-grid': 9,
    'thinking-glow': 1,
    'stream-cursor': 1,
    'comet-orbit': 1,
    'ai-shimmer': 3,
    radar: 3,
    'skeleton-chat': 3,
    'skeleton-metric': 3,
    'progress-dots-fill': 5,
    'progress-multi-step': 5,
    'progress-orbit-fill': 6,
    'progress-signal': 5,
    'progress-path': 1,
    'scroll-chapters': 3,
    'progress-upload-multi': 3,
    'progress-ai-generate': 1,
    pendulum: 1,
    constellation: 7,
    fireflies: 10,
    'solar-system': 5,
    'bubble-rise': 8,
    breathing: 1,
    heartbeat: 1,
    'skeleton-product-card': 4,
    'skeleton-product-page': 5,
    'skeleton-cart': 4,
    'skeleton-review': 4,
    'skeleton-chart-bar': 5,
    'skeleton-chart-line': 4,
    'skeleton-chart-donut': 3,
    'skeleton-data-table': 6,
    'skeleton-kanban': 6,
    'skeleton-timeline': 4,
    'skeleton-calendar': 7,
    'success-ring': 1,
    'error-shake': 1,
    'button-confirm': 3,
    'skeleton-sidebar': 5,
    'skeleton-notification': 4,
    'skeleton-command': 5,
    'skeleton-feed': 5,
    'skeleton-filter-panel': 5,
    'skeleton-map': 4,
    'page-skeleton': 5,
    'toast-loading': 2,
    'drag-drop-pulse': 1,
    'offline-dot': 1,
    'save-indicator': 1,
    'undo-progress': 1
  };
  for (const [id, expected] of Object.entries(counts)) {
    const result = renderLoader({ type: id, value: 50, max: 100, label: id });
    const actual = (result.html.match(/wavelo__part/g) ?? []).length;
    assert.equal(actual, expected, `${id} renders ${actual} parts, its name promises ${expected}`);
  }
  assert.match(renderLoader({ type: 'svg-star', label: 'star' }).html, /<svg[^>]*class="wavelo__part"/);
});

test('rendering is deterministic and accessible when labelled', () => {
  const result = renderLoader({ type: 'orbiting-dots', label: 'Loading data', size: 48 });
  assert.match(result.html, /role="status"/);
  assert.match(result.html, /aria-label="Loading data"/);
  assert.equal(result.html, renderLoader({ type: 'orbiting-dots', label: 'Loading data', size: 48 }).html);
  assert.match(result.css, /prefers-reduced-motion/);
});

test('an unlabelled design is hidden from assistive technology', () => {
  const result = renderLoader({ type: 'ring' });
  assert.match(result.html, /aria-hidden="true"/);
  assert.doesNotMatch(result.html, /role=/);
});

test('progress values use supplied measurements only', () => {
  const result = renderLoader({ type: 'progress-bar', value: 25, max: 50, label: 'Uploading' });
  assert.match(result.html, /aria-valuenow="25"/);
  assert.match(result.html, /aria-valuemax="50"/);
  assert.match(result.html, /role="progressbar"/);
  assert.match(result.html, /--wavelo-progress:50%/);
});

test('unsafe configuration is rejected', () => {
  assert.throws(() => renderLoader({ type: 'inline', color: '<script>' }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'inline', style: { '--wavelo-color': 'red;' } }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'inline', duration: 'expression(alert(1))' }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'inline', max: 0 }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'inline', theme: 'sepia' }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'inline', ['data-on click']: 'x' }), LoaderConfigurationError);
});

test('unknown options and renderer-owned data attributes are rejected', () => {
  for (const config of [{ colour: '#fff' }, { variant: 'ring' }, { typo: true }]) {
    assert.throws(() => renderLoader({ type: 'inline', ...config }), LoaderConfigurationError);
  }
  for (const key of ['data-wavelo-motion', 'data-wavelo-theme', 'data-wavelo-fallback', 'data-wavelo-value-text', 'data-wavelo-error', 'data-wavelo-style', 'data-wavelo-route-progress', 'data-wavelo-step']) {
    assert.throws(() => renderLoader({ type: 'inline', [key]: 'spoofed' }), LoaderConfigurationError, key);
  }
  assert.match(renderLoader({ type: 'success-ring', 'data-wavelo-state': 'success' }).html, /data-wavelo-state="success"/);
  assert.match(renderLoader({ type: 'constellation', 'data-wavelo-constellation': 'orion' }).html, /data-wavelo-constellation="orion"/);
});

test('configuration values cannot break out of an attribute', () => {
  const result = renderLoader({ type: 'inline', label: '"><script>alert(1)</script>', 'data-note': '"a\'b"' });
  assert.doesNotMatch(result.html, /<script/);
  assert.match(result.html, /aria-label="&quot;&gt;&lt;script&gt;alert\(1\)&lt;\/script&gt;"/);
  assert.match(result.html, /data-note="&quot;a&#39;b&quot;"/);
});

test('every supported configuration key reaches the rendered element', () => {
  const cases = [
    ['size', { size: 48 }, '--wavelo-size:48px'],
    ['width', { width: 44 }, '--wavelo-width:44px'],
    ['height', { height: 22 }, '--wavelo-height:22px'],
    ['color', { color: '#010203' }, '--wavelo-color:#010203'],
    ['secondaryColor', { secondaryColor: '#020304' }, '--wavelo-secondary-color:#020304'],
    ['backgroundColor', { backgroundColor: '#030405' }, '--wavelo-background:#030405'],
    ['speed', { speed: 2 }, '--wavelo-duration:0.5s'],
    ['duration', { duration: '2s' }, '--wavelo-duration:2s'],
    ['strokeWidth', { strokeWidth: 7 }, '--wavelo-stroke:7px'],
    ['theme', { theme: 'dark' }, 'data-wavelo-theme="dark"'],
    ['direction', { direction: 'reverse' }, '--wavelo-direction:reverse'],
    ['paused', { paused: true }, '--wavelo-play-state:paused'],
    ['label', { label: 'Working' }, 'aria-label="Working"'],
    ['className', { className: 'demo-case' }, 'demo-case'],
    ['style', { style: { '--wavelo-radius': '9px' } }, '--wavelo-radius:9px'],
    ['reducedMotion', { reducedMotion: 'never' }, 'data-wavelo-motion="never"'],
    ['data-testid', { 'data-testid': 'loader' }, 'data-testid="loader"'],
    ['data-*', { 'data-analytics': 'section-a' }, 'data-analytics="section-a"'],
    ['value', { value: 25 }, 'aria-valuenow="25"'],
    ['max', { value: 25, max: 50 }, 'aria-valuemax="50"']
  ];
  for (const [key, config, marker] of cases) {
    const result = renderLoader({ type: 'progress-bar', max: 100, label: 'Loading', ...config });
    assert.ok(result.html.includes(marker), `${key} did not reach the markup: ${result.html}`);
  }
});

test('className accepts the strings real stylesheets emit and refuses the ones that matter', () => {
  // The whitelist used to be letters, digits, space, dash and underscore, so every Tailwind
  // variant and every arbitrary value threw a LoaderConfigurationError — the single most common
  // way a consumer styles a loader. These are the shapes that have to work.
  const accepted = [
    'ring',
    'p-2 -mt-1',
    'text-indigo-600',
    'dark:text-indigo-400',
    'md:size-6',
    'group-hover:opacity-50',
    '[--wavelo-size:24px]',
    'lg:[--wavelo-size:3rem]',
    'bg-red-500/50',
    '!flex',
    'top-0.5',
    'data-[state=open]:opacity-50',
    '@container',
    'motion-safe:animate-none',
    '[mask-image:linear-gradient(90deg,#fff,transparent)]'
  ];
  for (const className of accepted) {
    const result = renderLoader({ type: 'ring', className, label: 'Loading' });
    assert.ok(result.html.includes(`class="wavelo wavelo--ring wavelo--ring ${className}"`), `rejected a valid class string: ${className}`);
  }

  // What stays refused: characters that could end an attribute or start a tag, separators no
  // class can contain, and anything past the length cap. Arbitrary *selector* variants need `&`
  // and `>`, so they belong on a wrapper element — that trade is deliberate, not an oversight.
  const refused = ['a"b', "a'b", 'a<b', 'a>b', 'a&b', 'a\\b', 'a\nb', 'a;b', 'a{b}', 'a|b', 'a+b', 'a`b', 'a\tb', 'x'.repeat(257)];
  for (const className of refused) {
    assert.throws(
      () => renderLoader({ type: 'ring', className, label: 'Loading' }),
      LoaderConfigurationError,
      `accepted a class that should be refused: ${JSON.stringify(className)}`
    );
  }
});

test('loaderConfigKeys covers the whole documented configuration surface', () => {
  assert.deepEqual([...loaderConfigKeys].sort(), [
    'backgroundColor', 'brand', 'className', 'color', 'count', 'data-testid', 'decorative', 'describedBy', 'direction',
    'duration', 'height', 'inline', 'label', 'labelledBy', 'loading', 'max', 'paused', 'reducedMotion',
    'secondaryColor', 'size', 'speed', 'strokeWidth', 'style', 'theme', 'type', 'value', 'valueText', 'width'
  ]);
  assert.equal(loaderAttributes.length, loaderConfigKeys.length);
  assert.ok(loaderAttributes.includes('secondary-color'));
  assert.ok(loaderAttributes.includes('data-testid'));
  assert.ok(loaderAttributes.includes('labelled-by'), 'the accessibility keys need attribute forms');
  assert.ok(loaderAttributes.includes('value-text'));
  assert.ok(loaderAttributes.includes('loading'), 'visibility binding needs an attribute form');
  assert.ok(loaderAttributes.includes('count'));
  assert.ok(loaderAttributes.includes('inline'));
});

test('an unknown type renders the default design and reports the substitution', () => {
  const result = renderLoader({ type: 'definitely-not-a-design', label: 'Loading' });
  assert.equal(result.fallback, true);
  assert.equal(result.definition.id, 'inline');
  assert.match(result.html, /data-wavelo-fallback="definitely-not-a-design"/, 'the substitution must be visible in the markup');
  assert.equal(renderLoader({ label: 'Loading' }).fallback, false);
  assert.doesNotMatch(renderLoader({ label: 'Loading' }).html, /data-wavelo-fallback/, 'no type asked, nothing to report');
  assert.doesNotMatch(renderLoader({ type: 'inline', label: 'Loading' }).html, /data-wavelo-fallback/, 'the default design by name is not a substitution');
  assert.doesNotMatch(renderLoader({ type: 'download-progress', label: 'Loading' }).html, /data-wavelo-fallback/, 'a preset that resolved must not be flagged');
  // The requested value is whatever the caller typed, so it goes through the same
  // escaping as every other attribute rather than into the markup raw.
  assert.match(renderLoader({ type: '"><script', label: 'Loading' }).html, /data-wavelo-fallback="&quot;&gt;&lt;script"/);
});

test('every registered design renders its own stable identity', () => {
  for (const definition of loaderRegistry) {
    const result = renderLoader({ type: definition.id, label: definition.name });
    assert.equal(result.fallback, false, definition.id);
    assert.match(result.html, new RegExp(`wavelo--${getCanonicalLoaderDefinition(definition).id}`));
    assert.match(result.html, /aria-label=/);
  }
});

test('each design ships only its own stylesheet slice', () => {
  const ring = renderLoader({ type: 'ring' });
  const card = renderLoader({ type: 'skeleton-card' });
  assert.ok(ring.css.length < card.css.length + 4000, 'ring slice unexpectedly large');
  assert.doesNotMatch(ring.css, /\.wavelo--skeleton-card/);
  assert.doesNotMatch(card.css, /\.wavelo--ring\{/);
  assert.match(ring.css, /:where\(\.wavelo\)\{/);
  assert.match(card.css, /:where\(\.wavelo\)\{/);
});

test('every determinate design exposes progressbar semantics, and only those do', () => {
  const determinate = loaderRegistry.filter((loader) => loader.kind === 'progress');
  // The count is derived, not pinned: what matters is that the set is the progress
  // family and that semantics follow `supportsProgress`, which is what the loop below
  // asserts for every member and for twenty designs outside the family.
  assert.ok(determinate.length >= 7, `the progress family shrank to ${determinate.length}`);
  for (const definition of determinate) {
    const result = renderLoader({ type: definition.id, value: 40, max: 80, label: 'Working' });
    assert.match(result.html, /role="progressbar"/, definition.id);
    assert.match(result.html, /aria-valuenow="40"/, definition.id);
    assert.match(result.html, /aria-valuemax="80"/, definition.id);
    assert.ok(definition.supportsProgress, `${definition.id} must advertise progress support`);
  }
  for (const definition of loaderRegistry.filter((loader) => loader.kind !== 'progress').slice(0, 20)) {
    const result = renderLoader({ type: definition.id, value: 40, max: 80, label: 'Working' });
    assert.doesNotMatch(result.html, /role="progressbar"/, definition.id);
  }
});

test('progress steps fill whole steps in proportion to the value', () => {
  const filled = (config) => {
    const result = renderLoader({ type: 'progress-steps', max: 100, label: 'Working', ...config });
    return (result.html.match(/data-wavelo-step="filled"/g) ?? []).length;
  };
  assert.equal(filled({ value: 0 }), 0);
  assert.equal(filled({ value: 25 }), 2);
  assert.equal(filled({ value: 50 }), 3);
  assert.equal(filled({ value: 75 }), 4);
  assert.equal(filled({ value: 100 }), 5);
  assert.equal(renderLoader({ type: 'progress-steps', label: 'Working' }).html.match(/data-wavelo-step="filled"/g).length, 2);
  assert.equal((renderLoader({ type: 'progress-steps', value: 100, max: 100, label: 'L' }).html.match(/wavelo__part/g) ?? []).length, 5);
});

test('the discrete progress designs mark their own units', () => {
  const filled = (type, config) => (renderLoader({ type, max: 100, label: 'Working', ...config }).html.match(/data-wavelo-step="filled"/g) ?? []).length;
  assert.equal(filled('progress-dots-fill', { value: 60 }), 3);
  assert.equal(filled('progress-multi-step', { value: 60 }), 3);
  assert.equal(filled('progress-orbit-fill', { value: 60 }), 4, 'six stations, 60% fills four');
  assert.equal(filled('progress-dots-fill', { value: 60, count: 10 }), 6);
  assert.equal(filled('progress-orbit-fill', { value: 0 }), 0);
  assert.equal(filled('progress-dots-fill', { value: 100 }), 5);
});

test('a counted bar prints the percentage and a label prints its own text', () => {
  const counted = renderLoader({ type: 'progress-count', value: 70, max: 100, label: 'Working' });
  assert.match(counted.html, /--wavelo-count:70/);
  // The number is the percentage the bar reached, not the raw value: 40 of 80 is 50%.
  assert.match(renderLoader({ type: 'progress-count', value: 40, max: 80, label: 'Working' }).html, /--wavelo-count:50/);
  assert.match(counted.css, /@property --wavelo-count\{syntax:"<integer>"/);
  const labelled = renderLoader({ type: 'progress-label-inline', value: 70, max: 100, label: 'Working', valueText: '70% uploaded' });
  assert.match(labelled.html, /data-wavelo-value-text="70% uploaded"/);
  assert.match(renderLoader({ type: 'progress-label-inline', value: 65, max: 100 }).html, /data-wavelo-value-text="65%"/);
  assert.match(renderLoader({ type: 'progress-label-inline' }).html, /data-wavelo-value-text="35%"/);
  assert.doesNotMatch(renderLoader({ type: 'progress-label-inline', value: 65, valueText: '' }).html, /data-wavelo-value-text|aria-valuetext/);
  assert.doesNotMatch(renderLoader({ type: 'progress-label-inline', value: 65, valueText: '   ' }).html, /data-wavelo-value-text|aria-valuetext/);
  // An indeterminate design is not handed a number it cannot draw, and a design that
  // never prints the text pays nothing for the attribute.
  assert.doesNotMatch(renderLoader({ type: 'progress-ai-generate', value: 70, max: 100, label: 'Working' }).html, /--wavelo-count:/);
  assert.doesNotMatch(renderLoader({ type: 'ring', label: 'Loading' }).html, /--wavelo-count:/);
  assert.doesNotMatch(renderLoader({ type: 'ring', label: 'Loading' }).html, /data-wavelo-value-text/);
});

test('a file queue splits one value across its tracks', () => {
  const html = renderLoader({ type: 'progress-upload-multi', value: 50, max: 100, count: 3, label: 'Uploading' }).html;
  // Read the tracks, not the element: the element carries the queue's own 50% and the
  // first track inherits the same token name at 100%.
  const levels = [...html.matchAll(/class="wavelo__part"[^>]*style="--wavelo-progress:(\d+)%"/g)].map((match) => Number(match[1]));
  assert.deepEqual(levels, [100, 50, 0]);
  assert.match(html, /style="--wavelo-progress:50%;--wavelo-count:50"/, 'the queue itself still reports its total');
});

test('every progress-kind design renders distinguishable markup', () => {
  const ids = loaderRegistry.filter((loader) => loader.kind === 'progress').map((loader) => loader.id);
  const rendered = ids.map((id) => renderLoader({ type: id, value: 60, max: 100, label: 'Working' }));
  assert.equal(new Set(rendered.map((result) => result.html)).size, ids.length, 'two progress designs render identical markup');
  // Designs that must differ from the plain bar each need their own rule; the
  // plain bar itself is styled by the shared `.wavelo--progress` rules.
  const css = rendered[0].css;
  // A ring is a circle: both of its axes follow `size`, so a width or height that
  // would turn it into an ellipse is not read.
  assert.match(css, /\.wavelo--progress-ring\{[^}]*width:var\(--wavelo-size,2\.5rem\);height:var\(--wavelo-size,2\.5rem\)/);
  assert.match(css, /\.wavelo--progress-steps[^}]*data-wavelo-step="filled"/);
  assert.match(css, /\.wavelo--progress-upload[^}]*wavelo-upload/);
  assert.match(css, /\.wavelo--page-transition[^}]*wavelo-transition/);
  assert.match(css, /\.wavelo--segmented-bar[^}]*repeating-linear-gradient/);
  assert.match(css, /\.wavelo--progress-top\{[^}]*position:fixed/);
  // The tranche's mechanisms, asserted where they are cheap to read: a counter that
  // consumes the registered integer, a label drawn from the attribute the renderer
  // writes, a gauge carved by a mask, and a queue whose tracks are separate.
  assert.match(css, /\.wavelo--progress-count\{[^}]*counter-reset:wavelo-count var\(--wavelo-count,0\)/);
  assert.match(css, /\.wavelo--progress-label-inline:after\{[^}]*attr\(data-wavelo-value-text\)/);
  assert.match(css, /\.wavelo--progress-half-ring\{[^}]*conic-gradient/);
  assert.match(css, /\.wavelo--progress-half-ring\{[^}]*mask:radial-gradient/);
  assert.match(css, /\.wavelo--progress-upload-multi \.wavelo__part:after\{[^}]*var\(--wavelo-progress,35%\)/);
});

test('unset colours are not emitted as self-referencing variables', () => {
  // `--wavelo-color: var(--wavelo-color, #6366f1)` on the element that declares
  // it is a cycle: CSS resolves it as invalid and every design inherits the page
  // colour instead. Defaults belong to the stylesheet rules that consume them.
  const plain = renderLoader({ type: 'ring', label: 'Loading' });
  assert.doesNotMatch(plain.html, /--wavelo-color:/);
  assert.doesNotMatch(plain.html, /--wavelo-secondary-color:/);
  assert.doesNotMatch(plain.html, /--wavelo-background:/);
  assert.match(plain.css, /color:var\(--wavelo-color,#6366f1\)/);

  const coloured = renderLoader({ type: 'ring', color: '#010203', secondaryColor: '#040506', backgroundColor: '#070809', label: 'Loading' });
  assert.match(coloured.html, /--wavelo-color:#010203/);
  assert.match(coloured.html, /--wavelo-secondary-color:#040506/);
  assert.match(coloured.html, /--wavelo-background:#070809/);
});

test('the tokens sheet still declares the properties documented as universal defaults', async () => {
  // A token reaches dist/tokens.css only while every rule that reads it agrees on one
  // fallback, so a single design writing a second default removes a public token from
  // the sheet silently — the emitter only logs what it left out. These are the defaults
  // README promises a page can set once and get everywhere; if one drops out, either the
  // design that disagrees belongs on a token of its own, or README has stopped matching
  // the build.
  const sheet = await readFile(new URL('../packages/core/dist/tokens.css', import.meta.url), 'utf8');
  const declared = new Set([...sheet.matchAll(/(--wavelo-[a-z0-9-]+)\s*:/g)].map((match) => match[1]));
  for (const token of ['--wavelo-color', '--wavelo-error-color', '--wavelo-success-color', '--wavelo-scrim', '--wavelo-direction', '--wavelo-play-state', '--wavelo-progress', '--wavelo-count', '--wavelo-timeline', '--wavelo-z-index']) {
    assert.ok(declared.has(token), `tokens.css no longer declares ${token}`);
  }
});

test('generated loader modules match the catalog exactly', async () => {
  const files = await readdir(new URL('../packages/core/dist/loaders/', import.meta.url));
  const modules = files.filter((name) => name.endsWith('.js') && name !== 'index.js').map((name) => name.replace('.js', ''));
  assert.deepEqual(modules.sort(), loaderRegistry.map((loader) => loader.id).sort());
});

test('every registered loader has a working modular entry point', async () => {
  for (const definition of loaderRegistry) {
    const exportName = definition.id.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
    const module = await import(`../packages/core/dist/loaders/${definition.id}.js`);
    assert.equal(typeof module[exportName], 'function', definition.id);
    const result = module[exportName]({ label: definition.name });
    assert.equal(result.definition.id, definition.aliasOf ?? definition.id);
    assert.equal(result.fallback, false);
    const dynamic = renderLoader({ type: definition.id, label: definition.name });
    assert.equal(result.html, dynamic.html, `${definition.id} differs between entry points`);
    assert.equal(result.css, dynamic.css, `${definition.id} styles differ between entry points`);
  }
});

test('Web Components package can be imported during SSR', async () => {
  const module = await import('../packages/web-components/dist/index.js');
  assert.equal(typeof module.defineWaveloElements, 'function');
  module.defineWaveloElements();
});

test('pattern presets render the design they name', () => {
  const patterns = presetRegistry.filter((preset) => preset.id !== preset.type);
  assert.ok(patterns.length > 0, 'the catalog must carry pattern presets');
  for (const preset of patterns) {
    const result = renderLoader({ type: preset.id, label: 'Loading' });
    assert.equal(result.definition.id, preset.type, `${preset.id} rendered ${result.definition.id}, not ${preset.type}`);
    assert.equal(result.resolution, 'preset', `${preset.id} resolution`);
    assert.equal(result.fallback, false, `${preset.id} was advertised as a preset but reported a fallback`);
  }
});

test('preset freeze snapshot keeps every public id mapped to its 1.0 design', async () => {
  const expected = JSON.parse(await readFile(new URL('./fixtures/preset-freeze.json', import.meta.url), 'utf8'));
  const actual = Object.fromEntries(presetRegistry.map((preset) => [preset.id, preset.type]));
  assert.deepEqual(actual, expected);
  assert.ok(presetRegistry.every(Object.isFrozen));
});
test('constellation supports astronomical patterns via preset or data attribute', () => {
  const defaultConst = renderLoader({ type: 'constellation', label: 'Loading' });
  assert.match(defaultConst.html, /data-wavelo-constellation="ursa-major"/);
  assert.equal(defaultConst.html.split('wavelo__part').length - 1, 7);

  const orionPreset = renderLoader({ type: 'constellation-orion', label: 'Loading' });
  assert.match(orionPreset.html, /data-wavelo-constellation="orion"/);
  assert.equal(orionPreset.definition.id, 'constellation');
  assert.equal(orionPreset.resolution, 'preset');

  const cassiopeiaPreset = renderLoader({ type: 'constellation-cassiopeia', label: 'Loading' });
  assert.match(cassiopeiaPreset.html, /data-wavelo-constellation="cassiopeia"/);

  const cygnusPreset = renderLoader({ type: 'constellation-cygnus', label: 'Loading' });
  assert.match(cygnusPreset.html, /data-wavelo-constellation="cygnus"/);

  const ursaMinorPreset = renderLoader({ type: 'constellation-ursa-minor', label: 'Loading' });
  assert.match(ursaMinorPreset.html, /data-wavelo-constellation="ursa-minor"/);

  const customAttr = renderLoader({
    type: 'constellation',
    label: 'Loading',
    'data-wavelo-constellation': 'cygnus'
  });
  assert.match(customAttr.html, /data-wavelo-constellation="cygnus"/);

  // A name with no geometry rule behind it would leave every star at the box origin,
  // so the attribute is checked against the pattern list rather than passed through.
  const unknown = renderLoader({ type: 'constellation', label: 'Loading', 'data-wavelo-constellation': 'lyra' });
  assert.match(unknown.html, /data-wavelo-constellation="ursa-major"/);
  assert.equal(unknown.resolution, 'exact', 'the design resolved; only the pattern name did not');

  const attributeWins = renderLoader({ type: 'constellation-orion', label: 'Loading', 'data-wavelo-constellation': 'cygnus' });
  assert.match(attributeWins.html, /data-wavelo-constellation="cygnus"/);
});

test('an unknown ID is a fallback, which is not the same as a preset hit', () => {
  const unknown = renderLoader({ type: 'not-a-design-at-all', label: 'Loading' });
  assert.equal(unknown.resolution, 'default');
  assert.equal(unknown.fallback, true);
  const preset = renderLoader({ type: 'download-progress', label: 'Loading' });
  assert.equal(preset.fallback, false, 'a preset must not be reported as a substitution');
});

test('the advertised options are what the design actually reads', () => {
  const options = (id) => loaderRegistry.find((loader) => loader.id === id).options;
  // Keys the stylesheet never reads for that design.
  assert.ok(!options('skeleton-card').includes('strokeWidth'), 'skeleton-card advertises a stroke it never uses');
  assert.ok(!options('ring').includes('secondaryColor'), 'ring advertises a secondary colour it never uses');
  assert.ok(!options('progress-bar').includes('duration'), 'a static track must not advertise a clock control');
  assert.ok(!options('progress-scroll').includes('duration'), 'a scroll-driven fill is not governed by the clock');
  assert.ok(!options('progress-scroll').includes('speed'));
  assert.ok(options('dot-matrix').includes('width'), 'a grid of dots may be rectangular');
  assert.ok(!options('progress-ring').includes('width'), 'a ring stays a circle: both of its axes follow size');
  assert.ok(!options('progress-top').includes('size'), 'progress-top pins its own box');
  // No design may cap a size the caller gave it: these were floors and ceilings.
  assert.ok(options('progress-bar').includes('height'), 'a bar must take the height asked for');
  assert.ok(options('skeleton-line').includes('height'), 'a skeleton line must take the height asked for');
  assert.ok(options('skeleton-card').includes('height'), 'a card must take the height asked for');
  // Keys that do work, so the removal above cannot be blanket trimming.
  assert.ok(options('circular').includes('secondaryColor'));
  assert.ok(options('ring').includes('strokeWidth'));
  assert.ok(options('skeleton-card').includes('theme'));
  assert.ok(options('progress-scroll').includes('paused'), 'paused must still freeze a scroll-driven fill');
  assert.ok(options('progress-scroll').includes('direction'), 'reverse must still invert a scroll-driven fill');
  for (const id of ['scroll-horizontal', 'scroll-chapters']) {
    assert.ok(!options(id).includes('duration'), `${id} is timeline-driven, not clock-driven`);
    assert.ok(!options(id).includes('speed'));
    assert.ok(options(id).includes('paused'), `${id} must still freeze when paused`);
    assert.ok(options(id).includes('direction'), `${id} must still reverse`);
  }
  for (const loader of loaderRegistry) {
    for (const key of loader.options) assert.ok(loaderConfigKeys.includes(key), `${loader.id} advertises unknown key ${key}`);
    assert.ok(loader.options.includes('label') && loader.options.includes('style'), `${loader.id} lost a structural key`);
  }
});

test('style carries any CSS declaration and rejects what it cannot apply', () => {
  const raw = renderLoader({ type: 'ring', label: 'Loading', style: { position: 'fixed', marginTop: '1rem' } });
  assert.match(raw.html, /position:fixed/, 'a plain CSS property must reach the element');
  assert.match(raw.html, /margin-top:1rem/, 'camelCase keys are kebab-cased for CSS');
  assert.match(renderLoader({ type: 'ring', label: 'Loading', style: { '--wavelo-radius': '2px' } }).html, /--wavelo-radius:2px/);
  assert.equal(renderLoader({ type: 'ring', label: 'Loading', style: { '--wavelo-size': '3rem' } }).config.style['--wavelo-size'], '3rem');
  assert.throws(() => renderLoader({ type: 'ring', style: { 'not a property': 'x' } }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'ring', style: { color: 'red;color:blue' } }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'ring', style: { background: 'url(https://example.com/x.png)' } }), LoaderConfigurationError);
});

test('colours and dimensions accept the grammar developers actually reach for', () => {
  const color = (value) => renderLoader({ type: 'ring', color: value }).config.color;
  assert.equal(color('oklch(70% 0.15 130)'), 'oklch(70% 0.15 130)');
  assert.equal(color('color-mix(in srgb, red, blue)'), 'color-mix(in srgb, red, blue)');
  assert.equal(color('hwb(120 30% 40%)'), 'hwb(120 30% 40%)');
  assert.throws(() => color('red;color: blue'), LoaderConfigurationError);
  assert.throws(() => color('url(https://example.com/x)'), LoaderConfigurationError);
  const size = (value) => renderLoader({ type: 'ring', size: value }).config.size;
  assert.equal(size('calc(100% - 4px)'), 'calc(100% - 4px)');
  assert.equal(size('20ch'), '20ch');
  assert.equal(size('100svh'), '100svh');
  assert.equal(size('auto'), 'auto');
  assert.equal(size('50cqi'), '50cqi');
  assert.throws(() => size('20parsecs'), LoaderConfigurationError);
});

test('paused reads the same through the config and the attribute paths', () => {
  for (const value of ['false', '0', false]) {
    assert.equal(renderLoader({ type: 'ring', paused: value }).config.paused, false, `paused ${JSON.stringify(value)}`);
  }
  for (const value of ['', true, 'true']) {
    assert.equal(renderLoader({ type: 'ring', paused: value }).config.paused, true, `paused ${JSON.stringify(value)}`);
  }
  // The custom element path coerces to a boolean first; both must agree.
  assert.equal(configFromAttributes({ paused: '' }).paused, true);
  assert.equal(configFromAttributes({ paused: 'false' }).paused, false);
  assert.equal(renderLoader({ type: 'ring', ...configFromAttributes({ paused: '' }) }).config.paused, renderLoader({ type: 'ring', paused: '' }).config.paused);
});

test('the accessibility options reach the markup, and foreign aria keys are refused', () => {
  const attrs = (config) => renderLoader({ type: 'ring', ...config }).html;
  assert.match(attrs({ label: 'Loading' }), /aria-label="Loading"/);
  assert.match(attrs({ label: 'Loading' }), /role="status"/);
  assert.match(attrs({ labelledBy: 'caption' }), /aria-labelledby="caption"/);
  assert.doesNotMatch(attrs({ labelledBy: 'caption' }), /aria-label=/);
  assert.match(attrs({ labelledBy: 'caption' }), /role="status"/, 'a referenced label still names the loader');
  assert.match(attrs({ label: 'Loading', describedBy: 'hint extra' }), /aria-describedby="hint extra"/);
  assert.match(attrs({ label: 'Loading', decorative: true }), /aria-hidden="true"/);
  assert.doesNotMatch(attrs({ label: 'Loading', decorative: true }), /role=|aria-label/, 'a decorative loader announces nothing');
  const named = renderLoader({ type: 'progress-bar', label: 'Uploading', value: 70, max: 100, valueText: '70 of 100 MB' });
  assert.match(named.html, /role="progressbar"/);
  assert.match(named.html, /aria-valuenow="70"/);
  assert.match(named.html, /aria-valuetext="70 of 100 MB"/);
  assert.doesNotMatch(renderLoader({ type: 'ring', label: 'Loading', valueText: 'ignored' }).html, /aria-valuetext/, 'only a determinate design can carry a value text');
  assert.throws(() => renderLoader({ type: 'ring', 'aria-label': 'sneaky' }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'ring', role: 'progressbar' }), LoaderConfigurationError);
  assert.throws(() => renderLoader({ type: 'ring', labelledBy: 'id; background:url(x)' }), LoaderConfigurationError);
});

test('loading binds visibility, and a loader that is not loading costs nothing', () => {
  const hidden = renderLoader({ type: 'ring', label: 'Loading', loading: false });
  assert.equal(hidden.html, '', 'a hidden loader must emit no markup');
  assert.equal(hidden.css, '', 'a hidden loader must not ask for a stylesheet');
  assert.equal(hidden.config.loading, false);
  // The design and how it was resolved survive, so a caller can still report a typo.
  assert.equal(hidden.definition.id, 'ring');
  assert.equal(renderLoader({ type: 'no-such-design', loading: false }).fallback, true);
  assert.equal(renderLoader({ type: 'ring', loading: true }).config.loading, true);
  assert.equal(renderLoader({ type: 'ring' }).config.loading, true, 'absent means loading');
  for (const value of ['false', '0', false]) {
    assert.equal(renderLoader({ type: 'ring', loading: value }).config.loading, false, `loading ${JSON.stringify(value)}`);
  }
  for (const value of ['', true, 'true']) {
    assert.equal(renderLoader({ type: 'ring', loading: value }).config.loading, true, `loading ${JSON.stringify(value)}`);
  }
  assert.equal(configFromAttributes({ loading: '' }).loading, true);
  assert.equal(configFromAttributes({ loading: 'false' }).loading, false);
  assert.equal(renderStylesheets(['']), '', 'the empty slice must not reach the document head');
});

test('count repeats the tracks of the designs that are built from them', () => {
  const tracks = (config) => (renderLoader(config).html.match(/wavelo__part/g) ?? []).length;
  assert.equal(tracks({ type: 'skeleton-line' }), 0, 'a single line is painted by the element itself');
  assert.equal(tracks({ type: 'skeleton-line', count: 3 }), 3);
  assert.match(renderLoader({ type: 'skeleton-line', count: 3 }).html, /wavelo-stacked/);
  assert.doesNotMatch(renderLoader({ type: 'skeleton-line', count: 1 }).html, /wavelo-stacked/, 'one line needs no stack');
  assert.equal(tracks({ type: 'skeleton-table' }), 6, 'the design keeps its own track count');
  assert.equal(tracks({ type: 'skeleton-table', count: 2 }), 2);
  assert.equal(tracks({ type: 'skeleton-card', count: 1 }), 1);
  assert.equal(tracks({ type: 'progress-steps', count: 4 }), 4);
  assert.equal(tracks({ type: 'ring', count: 4 }), 1, 'a ring is not a row of tracks');
  const options = (id) => loaderRegistry.find((loader) => loader.id === id).options;
  for (const id of ['ring', 'skeleton-avatar', 'image-placeholder', 'dot-matrix', 'snake']) {
    assert.ok(!options(id).includes('count'), `${id} advertises a count of tracks it cannot draw`);
  }
  for (const id of ['skeleton-line', 'skeleton-card', 'skeleton-table', 'skeleton-dashboard', 'progress-steps', 'three-dots', 'equalizer']) {
    assert.ok(options(id).includes('count'), `${id} lost its track count`);
  }
  // A counted row is not just more elements: the sheet divides the box and the phase by
  // the number the page asked for, which is what `--wavelo-parts` carries. Without it a
  // fifth dot would sit at phase zero, and eight of them would overflow the box.
  assert.equal(tracks({ type: 'three-dots' }), 3, 'the default row is three');
  assert.equal(tracks({ type: 'three-dots', count: 5 }), 5);
  assert.doesNotMatch(renderLoader({ type: 'three-dots' }).html, /--wavelo-parts/, 'the default writes nothing');
  assert.match(renderLoader({ type: 'three-dots', count: 5 }).html, /--wavelo-parts:5/);
  assert.equal(tracks({ type: 'equalizer', count: 8 }), 8);
  assert.match(renderLoader({ type: 'equalizer', count: 8 }).html, /--wavelo-parts:8/);
  assert.throws(() => renderLoader({ type: 'skeleton-line', count: 2.5 }), LoaderConfigurationError, 'half a track is a mistake');
  assert.throws(() => renderLoader({ type: 'skeleton-line', count: 0 }), LoaderConfigurationError);
});

test('inline puts the box on the text line where a text line exists', () => {
  const html = (config) => renderLoader(config).html;
  assert.match(html({ type: 'skeleton-line', inline: true }), /wavelo-inline/);
  assert.doesNotMatch(html({ type: 'skeleton-line' }), /wavelo-inline/);
  assert.match(html({ type: 'skeleton-line', inline: true, count: 2 }), /wavelo-inline wavelo-stacked/);
  assert.equal(configFromAttributes({ inline: '' }).inline, true);
  assert.equal(configFromAttributes({ inline: 'false' }).inline, false);
  const options = (id) => loaderRegistry.find((loader) => loader.id === id).options;
  // A fixed overlay is not on anybody's text line, and the measured table has to say so.
  assert.ok(!options('fullscreen').includes('inline'), 'fullscreen advertises an inline it cannot use');
  for (const id of ['ring', 'skeleton-card', 'progress-scroll']) {
    assert.ok(options(id).includes('inline'), `${id} lost its inline alignment`);
  }
});

test('micro-interactions pass through data-wavelo-state', () => {
  for (const state of ['idle', 'loading', 'success', 'error']) {
    const ring = renderLoader({ type: 'success-ring', 'data-wavelo-state': state });
    assert.match(ring.html, new RegExp(`data-wavelo-state="${state}"`));
    const shake = renderLoader({ type: 'error-shake', 'data-wavelo-state': state });
    assert.match(shake.html, new RegExp(`data-wavelo-state="${state}"`));
    const confirm = renderLoader({ type: 'button-confirm', 'data-wavelo-state': state });
    assert.match(confirm.html, new RegExp(`data-wavelo-state="${state}"`));
    const offline = renderLoader({ type: 'offline-dot', 'data-wavelo-state': state });
    assert.match(offline.html, new RegExp(`data-wavelo-state="${state}"`));
    const save = renderLoader({ type: 'save-indicator', 'data-wavelo-state': state });
    assert.match(save.html, new RegExp(`data-wavelo-state="${state}"`));
    const undo = renderLoader({ type: 'undo-progress', 'data-wavelo-state': state });
    assert.match(undo.html, new RegExp(`data-wavelo-state="${state}"`));
    const handoff = renderLoader({ type: 'ai-tool-handoff', 'data-wavelo-state': state });
    assert.match(handoff.html, new RegExp(`data-wavelo-state="${state}"`));
    const imageDev = renderLoader({ type: 'ai-image-develop', 'data-wavelo-state': state });
    assert.match(imageDev.html, new RegExp(`data-wavelo-state="${state}"`));
    const docExtract = renderLoader({ type: 'document-extract', 'data-wavelo-state': state });
    assert.match(docExtract.html, new RegExp(`data-wavelo-state="${state}"`));
    const videoPlayer = renderLoader({ type: 'skeleton-video-player', 'data-wavelo-state': state });
    assert.match(videoPlayer.html, new RegExp(`data-wavelo-state="${state}"`));
    const transcode = renderLoader({ type: 'media-transcode', 'data-wavelo-state': state });
    assert.match(transcode.html, new RegExp(`data-wavelo-state="${state}"`));
    const docViewer = renderLoader({ type: 'skeleton-document-viewer', 'data-wavelo-state': state });
    assert.match(docViewer.html, new RegExp(`data-wavelo-state="${state}"`));
    const eclipse = renderLoader({ type: 'eclipse-corona', 'data-wavelo-state': state });
    assert.match(eclipse.html, new RegExp(`data-wavelo-state="${state}"`));
    const galaxy = renderLoader({ type: 'spiral-galaxy', 'data-wavelo-state': state });
    assert.match(galaxy.html, new RegExp(`data-wavelo-state="${state}"`));
    const nebula = renderLoader({ type: 'nebula-drift', 'data-wavelo-state': state });
    assert.match(nebula.html, new RegExp(`data-wavelo-state="${state}"`));
  }
  for (const extraState of ['approval', 'denied']) {
    const handoff = renderLoader({ type: 'ai-tool-handoff', 'data-wavelo-state': extraState });
    assert.match(handoff.html, new RegExp(`data-wavelo-state="${extraState}"`));
  }
  const previewDev = renderLoader({ type: 'ai-image-develop', 'data-wavelo-state': 'preview' });
  assert.match(previewDev.html, /data-wavelo-state="preview"/);
  const canceledDoc = renderLoader({ type: 'document-extract', 'data-wavelo-state': 'canceled' });
  assert.match(canceledDoc.html, /data-wavelo-state="canceled"/);
  const readyVideo = renderLoader({ type: 'skeleton-video-player', 'data-wavelo-state': 'ready' });
  assert.match(readyVideo.html, /data-wavelo-state="ready"/);
  const readyTranscode = renderLoader({ type: 'media-transcode', 'data-wavelo-state': 'ready' });
  assert.match(readyTranscode.html, /data-wavelo-state="ready"/);
});

test('WaveloCategories, WaveloTypes, and loaderIds are exported and complete', async () => {
  const { WaveloCategories, WaveloTypes, loaderIds, presetIds } = await import('../packages/core/dist/index.js');
  assert.ok(Array.isArray(WaveloCategories));
  assert.equal(WaveloCategories.length, 8);
  for (const cat of ['spinner', 'dots', 'bars', 'creative', 'skeleton', 'progress', 'application', 'ai']) {
    assert.ok(WaveloCategories.includes(cat));
  }
  assert.ok(Array.isArray(WaveloTypes));
  assert.equal(WaveloTypes.length, 188);
  for (const id of ['lotus-bloom', 'signal-beacon', 'conveyor-belt', 'zipper-flow', 'book-pages', 'pixel-weave', 'brand-orbit', 'brand-scan', 'brand-aurora', 'progress-signal', 'progress-path', 'scroll-horizontal', 'scroll-chapters']) {
    assert.ok(WaveloTypes.includes(id));
  }
  assert.equal(WaveloTypes, loaderIds);
  assert.deepEqual(presetIds, presetRegistry.map((preset) => preset.id));
  assert.equal(new Set(presetIds).size, presetIds.length);
  assert.ok(WaveloTypes.includes('circular'));
  assert.ok(WaveloTypes.includes('atom-orbital'));
  assert.ok(WaveloTypes.includes('ai-tool-handoff'));
  assert.ok(WaveloTypes.includes('ai-image-develop'));
  assert.ok(WaveloTypes.includes('document-extract'));
  assert.ok(WaveloTypes.includes('skeleton-video-player'));
  assert.ok(WaveloTypes.includes('media-transcode'));
  assert.ok(WaveloTypes.includes('skeleton-document-viewer'));
  assert.ok(WaveloTypes.includes('eclipse-corona'));
  assert.ok(WaveloTypes.includes('spiral-galaxy'));
  assert.ok(WaveloTypes.includes('nebula-drift'));
});

test('configFromAttributes rejects invalid brand JSON with LoaderConfigurationError', async () => {
  const { configFromAttributes, LoaderConfigurationError } = await import('../packages/core/dist/index.js');
  assert.throws(() => configFromAttributes({ brand: '{not-json' }), LoaderConfigurationError);
});

test('createStyleCollector deduplicates rendered slices for SSR head injection', async () => {
  const { createStyleCollector, renderLoader } = await import('../packages/core/dist/index.js');
  const collector = createStyleCollector({ nonce: 'ssr-nonce' });
  collector.add(renderLoader({ type: 'ring' }));
  collector.add(renderLoader({ type: 'circular' }));
  collector.add(renderLoader({ type: 'skeleton-card' }));
  assert.equal(collector.styles().length, 2);
  const head = collector.markup();
  assert.equal(head.match(/<style /g)?.length, 2);
  assert.ok(head.includes('nonce="ssr-nonce"'));
  collector.clear();
  assert.equal(collector.styles().length, 0);
});

