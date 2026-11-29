# Framework usage

Every bridge renders the same core markup contract and accepts the same 28
configuration keys; only the lifecycle plumbing differs. None of them inline CSS
— `ensureStyles` puts each stylesheet slice in the document head once, and for
server rendering you include the sheet yourself.

Each bridge also has a runnable project, with the button, route-bar, skeleton and
inline patterns wired the way that framework does them: [`examples/`](../examples/README.md).

## Set it once, then use it

Each bridge has one place to register the options a page or subtree shares, and each
is scoped to a render tree rather than a module, so server rendering cannot leak one
request's settings into another:

| Bridge | Registered defaults | Design bound once |
| --- | --- | --- |
| React | `<WaveloProvider defaults={…}>` | `loaderFor(type, defaults)` |
| Vue | `provideWaveloDefaults(…)` in a parent's setup | `loaderFor(type, defaults)` |
| Svelte | `provideWaveloDefaults(…)` during init | `<WaveloLoader>` with the context's defaults |
| Angular | `providers: [{ provide: WAVELO_DEFAULTS, useValue: … }]` | a component that sets the inputs |
| Web Components | CSS custom properties on an ancestor | — |
| Core and vanilla | `createWavelo(defaults)` | `createWavelo({ type: … })` |

Precedence is always the same, outward to inward: registered defaults, then a bound
component's own options, then what the call site passes. Defaults may name a design
(`{ type: 'ring' }`), so an app can choose its loader once and never repeat it.

## React

```tsx
import { Loader } from '@wavelo/react';

export function Screen() {
  return <Loader type="orbiting-dots" label="Loading data" size={48} paused={false} />;
}
```

`Loader` renders on the server and calls `ensureStyles` in an effect on the
client. For SSR, import the sheet once in your entry:

```ts
import '@wavelo/core/styles.css';
```

`renderReactLoader(props, defaults)` returns the core result (`html`, `css`,
`styleKey`) when you need to place the markup yourself. In an App Router tree the
package is split by boundary, so you choose which half you are importing:

| Import | Where it runs | Use it for |
| --- | --- | --- |
| `@wavelo/react` | both halves | the normal case: `<Loader>` is a client component, `renderReactLoader` is a plain function |
| `@wavelo/react/client` | client | naming the boundary explicitly instead of relying on the entry's |
| `@wavelo/react/server` | server | markup for a Server Component, a route handler or a streaming shell |

A component that always shows one design is worth making once:

```tsx
import { WaveloProvider, loaderFor } from '@wavelo/react';

const ButtonSpinner = loaderFor('ring', { size: 16, color: '#ffffff', label: 'Saving' });

export function SaveButton({ busy }) {
  return (
    <WaveloProvider defaults={{ reducedMotion: 'auto' }}>
      <ButtonSpinner loading={busy} />
    </WaveloProvider>
  );
}
```

`loading={false}` renders no element at all — no markup, no stylesheet, no empty
host left behind.

## Angular

```ts
import { Component } from '@angular/core';
import { LoaderComponent } from '@wavelo/angular';

@Component({
  standalone: true,
  imports: [LoaderComponent],
  template: '<wavelo-loader type="three-dots" label="Loading data" [size]="48" />'
})
export class Screen {}
```

Inputs cover the whole surface. `style` binds as `waveloStyle`, because Angular
already owns `[style]`:

```html
<wavelo-loader type="ring" [waveloStyle]="{ '--wavelo-radius': '12px' }" />
```

`data-*` attributes on the host are read into the configuration. The component
uses `OnPush`, updates on input changes, clears its content on destroy, and the
host element is `display: contents` so it does not affect layout. For SSR add
`@wavelo/core/styles.css` to the server bundle's styles. Defaults for a whole tree
are a provider:

```ts
providers: [{ provide: WAVELO_DEFAULTS, useValue: { color: '#6366f1', size: 32 } }]
```

## Vue

```ts
import { createApp } from 'vue';
import { Loader } from '@wavelo/vue';
import '@wavelo/core/styles.css';

createApp({
  components: { Loader },
  template: '<Loader type="ring" label="Loading data" :size="48" :paused="true" />'
}).mount('#app');
```

