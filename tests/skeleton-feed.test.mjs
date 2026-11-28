import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import domino from 'domino';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../', import.meta.url));
const { outputFiles } = await build({
  entryPoints: [join(root, 'packages/core/src/render-catalog.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  logLevel: 'silent'
});
const { renderLoader } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
const regions = ['avatar', 'header', 'text', 'media', 'actions'];

function documentFor(html) {
  return domino.createWindow(`<!doctype html><html><body>${html}</body></html>`).document;
}

function arrayLiteral(source, marker) {
  const markerAt = source.indexOf(marker);
  assert.notEqual(markerAt, -1, `missing ${marker}`);
  const start = source.indexOf('[', markerAt + marker.length);
  assert.notEqual(start, -1, `missing array after ${marker}`);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let index = start; index < source.length; index++) {
    const character = source[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === quote) quote = null;
      continue;
    }
    if (character === "'" || character === '"' || character === '`') quote = character;
    else if (character === '[') depth++;
    else if (character === ']' && --depth === 0) return source.slice(start, index + 1);
  }
  assert.fail(`unterminated array after ${marker}`);
}

function feedRules(css) {
  const start = css.indexOf('/* The loaded feed');
  assert.notEqual(start, -1, 'missing shared feed rules');
  return css.slice(start).trim();
}

const exampleDefinitions = [
  {
    name: 'Next',
    sources: ['examples/next-app-router/app/page.tsx', 'examples/next-app-router/app/FeedDemo.tsx', 'examples/next-app-router/app/loading.tsx'],
    posts: 'examples/next-app-router/app/FeedDemo.tsx',
    marker: 'const posts =',
    counts: [/count:\s*3/, /count=\{3\}/],
    classes: [/className: 'feed'/, /className="feed"/],
    css: 'examples/next-app-router/app/feed.css'
  },
  {
    name: 'React/Vite',
    sources: ['examples/react-vite/src/FeedSkeleton.tsx'],
    posts: 'examples/react-vite/src/FeedSkeleton.tsx',
    marker: 'const posts =',
    counts: [/count=\{3\}/],
    classes: [/className="feed"/],
    css: 'examples/react-vite/src/styles.css'
  },
  {
    name: 'Nuxt',
    sources: ['examples/nuxt/pages/index.vue'],
    posts: 'examples/nuxt/pages/index.vue',
    marker: 'const posts =',
    counts: [/:count="3"/],
    classes: [/class-name="feed"/],
    css: 'examples/nuxt/feed.css'
  },
  {
    name: 'SvelteKit',
    sources: ['examples/sveltekit/src/routes/+page.svelte'],
    posts: 'examples/sveltekit/src/routes/+page.svelte',
    marker: 'const posts =',
    counts: [/count=\{3\}/],
    classes: [/className="feed"/],
    css: 'examples/sveltekit/src/app.css'
  },
  {
    name: 'Angular',
    sources: ['examples/angular-standalone/src/app.component.ts'],
    posts: 'examples/angular-standalone/src/app.component.ts',
    marker: 'posts =',
    counts: [/\[count\]="3"/],
    classes: [/className="feed"/],
    css: 'examples/angular-standalone/src/styles.css'
  }
];

const examples = await Promise.all(exampleDefinitions.map(async (definition) => {
  const sources = await Promise.all(definition.sources.map((file) => readFile(join(root, file), 'utf8')));
  const postSource = await readFile(join(root, definition.posts), 'utf8');
  const css = await readFile(join(root, definition.css), 'utf8');
  return {
    ...definition,
    source: sources.join('\n'),
    postSource,
    posts: Function(`return (${arrayLiteral(postSource, definition.marker)});`)(),
    rules: feedRules(css)
  };
}));

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function finalFeedHtml(posts) {
  return `<ul class="feed">${posts.map((post) => `
    <li class="feed__post">
      <span class="feed__avatar" aria-hidden="true">${escapeHtml(post.initials)}</span>
      <div class="feed__header"><strong>${escapeHtml(post.author)}</strong><span>${escapeHtml(post.time)}</span></div>
      <p class="feed__text">${escapeHtml(post.text)}</p>
      <div class="feed__media" role="img" aria-label="${escapeHtml(post.media)}">${escapeHtml(post.media)}</div>
      <div class="feed__actions">
        <button type="button" aria-label="${post.likes} likes">${post.likes} likes</button>
        <button type="button" aria-label="${post.replies} replies">${post.replies} replies</button>
      </div>
    </li>`).join('')}</ul>`;
}

function close(actual, expected, label) {
  assert.ok(Math.abs(actual - expected) < 0.05, `${label}: ${actual} != ${expected}`);
}

test('skeleton-feed defaults to one complete five-region post', () => {
  const result = renderLoader({ type: 'skeleton-feed' });
  const document = documentFor(result.html);
  const loader = document.querySelector('.wavelo--skeleton-feed');
  const groups = Array.from(loader.querySelectorAll('.wavelo__group'));

  assert.equal(result.definition.id, 'skeleton-feed');
  assert.ok(result.definition.options.includes('count'));
  assert.equal(loader.children.length, 1);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].getAttribute('data-wavelo-post'), '1');
  assert.deepEqual(Array.from(groups[0].children).map((part) => part.getAttribute('data-wavelo-region')), regions);
  assert.equal(loader.querySelectorAll('.wavelo__part').length, 5);
  assert.equal(result.html, renderLoader({ type: 'skeleton-feed', count: 1 }).html);
});

