// What a stranger installs has to work on its own. Everything else in this
// repository checks the source tree; this one packs every workspace, installs the
// tarballs into a fresh project whose only other dependencies are the framework
// peers, then renders through them, reads the shipped CSS from them, and type checks
// a consumer against the declarations inside them.
//
//   npm run pack:verify
//
// It installs peers from the registry, so it is a release gate rather than part of
// `npm run check`.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loaderRegistry } from '../packages/core/dist/registry.js';
import { packageDefinitions } from '../release/packages.mjs';

const root = resolve(import.meta.dirname, '..');
const tarballDirectory = resolve(root, 'release-tarballs');
const consumer = resolve(root, 'release-consumer');
const vueFloorConsumer = resolve(root, 'release-vue-floor');
const reactFloorConsumer = resolve(root, 'release-react-floor');
const svelteFloorConsumer = resolve(root, 'release-svelte-floor');
const angularFloorConsumer = resolve(root, 'release-angular-floor');
const version = JSON.parse(readFileSync(resolve(root, 'packages/core/package.json'), 'utf8')).version;
const isWindows = process.platform === 'win32';
// Node refuses to spawn a `.cmd` shim directly, so npm runs through the shell the
// same way scripts/validate-release.mjs does.
const quote = (value) => (/[\s"]/.test(value) ? `"${value.replace(/"/g, '\\"')}"` : value);
const run = (args, cwd) =>
  execFileSync(
    isWindows ? process.env.ComSpec : 'npm',
    isWindows ? ['/d', '/s', '/c', ['npm', ...args.map(quote)].join(' ')] : args,
    { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }
  );

const node = (args, cwd) =>
  execFileSync(process.execPath, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

if (!existsSync(resolve(root, 'packages/core/dist/index.js'))) {
  console.error('packages/core/dist is missing; run npm run build first.');
  process.exit(1);
}

rmSync(tarballDirectory, { recursive: true, force: true });
mkdirSync(tarballDirectory, { recursive: true });
run(['pack', '--workspaces', '--pack-destination', tarballDirectory], root);
const tarballs = readdirSync(tarballDirectory).filter((name) => name.endsWith('.tgz'));
// `npm pack --workspaces` also packs the private docs app; only the seven below are
// published, and the release workflow's publish loop names exactly these.
const publishable = packageDefinitions.map(({ name }) => name.slice('@wavelo/'.length));
const missing = publishable.filter((name) => !tarballs.includes(`wavelo-${name}-${version}.tgz`));
if (missing.length) {
  console.error(`These packages were not packed: ${missing.join(', ')}. Packed: ${tarballs.join(', ')}`);
  process.exit(1);
}

const tarball = (name) => `file:${resolve(tarballDirectory, `wavelo-${name}-${version}.tgz`).replace(/\\/g, '/')}`;
const coreSpec = tarball('core');

rmSync(consumer, { recursive: true, force: true });
mkdirSync(consumer, { recursive: true });
writeFileSync(
  resolve(consumer, 'package.json'),
  JSON.stringify(
    {
      name: 'wavelo-consumer',
      private: true,
      version: '1.0.0',
      type: 'module',
      // The adapters depend on @wavelo/core by version, and that version exists only
      // as a tarball here. The override keeps this an install of the artefacts under
      // test rather than a fetch of whatever happens to be published.
      overrides: { '@wavelo/core': coreSpec, '@wavelo/async': tarball('async') },
      dependencies: {
        '@wavelo/core': coreSpec,
        '@wavelo/async': tarball('async'),
        '@wavelo/vanilla': tarball('vanilla'),
        '@wavelo/web-components': tarball('web-components'),
        '@wavelo/react': tarball('react'),
        '@wavelo/vue': tarball('vue'),
        '@wavelo/svelte': tarball('svelte'),
        '@wavelo/angular': tarball('angular'),
        react: '^19.0.0',
        'react-dom': '^19.0.0',
        vue: '^3.5.0',
        svelte: '^5.0.0',
        '@angular/core': '^22.0.0',
        '@angular/common': '^22.0.0',
        '@angular/compiler': '^22.0.0',
        '@angular/platform-browser': '^22.0.0',
        '@angular/platform-server': '^22.0.0',
        rxjs: '^7.8.0',
        typescript: '^5.7.0',
        '@types/react': '^19.0.0'
      }
    },
    null,
    2
  )
);
run(['install', '--no-audit', '--no-fund', '--ignore-scripts'], consumer);

writeFileSync(
  resolve(consumer, 'check.mjs'),
  `import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { renderLoader, loaderRegistry, createWavelo, createRouteProgress } = await import('@wavelo/core');
assert.equal(loaderRegistry.length, ${loaderRegistry.length}, 'the installed registry does not hold the catalog the source built');

const ring = renderLoader({ type: 'ring', label: 'Loading' });
assert.match(ring.html, /class="wavelo wavelo--ring/);
assert.ok(ring.css.includes('.wavelo--ring{'), 'a runtime render lost its own rules');

const modular = await import('@wavelo/core/loaders/ring');
assert.equal(typeof modular.ring, 'function');
assert.ok(!modular.ring({}).css.includes('.wavelo--equalizer'), 'the modular entry carried another design');
assert.ok(modular.ring({}).css.includes('.wavelo--ring'), 'the modular entry lost its own rules');

await import('@wavelo/core/registry');
await import('@wavelo/core/dom');
await import('@wavelo/core/styles');
await import('@wavelo/core/css');
await import('@wavelo/core/css/base');
const loaders = await import('@wavelo/core/loaders');
for (const loader of loaderRegistry) {
  const entry = await import('@wavelo/core/loaders/' + loader.id);
  const render = Object.values(entry).find((value) => typeof value === 'function');
  assert.equal(typeof render, 'function', 'missing renderer export for ' + loader.id);
  const result = render({});
  assert.ok(result.html.includes('wavelo--' + loader.id), 'wrong design from ' + loader.id);
  assert.ok(result.css.length > 0, 'missing stylesheet from ' + loader.id);
}
assert.ok(Object.keys(loaders).length >= loaderRegistry.length, 'the loader barrel is incomplete');

const asyncRoot = await import('@wavelo/async');
for (const factory of ['createLoadingController', 'createTaskGroup', 'createAnnouncementPolicy']) {
  assert.equal(typeof asyncRoot[factory], 'function', \`@wavelo/async does not export \${factory}\`);
}
const packedController = asyncRoot.createLoadingController();
const packedOperation = packedController.start({ value: 0, max: 100 });
packedOperation.setProgress(50, 100);
packedOperation.succeed('packed');
assert.equal(packedController.getSnapshot().status, 'success');
assert.equal(packedController.getSnapshot().data, 'packed');
packedController.dispose();
const packedGroup = asyncRoot.createTaskGroup();
packedGroup.dispose();
for (const entry of [
  '@wavelo/async/dom', '@wavelo/async/react', '@wavelo/async/vue', '@wavelo/async/svelte',
  '@wavelo/async/angular', '@wavelo/async/web-components', '@wavelo/async/stages',
  '@wavelo/async/transfer', '@wavelo/async/ai', '@wavelo/async/skeleton',
  '@wavelo/async/boundary', '@wavelo/async/action-button', '@wavelo/async/runtime',
  '@wavelo/async/themes', '@wavelo/async/custom-registry', '@wavelo/async/schema',
  '@wavelo/async/export', '@wavelo/async/router', '@wavelo/async/testing',
  '@wavelo/async/innovation-ui', '@wavelo/async/innovation-progress', '@wavelo/async/innovation-session'
]) {
  const packedEntry = await import(entry);
  assert.ok(Object.keys(packedEntry).length > 0, entry + ' resolved without a public export');
}

const sheet = readFileSync(createRequire(import.meta.url).resolve('@wavelo/core/styles.css'), 'utf8');
assert.ok(sheet.includes('.wavelo--ring') && sheet.includes('.wavelo--skeleton-card'), 'the shipped sheet is missing designs');
assert.ok(sheet.includes('prefers-reduced-motion'), 'the shipped sheet lost the reduced-motion rules');

const layeredSheet = readFileSync(createRequire(import.meta.url).resolve('@wavelo/core/styles.layer.css'), 'utf8');
assert.ok(layeredSheet.includes('@layer wavelo') && layeredSheet.includes('.wavelo--ring'), 'the layered sheet is missing @layer wavelo');

const tokens = readFileSync(createRequire(import.meta.url).resolve('@wavelo/core/tokens.css'), 'utf8');
assert.ok(tokens.includes(':root{') && tokens.includes('--wavelo-color:'), 'the tokens sheet does not declare the defaults');
assert.ok(!tokens.includes('--wavelo-radius:'), 'tokens.css declares a property the designs do not agree on');

const vanilla = await import('@wavelo/vanilla');
assert.equal(typeof vanilla.mountLoader, 'function');
assert.match(vanilla.createWavelo({ type: 'ring' }).render().html, /wavelo--ring/, 'registered defaults did not reach the render');

// No DOM and no document: the helpers that would touch them must stay inert.
const bar = vanilla.createRouteProgress();
assert.equal(bar.element, null, 'the route bar created an element on a server');
assert.doesNotThrow(() => { bar.start(); bar.set(40); bar.done(); bar.destroy(); });
await import('@wavelo/web-components');
await import('@wavelo/web-components/register');

// The React package is split by boundary: the entry that renders on a server must
// declare no client boundary, and the one that injects styles must. Read the
// installed files, because this is the contract a Next.js build sees.
const directive = (specifier) => {
  const source = readFileSync(fileURLToPath(import.meta.resolve(specifier)), 'utf8');
  return /^['"]use client['"];?/m.test(source.replace(/^(?:\\s|\\/\\/[^\\n]*\\n|\\/\\*[\\s\\S]*?\\*\\/)+/, ''));
};
assert.ok(directive('@wavelo/react/client'), 'the installed @wavelo/react client entry lost its boundary');
assert.ok(!directive('@wavelo/react'), 'the installed @wavelo/react entry declares a boundary, so a Server Component cannot render');
assert.ok(!directive('@wavelo/react/server'), 'the installed @wavelo/react/server entry declares a boundary');
const { renderReactLoader } = await import('@wavelo/react/server');
assert.match(renderReactLoader({ type: 'ring', label: 'Loading' }).html, /class="wavelo wavelo--ring/, 'the installed server entry rendered the wrong markup');

const { createSSRApp } = await import('vue');
const { renderToString } = await import('vue/server-renderer');
const { Loader: VueLoader } = await import('@wavelo/vue');
const vueHtml = await renderToString(createSSRApp(VueLoader, { type: 'ring', label: 'Vue loading' }));
assert.match(vueHtml, /wavelo--ring/, 'the installed Vue package did not runtime-render');

await import('@angular/compiler');
const { Component } = await import('@angular/core');
const { bootstrapApplication } = await import('@angular/platform-browser');
const { renderApplication } = await import('@angular/platform-server');
const { LoaderComponent } = await import('@wavelo/angular');
class AngularRoot {}
Component({ selector: 'app-root', standalone: true, imports: [LoaderComponent], template: '<wavelo-loader type="ring" label="Angular loading"></wavelo-loader>' })(AngularRoot);
const angularHtml = await renderApplication((context) => bootstrapApplication(AngularRoot, {}, context), { document: '<html><body><app-root></app-root></body></html>', url: 'http://localhost/', allowedHosts: ['localhost'] });
assert.match(angularHtml, /wavelo--ring/, 'the installed Angular package did not runtime-render');

const { compile } = await import('svelte/compiler');
const ts = (await import('typescript')).default;
const svelteSource = readFileSync(fileURLToPath(import.meta.resolve('@wavelo/svelte/WaveloLoader.svelte')), 'utf8');
const scriptMatch = svelteSource.match(/<script lang="ts">([\\s\\S]*?)<\\/script>/);
if (!scriptMatch) throw new Error('The packed Svelte component lost its TypeScript script');
const script = ts.transpileModule(scriptMatch[1], { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
const prepared = svelteSource.replace(scriptMatch[0], '<script>' + script + '</script>');
const serverComponent = compile(prepared, { generate: 'server', filename: 'WaveloLoader.svelte' });
writeFileSync('WaveloLoader.server.mjs', serverComponent.js.code);
const { default: SvelteLoader } = await import('./WaveloLoader.server.mjs');
const { render: renderSvelte } = await import('svelte/server');
const svelteHtml = renderSvelte(SvelteLoader, { props: { type: 'ring', label: 'Svelte loading' } }).body;
assert.match(svelteHtml, /wavelo--ring/, 'the installed Svelte package did not runtime-render');

// The Svelte component ships as source, so the package must carry the file its
// exports map names.
const svelteEntry = fileURLToPath(import.meta.resolve('@wavelo/svelte'));
assert.ok(existsSync(svelteEntry.replace(/dist[\\\\/].*$/, \`src/WaveloLoader.svelte\`)), \`@wavelo/svelte was installed without its component: \${svelteEntry}\`);
`
);

writeFileSync(
  resolve(consumer, 'check.ts'),
  `import { renderLoader, type LoaderConfig, type WaveloTokens } from '@wavelo/core';
import { Loader as ReactLoader, WaveloProvider, loaderFor as reactLoaderFor, type WaveloProps } from '@wavelo/react';
import { Loader as ReactClientLoader } from '@wavelo/react/client';
import { renderReactLoader } from '@wavelo/react/server';
import { Loader as VueLoader, provideWaveloDefaults, loaderFor as vueLoaderFor } from '@wavelo/vue';
import { renderSvelteLoader } from '@wavelo/svelte';
import { LoaderComponent, WAVELO_DEFAULTS } from '@wavelo/angular';
import { createWavelo, mountLoader, createRouteProgress } from '@wavelo/vanilla';
import {
  createAnnouncementPolicy,
  createLoadingController,
  createTaskGroup,
  type LoadingController,
  type LoadingSnapshot,
  type OperationContext,
  type TaskGroupOptions
} from '@wavelo/async';
import type { FC } from 'react';

const style = { '--wavelo-radius': '2px', '--wavelo-ease': 'cubic-bezier(.2,0,.2,1)' } satisfies WaveloTokens;
const config: LoaderConfig = { type: 'ring', size: 32, loading: true, count: 3, inline: false, style };
const html: string = renderLoader(config).html;

const ButtonSpinner: FC<WaveloProps> = reactLoaderFor('ring', { size: 16 });
const VueButton = vueLoaderFor('ring', { size: 16 });
const wavelo = createWavelo({ type: 'ring' });
const bar = createRouteProgress({ color: '#6366f1' }, { trickle: 200, ceiling: 90, hold: 200 });
const asyncController: LoadingController<string> = createLoadingController<string>();
const asyncOperation = asyncController.start();
// getCurrentOperation is what the worker bridge binds to, so it has to be in the
// published declarations and reachable while the operation is in flight.
const asyncCurrent: OperationContext<string> | null = asyncController.getCurrentOperation();
asyncOperation.succeed('packed');
const asyncSnapshot: LoadingSnapshot<string> = asyncController.getSnapshot();
const asyncGroupOptions: TaskGroupOptions = { maxRetainedFailures: 3 };
const asyncGroup = createTaskGroup(asyncGroupOptions);
const announcements = createAnnouncementPolicy();
asyncGroup.dispose();
asyncController.dispose();

export const used = [html, ReactLoader, ReactClientLoader, renderReactLoader, WaveloProvider, ButtonSpinner, VueLoader, VueButton, renderSvelteLoader, LoaderComponent, WAVELO_DEFAULTS, provideWaveloDefaults, mountLoader, wavelo, bar, asyncController, asyncCurrent, asyncSnapshot, asyncGroup, announcements] as const;
`
);

const failures = [];
const check = (label, action) => {
  try {
    action();
    console.log(`  ok    ${label}`);
  } catch (error) {
    const detail = [error instanceof Error ? error.message : String(error), error?.stdout?.toString(), error?.stderr?.toString()].filter(Boolean).join(' | ');
    failures.push(`${label}: ${detail.split('\n').slice(0, 8).join(' | ')}`);
    console.log(`  FAIL  ${label}`);
  }
};

check('the packed core, vanilla, web-components and React entries render and stay inert without a DOM', () => node(['check.mjs'], consumer));
check('the packed web-components registration entry survives tree shaking', () => {
  writeFileSync(resolve(consumer, 'register-consumer.js'), `import '@wavelo/web-components/register'; console.log('consumer');`);
  const esbuild = resolve(root, 'node_modules/esbuild/bin/esbuild');
  const args = ['register-consumer.js', '--bundle', '--platform=browser', '--format=esm', '--outfile=dist/register-consumer.js'];
  // The root package installs a native executable on Unix and a JavaScript shim on Windows.
  if (isWindows) node([esbuild, ...args], consumer);
  else execFileSync(esbuild, args, { cwd: consumer, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const output = readFileSync(resolve(consumer, 'dist/register-consumer.js'), 'utf8');
  assert.ok(output.includes('customElements') && output.includes('wavelo-loader'), 'bundling removed the custom-element registration');
});
check('a strict consumer type checks against the packed declarations', () =>
  node(
    ['node_modules/typescript/bin/tsc', '--noEmit', '--strict', '--target', 'ES2022', '--module', 'NodeNext', '--moduleResolution', 'NodeNext', 'check.ts'],
    consumer
  )
);
check('every package ships a licence, a README and its declarations', () => {
  for (const { name } of packageDefinitions) {
    const directory = resolve(consumer, 'node_modules', name);
    for (const file of ['LICENSE', 'README.md', 'package.json', 'dist/index.js', 'dist/index.d.ts']) {
      if (!existsSync(resolve(directory, file))) throw new Error(`@wavelo/${name} is installed without ${file}`);
    }
  }
});

// PRD 13.4 item 8: installing an adapter must not drag a framework in behind it. The
// peer is declared, never listed as a dependency, and no nested copy of it ends up
// inside the installed package.
check('each adapter declares its framework as a peer and bundles none of it', () => {
  const peers = { react: ['react', 'react-dom'], vue: ['vue'], svelte: ['svelte'], angular: ['@angular/core'], async: ['react', 'vue', 'svelte', '@angular/core'] };
  for (const [name, expected] of Object.entries(peers)) {
    const directory = resolve(consumer, 'node_modules/@wavelo', name);
    const manifest = JSON.parse(readFileSync(resolve(directory, 'package.json'), 'utf8'));
    for (const framework of expected) {
      if (!(framework in (manifest.peerDependencies ?? {}))) throw new Error(`@wavelo/${name} does not declare ${framework} as a peer`);
      if (framework in (manifest.dependencies ?? {})) throw new Error(`@wavelo/${name} lists ${framework} as a dependency, so consumers install two`);
      // async is the one package that can be used without any framework at all, so every
      // one of its peers has to be marked optional: otherwise `npm install @wavelo/async`
      // warns about react, vue, svelte and angular even for a headless import.
      if (name === 'async' && manifest.peerDependenciesMeta?.[framework]?.optional !== true) {
        throw new Error(`@wavelo/async declares ${framework} as a required peer, so a headless install warns about a framework it never imports`);
      }
      if (existsSync(resolve(directory, 'node_modules', framework))) throw new Error(`@wavelo/${name} carries a nested copy of ${framework}`);
    }
    for (const dependency of Object.keys(manifest.dependencies ?? {})) {
      if (!dependency.startsWith('@wavelo/')) throw new Error(`@wavelo/${name} depends on ${dependency}, outside the workspace`);
    }
  }
  // async's runtime dependency on core is an exact release pin, not a range: the
  // behavior package must never resolve a different core than the one it shipped with.
  const asyncManifest = JSON.parse(readFileSync(resolve(consumer, 'node_modules/@wavelo/async/package.json'), 'utf8'));
  const coreManifest = JSON.parse(readFileSync(resolve(consumer, 'node_modules/@wavelo/core/package.json'), 'utf8'));
  if (asyncManifest.dependencies?.['@wavelo/core'] !== coreManifest.version) {
    throw new Error(`@wavelo/async pins @wavelo/core@${asyncManifest.dependencies?.['@wavelo/core']}, installed package is ${coreManifest.version}`);
  }
});

check('the declared Vue 3.0 floor type-checks and runtime-renders the packed package', () => {
  rmSync(vueFloorConsumer, { recursive: true, force: true });
  mkdirSync(vueFloorConsumer, { recursive: true });
  writeFileSync(
    resolve(vueFloorConsumer, 'package.json'),
    JSON.stringify(
      {
        name: 'wavelo-vue-floor-consumer',
        private: true,
        version: '1.0.0',
        type: 'module',
        overrides: { '@wavelo/core': coreSpec, '@wavelo/async': tarball('async') },
        dependencies: {
          '@wavelo/core': coreSpec,
          '@wavelo/async': tarball('async'),
          '@wavelo/vue': tarball('vue'),
          '@vue/server-renderer': '3.0.0',
          vue: '3.0.0',
          'vue-tsc': '3.3.14',
          typescript: '6.0.3',
          esbuild: '0.28.2'
        }
      },
      null,
      2
    )
  );
  writeFileSync(
    resolve(vueFloorConsumer, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', skipLibCheck: true }, include: ['check.ts'] }, null, 2)
  );
  writeFileSync(
    resolve(vueFloorConsumer, 'check.ts'),
    `import { Loader } from '@wavelo/vue';
import { useLoadingController } from '@wavelo/async/vue';
const valid: InstanceType<typeof Loader>['$props'] = { type: 'ring', size: 32, 'data-analytics': 'catalog' };
const asyncLoading = useLoadingController<string>({ showDelay: 10 });
const asyncStatus = asyncLoading.snapshot.value.status;
// @ts-expect-error Known Wavelo props must reject the wrong value type.
const invalid: InstanceType<typeof Loader>['$props'] = { size: true };
export { asyncStatus };
`
  );
  writeFileSync(
    resolve(vueFloorConsumer, 'check.mjs'),
    `import { createSSRApp } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { Loader } from '@wavelo/vue';
import { useLoadingController } from '@wavelo/async/vue';
async function main() {
  const html = await renderToString(createSSRApp(Loader, { type: 'ring', label: 'Vue 3 floor' }));
  if (!html.includes('wavelo--ring')) throw new Error('Vue 3.0 floor did not runtime-render');
  const loading = useLoadingController();
  const operation = loading.start();
  operation.succeed('vue3.0');
  if (loading.snapshot.value.status !== 'success') throw new Error('Vue 3.0 async controller did not update');
  loading.dispose();
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
`
  );
  run(['install', '--no-audit', '--no-fund', '--ignore-scripts'], vueFloorConsumer);
  node(['node_modules/vue-tsc/bin/vue-tsc.js', '--noEmit', '-p', 'tsconfig.json'], vueFloorConsumer);
  node(['node_modules/esbuild/bin/esbuild', 'check.mjs', '--bundle', '--platform=node', '--format=cjs', '--outfile=dist/check.cjs'], vueFloorConsumer);
  node(['dist/check.cjs'], vueFloorConsumer);
});

check('the declared React 16.8 floor renders and type-checks the packed package', () => {
  rmSync(reactFloorConsumer, { recursive: true, force: true });
  mkdirSync(reactFloorConsumer, { recursive: true });
  writeFileSync(
    resolve(reactFloorConsumer, 'package.json'),
    JSON.stringify(
      {
        name: 'wavelo-react-floor-consumer',
        private: true,
        version: '1.0.0',
        type: 'module',
        overrides: { '@wavelo/core': coreSpec, '@wavelo/async': tarball('async') },
        dependencies: {
          '@wavelo/core': coreSpec,
          '@wavelo/async': tarball('async'),
          '@wavelo/react': tarball('react'),
          react: '16.8.0',
          'react-dom': '16.8.0',
          '@types/react': '16.8.19',
          '@types/react-dom': '16.8.4',
          typescript: '5.7.3',
          esbuild: '0.28.2'
        }
      },
      null,
      2
    )
  );
  writeFileSync(
    resolve(reactFloorConsumer, 'check.ts'),
    `import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Loader, type WaveloProps } from '@wavelo/react';
import { useLoadingController, type UseLoadingControllerResult } from '@wavelo/async/react';
import { createLoadingController } from '@wavelo/async';
const config: WaveloProps = { type: 'ring', size: 32, label: 'Loading' };
export const html = renderToStaticMarkup(createElement(Loader, config));
export const asyncHook = useLoadingController;
export const asyncType: typeof createLoadingController = createLoadingController;
const unusedController: UseLoadingControllerResult<string> | null = null;
export { unusedController };
`
  );
  writeFileSync(
    resolve(reactFloorConsumer, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: 'ES2020', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', skipLibCheck: true, esModuleInterop: true }, include: ['check.ts'] }, null, 2)
  );
  writeFileSync(
    resolve(reactFloorConsumer, 'check.mjs'),
    `import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Loader } from '@wavelo/react';
import { useLoadingController } from '@wavelo/async/react';
import { createLoadingController } from '@wavelo/async';
const html = renderToStaticMarkup(createElement(Loader, { type: 'ring', size: 32, label: 'Loading' }));
if (!html.includes('wavelo--ring')) throw new Error('React 16.8 floor lost the loader');
if (typeof useLoadingController !== 'function') throw new Error('React 16.8 async binding was not exported');
const controller = createLoadingController();
controller.start().succeed('react16.8');
if (controller.getSnapshot().status !== 'success') throw new Error('React 16.8 floor async controller failed');
controller.dispose();
`
  );
  run(['install', '--no-audit', '--no-fund', '--ignore-scripts'], reactFloorConsumer);
  node(['node_modules/typescript/bin/tsc', '--noEmit', '-p', 'tsconfig.json'], reactFloorConsumer);
  node(['node_modules/esbuild/bin/esbuild', 'check.mjs', '--bundle', '--platform=node', '--format=cjs', '--outfile=dist/check.cjs'], reactFloorConsumer);
  node(['dist/check.cjs'], reactFloorConsumer);
});

check('the declared Svelte 5.0 floor compiles and runtime-renders the packed component', () => {
  rmSync(svelteFloorConsumer, { recursive: true, force: true });
  mkdirSync(svelteFloorConsumer, { recursive: true });
  writeFileSync(
    resolve(svelteFloorConsumer, 'package.json'),
    JSON.stringify(
      {
        name: 'wavelo-svelte-floor-consumer',
        private: true,
        version: '1.0.0',
        type: 'module',
        overrides: { '@wavelo/core': coreSpec, '@wavelo/async': tarball('async') },
        dependencies: {
          '@wavelo/core': coreSpec,
          '@wavelo/async': tarball('async'),
          '@wavelo/svelte': tarball('svelte'),
          svelte: '5.0.0',
          typescript: '5.7.3'
        }
      },
      null,
      2
    )
  );
  writeFileSync(
    resolve(svelteFloorConsumer, 'check.mjs'),
    `import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import ts from 'typescript';
import { createLoadingStore } from '@wavelo/async/svelte';
const source = await readFile(fileURLToPath(import.meta.resolve('@wavelo/svelte/WaveloLoader.svelte')), 'utf8');
const match = source.match(/<script lang="ts">([\\s\\S]*?)<\\/script>/);
if (!match) throw new Error('The packed component lost its TypeScript script');
const script = ts.transpileModule(match[1], { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText;
const prepared = source.replace(match[0], '<script>' + script + '</script>');
let server;
for (const generate of ['client', 'server']) {
  const result = compile(prepared, { generate, filename: 'WaveloLoader.svelte' });
  if (result.warnings.length) throw new Error(generate + ': ' + result.warnings.join(', '));
  if (generate === 'server') server = result;
}
await writeFile('WaveloLoader.server.mjs', server.js.code);
const { default: WaveloLoader } = await import('./WaveloLoader.server.mjs');
const html = render(WaveloLoader, { props: { type: 'ring', label: 'Svelte 5 floor' } }).body;
if (!html.includes('wavelo--ring')) throw new Error('Svelte 5.0 floor did not runtime-render');
const loadingStore = createLoadingStore();
let lastSnapshot = loadingStore.getSnapshot();
const unsubscribe = loadingStore.subscribe((snapshot) => { lastSnapshot = snapshot; });
loadingStore.start().succeed('svelte5.0');
unsubscribe();
loadingStore.dispose();
if (lastSnapshot.status !== 'success') throw new Error('Svelte 5.0 async store did not update');
`
  );
  run(['install', '--no-audit', '--no-fund', '--ignore-scripts'], svelteFloorConsumer);
  node(['check.mjs'], svelteFloorConsumer);
});

check('the declared Angular 14 floor compiles and runtime-renders a packed consumer', () => {
  rmSync(angularFloorConsumer, { recursive: true, force: true });
  mkdirSync(angularFloorConsumer, { recursive: true });
  writeFileSync(
    resolve(angularFloorConsumer, 'package.json'),
    JSON.stringify(
      {
        name: 'wavelo-angular-floor-consumer',
        private: true,
        version: '1.0.0',
        type: 'module',
        overrides: { '@wavelo/core': coreSpec, '@wavelo/async': tarball('async') },
        dependencies: {
          '@wavelo/core': coreSpec,
          '@wavelo/async': tarball('async'),
          '@wavelo/angular': tarball('angular'),
          '@angular/common': '14.3.0',
          '@angular/compiler': '14.3.0',
          '@angular/compiler-cli': '14.3.0',
          '@angular/core': '14.3.0',
          '@angular/platform-browser': '14.3.0',
          '@angular/platform-browser-dynamic': '14.3.0',
          '@angular/platform-server': '14.3.0',
          rxjs: '7.8.2',
          'zone.js': '0.11.8',
          typescript: '4.8.4'
        }
      },
      null,
      2
    )
  );
  writeFileSync(
    resolve(angularFloorConsumer, 'app.ts'),
    `import { Component } from '@angular/core';
import { LoaderComponent } from '@wavelo/angular';
@Component({ selector: 'app-root', standalone: true, imports: [LoaderComponent], template: '<wavelo-loader type="ring" label="Loading"></wavelo-loader>' })
export class AppComponent {}
`
  );
  writeFileSync(
    resolve(angularFloorConsumer, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { target: 'ES2020', module: 'ES2020', moduleResolution: 'node', experimentalDecorators: true, skipLibCheck: true, outDir: 'dist', lib: ['ES2020', 'DOM'] }, angularCompilerOptions: { compilationMode: 'partial' }, files: ['app.ts'] }, null, 2)
  );
  writeFileSync(
    resolve(angularFloorConsumer, 'check.mjs'),
    `import 'zone.js/bundles/zone-node.umd.js';
import '@angular/compiler';
import { renderApplication } from '@angular/platform-server';
import { createAngularLoadingController } from '@wavelo/async/angular';
import { AppComponent } from './dist/app.js';
const html = await renderApplication(AppComponent, { document: '<html><body><app-root></app-root></body></html>', url: 'http://localhost/', appId: 'wavelo-floor' });
if (!html.includes('wavelo--ring')) throw new Error('Angular 14 floor did not runtime-render');
const loading = createAngularLoadingController();
const subscription = loading.subscribe(() => {});
loading.start().succeed('angular14');
if (loading.getSnapshot().status !== 'success') throw new Error('Angular 14 async controller did not update');
subscription.unsubscribe();
loading.destroy();
`
  );
  run(['install', '--no-audit', '--no-fund', '--ignore-scripts'], angularFloorConsumer);
  node(['node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js', '-p', 'tsconfig.json'], angularFloorConsumer);
  node(['check.mjs'], angularFloorConsumer);
});

rmSync(consumer, { recursive: true, force: true });
rmSync(vueFloorConsumer, { recursive: true, force: true });
rmSync(reactFloorConsumer, { recursive: true, force: true });
rmSync(svelteFloorConsumer, { recursive: true, force: true });
rmSync(angularFloorConsumer, { recursive: true, force: true });
rmSync(tarballDirectory, { recursive: true, force: true });

if (failures.length) {
  console.error(`Packed artefacts failed ${failures.length} check(s):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`Packed verification passed: ${packageDefinitions.length} tarballs installed into a fresh project rendered, type checked and shipped their licence and README.`);