The component declares every key except `data-*`, which arrive as fallthrough
attributes and are merged into the configuration. `inheritAttrs` is off, so only
`data-*` attributes reach the core.

The boolean options (`paused`, `decorative`, `loading`, `inline`) are declared
without a type. Vue casts an absent `Boolean` prop to `false`, which would erase a
registered default and hide a loader nobody asked to hide, so an absent prop stays
absent here; `<Loader paused>` and `:paused="true"` both pause, `:paused="false"`
runs. A bound component reads the same way:

```ts
import { provideWaveloDefaults, loaderFor } from '@wavelo/vue';

provideWaveloDefaults({ color: '#6366f1' });      // in a parent's setup
const ButtonSpinner = loaderFor('ring', { size: 16 });
```

```html
<ButtonSpinner :loading="busy" />
```

## Svelte

```svelte
<script>
  import WaveloLoader from '@wavelo/svelte/WaveloLoader.svelte';
</script>

<WaveloLoader type="progress-bar" label="Uploading" value={50} max={100} theme="dark" />
```

The component forwards its `$props()` object straight to `renderLoader`, so any
configuration key reaches the core, and an `$effect` calls `ensureStyles`. It
ships as source, so the consumer's build needs `vitePreprocess`. In SSR, add
`@wavelo/core/styles.css` to the head once.

```svelte
<script>
  import { provideWaveloDefaults } from '@wavelo/svelte';
  provideWaveloDefaults({ size: 32, reducedMotion: 'auto' });
</script>

<WaveloLoader type="ring" loading={busy} />
```

`waveloState` and `waveloProgress` are Svelte stores with the same lifecycle and
progress controls as the React hooks and Vue composables. Auto-subscription keeps
templates concise; call `destroy()` from `onDestroy` when a store is created in a
component.

```svelte
<script>
  import { onDestroy } from 'svelte';
  import { waveloProgress, waveloState } from '@wavelo/svelte';
  import WaveloLoader from '@wavelo/svelte/WaveloLoader.svelte';

  const status = waveloState();
  const progress = waveloProgress({ mode: 'linear', duration: 4000 });
  onDestroy(() => {
    status.destroy();
    progress.destroy();
  });
</script>

<button onclick={() => status.wrapAsync(() => save())}>Save</button>
<WaveloLoader type="progress-bar" value={$progress} loading={$status === 'loading'} />
<span>{$progress}%</span>
```

## Web Components

```html
<head><link rel="stylesheet" href="/node_modules/@wavelo/core/styles.css"></head>
<script type="module">
  import { defineWaveloElements } from '@wavelo/web-components';
  defineWaveloElements();
</script>

<wavelo-loader type="orbiting-dots" label="Loading data" stroke-width="5" reduced-motion="never"></wavelo-loader>
```

Attributes are the configuration keys in kebab case, plus any `data-*`. Setting
an observed attribute re-renders; `defineWaveloElements` is safe to call more
than once and does nothing during server module evaluation. The element renders
into the light DOM, so its slice lands in the document head like everyone else's.

`--wavelo-*` custom properties in the `style` attribute are read as configuration
and applied to the rendered element; the rest of that attribute stays ordinary host
styling, so `<wavelo-loader style="margin-top:1rem">` behaves as it looks. A value
that fails validation cannot blank the loader: it keeps the last valid render,
sets `data-wavelo-error` to the message and logs one console error, rather than
throwing out of the attribute callback.

## Vanilla DOM

```ts
import { mountLoader } from '@wavelo/vanilla';

const detach = mountLoader(document.querySelector('#slot'), { type: 'ring', label: 'Loading' });
```

`mountLoader` injects the slice and returns a detach function that clears the
container without removing a stylesheet other loaders may be using. To configure a
whole app once, bind the defaults:

```ts
import { createWavelo } from '@wavelo/vanilla';

const wavelo = createWavelo({ type: 'ring', color: '#6366f1', size: 32 });
wavelo.render();                               // house ring
wavelo.render({ type: 'orbiting-dots' });      // house style, other design
wavelo.merge({ loading: panel.isOpen });       // a config object for mountLoader
```

## Route progress