test('skeleton-feed count emits three complete groups with restarting region geometry', () => {
  const result = renderLoader({ type: 'skeleton-feed', count: 3 });
  const document = documentFor(result.html);
  const loader = document.querySelector('.wavelo--skeleton-feed');
  const groups = Array.from(loader.children);

  assert.equal(result.config.count, 3);
  assert.deepEqual(result.definition.options, renderLoader({ type: 'skeleton-feed' }).definition.options);
  assert.equal(groups.length, 3);
  assert.equal(loader.querySelectorAll('.wavelo__part').length, 15);
  assert.ok(groups.every((group) => group.classList.contains('wavelo__group')));
  assert.deepEqual(groups.map((group) => group.getAttribute('data-wavelo-post')), ['1', '2', '3']);
  for (const group of groups) {
    assert.equal(group.children.length, 5);
    assert.deepEqual(Array.from(group.children).map((part) => part.getAttribute('data-wavelo-region')), regions);
  }
  assert.equal(new Set(groups.map((group) => group.innerHTML)).size, 1, 'every post must have identical region markup');

  for (let index = 1; index <= 5; index++) {
    assert.match(result.css, new RegExp(`\\.wavelo--skeleton-feed\\s*>\\s*\\.wavelo__group\\s*>\\s*\\.wavelo__part:nth-child\\(${index}\\)`));
  }
  assert.doesNotMatch(result.css, /\.wavelo--skeleton-feed \.wavelo__part:nth-child/);
});

test('all five examples use three identical complete posts and matching five-region CSS', () => {
  for (const example of examples) {
    assert.equal(example.source.includes('skeleton-feed'), true, example.name);
    for (const pattern of example.counts) assert.match(example.source, pattern, example.name);
    for (const pattern of example.classes) assert.match(example.source, pattern, `${example.name} placeholder class`);
    assert.equal(example.posts.length, 3, `${example.name} post count`);
    assert.deepEqual(example.posts, examples[0].posts, `${example.name} post content`);
    for (const region of regions) {
      assert.equal(example.postSource.includes(`feed__${region}`), true, `${example.name} ${region}`);
    }
    assert.equal(example.rules, examples[0].rules, `${example.name} feed CSS`);
  }
});

test('three grouped placeholders and three final posts keep stable matching geometry', async () => {
  const skeleton = renderLoader({ type: 'skeleton-feed', count: 3, className: 'feed', reducedMotion: 'always' });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 480, height: 900 } });
    await page.setContent(`<!doctype html><html><head><style>${skeleton.css}\n${examples[0].rules}</style></head><body>${skeleton.html}${finalFeedHtml(examples[0].posts)}</body></html>`);

    const measure = () => page.evaluate((regionClasses) => {
      const rect = (element) => {
        const box = element.getBoundingClientRect();
        return { x: box.x, y: box.y, width: box.width, height: box.height, bottom: box.bottom };
      };
      const skeletonRoot = document.querySelector('.wavelo--skeleton-feed');
      const finalRoot = document.querySelector('ul.feed');
      const groups = [...skeletonRoot.querySelectorAll(':scope > .wavelo__group')];
      const posts = [...finalRoot.querySelectorAll(':scope > .feed__post')];
      return {
        skeletonRoot: rect(skeletonRoot),
        finalRoot: rect(finalRoot),
        groups: groups.map(rect),
        posts: posts.map(rect),
        columns: [getComputedStyle(groups[0]).gridTemplateColumns, getComputedStyle(posts[0]).gridTemplateColumns],
        skeleton: groups.map((group) => regionClasses.map((name) => rect(group.querySelector(`.wavelo__part[data-wavelo-region="${name}"]`)))),
        final: posts.map((post) => regionClasses.map((name) => rect(post.querySelector(`.feed__${name}`))))
      };
    }, regions);

    const wide = await measure();
    assert.equal(wide.groups.length, 3);
    assert.equal(wide.posts.length, 3);
    assert.equal(wide.columns[0], wide.columns[1]);
    close(wide.skeletonRoot.width, wide.finalRoot.width, 'root width');
    close(wide.skeletonRoot.height, wide.finalRoot.height, 'root height');

    for (let post = 0; post < 3; post++) {
      close(wide.groups[post].width, wide.posts[post].width, `post ${post} width`);
      close(wide.groups[post].height, wide.posts[post].height, `post ${post} height`);
      close(wide.groups[post].height, wide.groups[0].height, `group ${post} stable height`);
      if (post > 0) {
        assert.ok(wide.groups[post].y >= wide.groups[post - 1].bottom, 'groups must not overlap');
        assert.ok(wide.posts[post].y >= wide.posts[post - 1].bottom, 'posts must not overlap');
      }
      for (let region = 0; region < regions.length; region++) {
        const placeholder = wide.skeleton[post][region];
        const content = wide.final[post][region];
        close(placeholder.width, content.width, `post ${post} ${regions[region]} width`);
        close(placeholder.height, content.height, `post ${post} ${regions[region]} height`);
        close(placeholder.x, content.x, `post ${post} ${regions[region]} x`);
        close(placeholder.y - wide.groups[post].y, content.y - wide.posts[post].y, `post ${post} ${regions[region]} y`);
      }
    }
    assert.equal(wide.skeleton[0][0].width, 36);
    assert.equal(wide.skeleton[0][0].height, 36);
    assert.equal(wide.skeleton[0][3].height, 64);

    await page.setViewportSize({ width: 360, height: 900 });
    const narrow = await measure();
    assert.ok(narrow.groups[0].width < wide.groups[0].width, 'feed must respond to its container');
    for (let post = 0; post < 3; post++) {
      close(narrow.groups[post].height, wide.groups[post].height, `narrow group ${post} height`);
      close(narrow.posts[post].height, wide.posts[post].height, `narrow post ${post} height`);
      if (post > 0) assert.ok(narrow.groups[post].y >= narrow.groups[post - 1].bottom, 'narrow groups must not overlap');
    }
  } finally {
    await browser.close();
  }
});