`createRouteProgress` comes from the core, so every bridge uses it the same way —
start it on the navigation, finish it when the new view is there:

```tsx
// React: one bar for the layout, started where a route suspends or fetches
function useRouteBar() {
  const bar = useMemo(() => createRouteProgress(), []);
  useEffect(() => () => bar.destroy(), []);
  return bar;
}

function Profile({ id }) {
  const bar = useRouteBar();
  useEffect(() => {
    bar.start();
    return () => bar.done();
  }, [id]);
  return <Loader type="skeleton-line" count={4} loading={!profile} />;
}
```

```ts
// Vue Router
const bar = createRouteProgress();
router.beforeEach(() => bar.start());
router.afterEach(() => bar.done());
```

```ts
// Angular router events
ngOnInit() {
  const bar = createRouteProgress();
  this.router.events.pipe(filter((event) => event instanceof NavigationStart)).subscribe(() => bar.start());
  this.router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => bar.done());
}
```

The bar is the `progress-top` design, so `color`, `height` and `--wavelo-*` options
apply to it like any other loader, and `set(60)` reports a real percentage when the
router has one. It is inert during server rendering, so creating one at module scope
is safe.

## Async loading, per framework

The visual adapters answer "what should this look like". `@wavelo/async` answers "which
request is this, and has it earned a spinner yet" — one headless controller with five
bindings, so the same snapshot drives markup in every stack. Install it next to the adapter
whose design you render:

| Framework | Entry point | What you get |
| :--- | :--- | :--- |
| React | `@wavelo/async/react` | `useLoadingController()`, `useTaskGroup()`; the built entry declares `'use client'`, so a Server Component imports it without a wrapper file |
| Vue | `@wavelo/async/vue` | `useLoadingController()`, `useTaskGroup()` returning a `ShallowRef` snapshot; disposal follows the effect scope or component instance |
| Svelte | `@wavelo/async/svelte` | `createLoadingStore()`, `createTaskGroupStore()` — readable stores, so `$saving` is the snapshot |
| Angular | `@wavelo/async/angular` | `createAngularLoadingController()`, `createAngularTaskGroup()` — Observable-compatible `subscribe`, no Signals required |
| Vanilla / custom element | `@wavelo/async/dom`, `@wavelo/async/web-components` | `createLoaderHandle`, `bindBusyRegion`, `mountStatusRegion`, `bindControllerToElement` |

```tsx
// React: the controller decides what is visible; the component only reads it.
'use client';
import { Loader } from '@wavelo/react';
import { useLoadingController } from '@wavelo/async/react';

function Save({ onSave }) {
  const { snapshot, start } = useLoadingController({ showDelay: 150, minVisible: 300, slowThreshold: 1200 });
  const save = () => {
    const operation = start();
    void onSave().then(
      (result) => operation.isCurrent() && operation.succeed(result),
      (error) => operation.isCurrent() && operation.fail(error)
    );
  };
  return (
    <button onClick={save} disabled={snapshot.pending} aria-busy={snapshot.pending}>
      <Loader type="ring" size={16} loading={snapshot.visible} label={snapshot.isSlow ? 'Still saving' : 'Saving'} />
      {snapshot.status === 'success' ? 'Saved' : 'Save'}
    </button>
  );
}
```

The hooks survive React 18/19 StrictMode's simulated unmount/remount: the object the hook
returns keeps its identity, the controller behind it is rebuilt when the effect cycle
disposes one, and subscriptions made outside the hook reattach to the new instance. After
the real unmount the same calls are inert. `tests/browser-react.test.mjs` runs that against
React in Chromium rather than against a stub.

The controller itself imports no framework, no DOM global and no stylesheet, so the
headless entries (`@wavelo/async`, `/stages`, `/transfer`, `/ai`, `/skeleton`, `/testing`,
`/innovation-*`) declare no client boundary and are constructible in a Server Component.
`@wavelo/core` is an exact runtime dependency only for the entries that paint or style a
loader. [RECIPES.md](RECIPES.md) carries the rest of the surface, and
[../packages/async/README.md](../packages/async/README.md) lists every subpath.

## Host styling, and Wavelo styling

A loader is one element, and two channels reach it. Ordinary CSS on the host — the
wrapper you put around it, or a framework component's own element — controls layout:
`display`, `margin`, `flex`, `gap`, `text-align`. Wavelo never reads those, and its
own rules never set them; the adapter host is `display: contents`, so it adds no box
of its own and your wrapper is the box you are styling.

`--wavelo-*` custom properties are configuration. They can be set in `style` on the
loader, on any ancestor, or in a class rule, and the loader reads the nearest one:

```html
<style>
  .panel { padding: 1rem }                              /* host layout */
  .panel wavelo-loader { --wavelo-color: #94a3b8 }      /* loader configuration */
</style>

<div class="panel">
  <wavelo-loader type="ring" style="--wavelo-size:2rem"></wavelo-loader>
</div>
```

On the custom element the same `style` attribute carries both kinds: the
`--wavelo-*` declarations are read as configuration and everything else stays
ordinary styling. `inline` is the option for a loader that belongs to a line of text
rather than to a block of its own.

## Choosing a design at build time

Framework components select by string at runtime, so their bundles carry every
stylesheet slice. If one design is enough, import it directly and the bundler
drops the rest:

```ts
import { orbitingDots } from '@wavelo/core/loaders/orbiting-dots';
```

## Supported Framework Versions & Peer Ranges

Each adapter's peer range is a support promise, and the columns say what it rests on and which
release CI actually installs. [COMPATIBILITY.md](COMPATIBILITY.md) owns the reasoning; this table
is the short form, and `npm run docs:check` keeps every range here equal to the manifest.

| Package | Declared `peerDependencies` | Floor rests on | Installed in CI |
| :--- | :--- | :--- | :--- |
| `@wavelo/react` | `react: ">=16.8.0 <20.0.0"`, `react-dom: ">=16.8.0 <20.0.0"` (optional) | Only 16.8 API is imported — context, effects, `createElement`; nothing imports `react-dom`. | React 19.3.1 |
| `@wavelo/vue` | `vue: ">=3.0.0 <4.0.0"` | Composition API only: `defineComponent`, `computed`, `watchEffect`, `h`, `provide`, `inject`, `useAttrs`. | Vue 3.5.46 |
| `@wavelo/svelte` | `svelte: ">=5.0.0 <6.0.0"` | The shipped component is runes — `$props()`, `$derived()`, `$effect()`. | Svelte 5.59.2 |
| `@wavelo/angular` | `@angular/core: ">=14.0.0 <23.0.0"` | The package is built with `ngc` in partial mode, and its component declaration carries `minVersion: "14.0.0"`: the metadata and factory declarations around it say 12.0.0, and the floor is the newest of the three, because a linking application must satisfy every declaration. | Angular 22.3.0 |
| `@wavelo/web-components` | *None (zero runtime dependencies)* | Custom Elements v1 in light DOM, no `attachShadow`. | Chromium, Firefox, WebKit |
| `@wavelo/async` | `react: ">=16.8.0 <20.0.0"`, `vue: ">=3.0.0 <4.0.0"`, `svelte: ">=5.0.0 <6.0.0"`, `@angular/core: ">=14.0.0 <23.0.0"` — all optional | The ranges match the visual adapter for each framework, and `peerDependenciesMeta` marks every one optional so installing one binding does not demand the other three. `vue.ts` feature-detects `getCurrentScope`/`onScopeDispose` (3.2+) and falls back to `onUnmounted`, which is what keeps the 3.0 floor true. | React 16.8, Vue 3.0, Svelte 5.0 and Angular 14 floors, each in `npm run pack:verify` |

`@wavelo/angular` is the only one of these that a test could not infer from its imports. A
component compiled by `tsc` alone carries no Ivy definition, so an AOT `ng build` of the snippet
above fails with `NG2012` while every unit test — which loads `@angular/compiler` and runs in
JIT — stays green. `npm run verify:angular` compiles that snippet with the Angular compiler as
part of `npm run check` and CI, so the failure cannot come back.

See [BUNDLE_SIZE.md](BUNDLE_SIZE.md) for the measured difference, and
[RECIPES.md](RECIPES.md) for server rendering, content security policy and Tailwind
wiring per framework.
