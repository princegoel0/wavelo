# Recipes

Copy-paste integrations for the cases that decide whether a loading library is
worth installing. Each one says what it was verified by: **tested** means it runs in
this repository's suite, **documented** means the API is real and the wiring is the
framework's own, which this repository does not install.

The rule behind all of them is the same two facts: Wavelo renders markup and never
inlines CSS, and every dimension, colour and timing is a `--wavelo-*` custom property
(see the token table in [../README.md](../README.md)).

## Server rendering

Include the sheet once in the document head. Importing it through the bundler is the
shortest path; `renderStylesheets` is the one that ships only the slices the page
actually rendered.

```ts
import { renderStylesheets } from '@wavelo/core/styles';

head(renderStylesheets(results.map((result) => result.css)));
```

| Stack | Recipe | Verified by |
| --- | --- | --- |
| React 19 `renderToStaticMarkup` | `renderReactLoader(props, defaults)` from `@wavelo/react/server` returns `{ html, css }`; put the markup in the body and the slices in the head, or import `@wavelo/core/styles.css` once | tested (`tests/framework.test.mjs`) |
| Vue 3 `renderToString` | `renderVueLoader(props, defaults)`, same split; `ensureStyles` runs in `watchEffect` on the client only | tested |
| Angular SSR `renderApplication` | add `node_modules/@wavelo/core/styles.css` to the server builder's `styles` | tested (`tests/angular-ssr.test.mjs`) |
| Svelte 5 `render()` / SvelteKit 3 | import the sheet in `src/app.css` or `+layout.svelte`; the component calls `ensureStyles` in an `$effect`, which does not run during SSR | server-rendered in `tests/framework.test.mjs`; SvelteKit production build verified |
| Next.js app router | `import '@wavelo/core/styles.css'` in the root layout; `<Loader>` already declares its own client boundary, and `@wavelo/react/server` is the half that stays on the server | boundary and server entry tested (`npm run verify:react`, `npm run pack:verify`); Next.js wiring documented |
| Nuxt 4 | add `@wavelo/core/styles.css` to `css: []` in `nuxt.config.ts` and register the component in a plugin | production build verified |
| Astro | `import '@wavelo/core/styles.css'` in the layout, or render the markup at build time with `renderLoader` from an `.astro` file — the core has no framework peer | documented |
| Vite / plain SPA | nothing: `ensureStyles` injects each slice on first use and shares it | tested |

A server-rendered page that skips the sheet still renders correct markup — with no
styling. That is the deliberate trade for not shipping one copy of the stylesheet per
component instance.

[`examples/`](../examples/README.md) has these stacks as runnable projects, and
`npm run verify:examples` compiles them against the built packages.

## React Server Components

The package is split in two so that each half of an App Router tree imports the
half it needs. `Loader` injects its stylesheet slice in an effect, so the module
that defines it declares a client boundary — rendering it from a Server Component
needs no wrapper file of your own:

```tsx
// app/thread-preview.tsx — a Server Component
import { Loader } from '@wavelo/react';

export default function Preview() {
  return <Loader type="typing-dots" label="Assistant is typing" />;
}
```

When the state is already known while the page renders, `@wavelo/react/server` is
the narrower shape: a function that returns strings, uses no hooks and declares no
boundary, so the loader costs no JavaScript at all. Include the sheet once:

```tsx
// app/thread-preview.tsx — a Server Component
import { renderReactLoader } from '@wavelo/react/server';

const loader = renderReactLoader({ type: 'typing-dots', label: 'Assistant is typing' });

export default function Preview() {
  return <div dangerouslySetInnerHTML={{ __html: loader.html }} />;
}
```

```css
/* app/globals.css, imported by the root layout */
@import '@wavelo/core/styles.css';
```

`renderStylesheets(slices)` is the same trade with a smaller head: it emits only the
slices the page actually rendered, so a route that shows one ring does not send the sheet
for the other 97 designs.

Verified: `npm run verify:react` reads the built files — the client entry declares a
boundary, the server entry declares none and reaches no module inside the package that
does, and the package entry still exports all eight names — and `npm run pack:verify`
resolves `@wavelo/react`, `@wavelo/react/client` and `@wavelo/react/server` out of the
installed tarball, checks the directives there and renders through the server entry with
no DOM. The markup/stylesheet split is tested in `tests/framework.test.mjs`, and slice
injection in Chromium. The App Router runtime itself is not installed here: there is no
Next.js fixture in this repository, so how the bundler applies those boundaries stays
documented rather than executed.

## Content security policy

Under `style-src` without `'unsafe-inline'`, an injected `<style>` needs the page's
nonce. Declare it once and every injection carries it:

```html
<head><meta name="wavelo-csp-nonce" content="{nonce}"></head>
```

`ensureStyles(css, { nonce })`, `mountLoader(element, config, { nonce })` and
`renderStylesheets(slices, { nonce })` take it explicitly when the caller knows it.
The nonce is read per injection, never stored in a module, so two responses rendered
in one process cannot share one. Tested in `tests/browser.test.mjs` against a real
CSP header, including the counterfactual: the same page without the meta element is
unstyled.

## Tailwind CSS v4

Tailwind v4 exposes its own tokens as custom properties, so a Wavelo token can read
them directly — no plugin, no build step:

```css
@import 'tailwindcss';

@theme {
  --color-brand: oklch(0.58 0.19 264);
}

:root {
  --wavelo-color: var(--color-brand);
  --wavelo-duration: 1.2s;
  --wavelo-stroke: 3px;
}
```

Per-surface styling uses ordinary selectors, which reach the loader because it renders
in the light DOM:

```css
.dark-panel {
  --wavelo-color: var(--color-brand);
  --wavelo-skeleton-base: var(--color-neutral-800);
  --wavelo-skeleton-highlight: var(--color-neutral-700);
}

@utility loader-small {
  --wavelo-size: 1em;
}
```

### Utility classes on the loader itself

A class passed as `className` lands on the same element as Wavelo's own rules, and it
wins: measured in Chromium with the consumer stylesheet loaded before the Wavelo sheet, a
class setting `width` and `height` to 24px overrode the sheet's
`width: var(--wavelo-width, var(--wavelo-size, 2rem))`. Sizing by utility class needs no
token at all.

Colour is the exception, and it is deliberate. The sheet declares an explicit default, so
a parent's `text-indigo-600` does not reach the loader — the element resolves its own
`color` first. Either ask for the inherited colour:

```tsx
<Loader type="ring" color="currentColor" className="text-indigo-600 dark:text-indigo-400" />
```

or set the token, which is what the class is for anyway:

```tsx
<Loader type="ring" className="[--wavelo-color:var(--color-indigo-600)] dark:[--wavelo-color:var(--color-indigo-400)]" />
```

`className` accepts the shapes real stylesheets emit: variants (`dark:`, `md:`,
`group-hover:`, `motion-safe:`), arbitrary values (`[--wavelo-size:24px]`,
`bg-red-500/50`, `data-[state=open]:opacity-50`, `[mask-image:linear-gradient(90deg,#fff,transparent)]`),
and `!` important. Arbitrary *selector* variants (`[&>*]:mt-2`) are refused, because `&`
and `>` have no business in an attribute value — put those rules on a wrapper element.
Quotes, angle brackets, semicolons, braces, backslashes, control characters and anything
over 256 characters are rejected with a `LoaderConfigurationError` naming the value.

Set the token rather than the property it backs. Wavelo's own rules declare `width`,
`height`, `color`, `display`, `background` and the animation longhands from those
tokens, and an injected slice is appended to `<head>` — after the page's own
stylesheet in document order — so a utility like `size-6` or `text-brand` loses to it
on equal specificity. The token always wins, and so does the `color`/`size` option,
which lands as an inline declaration on the element itself.

## Dark mode

`theme` is the page's palette, not one design's colour: it sets the fallback colour,
the skeleton shimmer and the overlay scrim together.

```tsx
<Loader type="skeleton-card" theme="system" />
```

`system` follows `prefers-color-scheme`; `dark` and `light` force it. An explicit
`color` or `backgroundColor` still wins, and a page that wants a palette of its own
sets `--wavelo-color` and `--wavelo-scrim` in a rule instead.

## Sizing that follows the container

```css
.card { container-type: inline-size }
```

```ts
renderLoader({ type: 'ring', size: '12cqi' });           // 12% of the card
renderLoader({ type: 'progress-bar', width: '100%' });  // the card's width
```

Container and viewport units are accepted wherever a dimension is, and
`tests/browser.test.mjs` measures a `cqi`-sized loader inside two containers of
different widths.

## Route progress

```ts
import { createRouteProgress } from '@wavelo/core';

const bar = createRouteProgress();
router.beforeEach(() => bar.start());
router.afterEach(() => bar.done());
```

See [FRAMEWORKS.md](FRAMEWORKS.md) for the React, Vue and Angular wiring, and
[../packages/core/README.md](../packages/core/README.md) for `set()`, `destroy()` and
why the bar carries no label by default.

## Stateful micro-interactions (`data-wavelo-state`)

Loaders designed for lifecycle feedback (`success-ring`, `error-shake`, `button-confirm`) react to `data-wavelo-state="loading | success | error | idle"`. All `data-*` attributes pass through untouched:

```tsx
import { useState } from 'react';
import { Loader } from '@wavelo/react';

function SubmitButton() {
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'idle'>('loading');

  return (
    <button disabled={status === 'loading'}>
      <Loader type="button-confirm" data-wavelo-state={status} />
      <span>Submit</span>
    </button>
  );
}
```

The success state displays `--wavelo-success-color` (default `#22c55e`), while the error state displays `--wavelo-error-color` (default `#ef4444`).

## Constellation patterns (`data-wavelo-constellation`)

`constellation` is the one design whose geometry comes from the page rather than the
catalog. Five star patterns ship with it, each a block of rules in the dots slice keyed on
the attribute. The renderer always emits seven star slots; a pattern places five or seven
of them and hides the rest.

| Value | Stars | Pattern |
| --- | --- | --- |
| `ursa-major` | 7 | The Big Dipper — the default, and what an unrecognised name falls back to |
| `orion` | 7 | The Hunter: Betelgeuse tinted orange at the shoulder, Rigel blue at the foot |
| `cassiopeia` | 5 | The Queen's W |
| `cygnus` | 5 | The Northern Cross, on two perpendicular line segments |
| `ursa-minor` | 7 | The Little Dipper, with Polaris as the brightest star at the handle's end |

Both routes render the same sheet, so pick whichever the call site already has:

```tsx
<Loader type="constellation" data-wavelo-constellation="orion" />

{/* or ask for the pattern by name and let the preset registry resolve it */}
<Loader type="constellation-orion" />
```

```js
import { renderLoader } from '@wavelo/core';

renderLoader({ type: 'constellation', 'data-wavelo-constellation': 'cassiopeia' });
```

The attribute is validated, not forwarded blind: a value outside the five would leave the
seven stars stacked at the box origin, so an unknown name renders `ursa-major`. The sheet
is the same whichever pattern is asked for — the patterns are rules in one slice, so a
page mixing constellations injects the dots slice once.

## Cascade Layers (`@wavelo/core/styles.layer.css`)

For Tailwind CSS v4 or applications using CSS Cascade Layers, import the layered catalog stylesheet so unlayered consumer utilities always win regardless of import order:

```css
@layer theme, base, wavelo, components, utilities;
@import '@wavelo/core/styles.layer.css';
```

## Accessible loading overlay container

To cover a table, form, or card while refreshing without layout shift, mark the container `aria-busy` and render `overlay` inside a `position: relative` wrapper:

```tsx
<section aria-busy={busy} style={{ position: 'relative' }}>
  <div inert={busy ? true : undefined}>
    {/* table, card, or form content */}
  </div>
  <Loader type="overlay" loading={busy} label="Refreshing results" />
</section>
```

## Request-scoped SSR slice collector (`createStyleCollector`)

Instead of shipping the entire catalog stylesheet, collect only the slices rendered during a request:

```ts
import { createStyleCollector, renderLoader } from '@wavelo/core';

const styles = createStyleCollector({ nonce });
const spinner = renderLoader({ type: 'ring', label: 'Loading' });
styles.add(spinner);

const headMarkup = styles.markup(); // deduplicated <style> tags for the slices rendered
```

## Router & data-fetching recipes

### Next.js App Router (`createRouteProgress`)

Mount the provider once around the client navigation UI. It owns the controller and
destroys it on unmount; `navigate` starts the bar before the router transition and
finishes it when that transition settles, without flashing a completed bar on mount.

```tsx
'use client';
import {
  createContext, useCallback, useContext, useEffect, useRef, useTransition,
  type ReactNode
} from 'react';
import { useRouter } from 'next/navigation';
import { createRouteProgress } from '@wavelo/core';

const RouteProgressContext = createContext<((href: string) => void) | null>(null);

export function RouteProgressProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const bar = useRef<ReturnType<typeof createRouteProgress> | null>(null);
  const wasPending = useRef(false);

  const ensureBar = useCallback(() => {
    if (!bar.current) bar.current = createRouteProgress({ color: '#6366f1' });
    return bar.current;
  }, []);

  useEffect(() => {
    const progress = ensureBar();
    return () => {
      progress.destroy();
      if (bar.current === progress) bar.current = null;
      wasPending.current = false;
    };
  }, [ensureBar]);

  useEffect(() => {
    if (wasPending.current && !isPending) bar.current?.done();
    wasPending.current = isPending;
  }, [isPending]);

  const navigate = useCallback((href: string) => {
    ensureBar().start();
    startTransition(() => router.push(href));
  }, [ensureBar, router]);

  return <RouteProgressContext.Provider value={navigate}>{children}</RouteProgressContext.Provider>;
}

export function useRouteProgress() {
  const navigate = useContext(RouteProgressContext);
  if (!navigate) throw new Error('useRouteProgress must be used inside RouteProgressProvider');
  return navigate;
}

// In a client component:
const navigate = useRouteProgress();
<button onClick={() => navigate('/dashboard')}>Dashboard</button>
```

### Vue Router / SvelteKit / Angular Router

```ts
// Vue Router
const bar = createRouteProgress();
router.beforeEach(() => bar.start());
router.afterEach(() => bar.done());
```

```ts
// Angular Router
router.events.subscribe((event) => {
  if (event instanceof NavigationStart) bar.start();
  if (event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError) bar.done();
});
```

### React `<Suspense>` & TanStack Query

```tsx
<Suspense fallback={<Loader type="skeleton-card" count={3} />}>
  <Dashboard />
</Suspense>

// TanStack Query: skeleton on first load, overlay scrim on background refetch
if (isPending) return <Loader type="skeleton-table" count={5} />;
return (
  <div aria-busy={isFetching} style={{ position: 'relative' }}>
    <DataTable data={data} />
    <Loader type="overlay" loading={isFetching} label="Updating rows" />
  </div>
);
```

## Async operation controllers (`@wavelo/async`)

A route bar answers "is anything happening". A controller answers the harder questions a
real request raises: which response is the one the screen should show, whether a spinner
should have painted at all for work that took 80ms, and what the difference is between an
operation that failed and one the user walked away from. The controller is headless, so
every framework binds the same snapshot; each of the five maintained examples binds one of
its own, and [../examples/README.md](../examples/README.md) names the file.

| Binding | Entry point | Demonstrated by |
| --- | --- | --- |
| React hook | `useLoadingController`, `useTaskGroup` from `@wavelo/async/react` | `examples/next-app-router` (controller), `examples/react-vite` (task group) |
| Vue composable | `useLoadingController`, `useTaskGroup` from `@wavelo/async/vue` | `examples/nuxt` (controller) |
| Svelte store | `createLoadingStore`, `createTaskGroupStore` from `@wavelo/async/svelte` | `examples/sveltekit` (loading store) |
| Angular wrapper | `createAngularLoadingController`, `createAngularTaskGroup` from `@wavelo/async/angular` | `examples/angular-standalone` (controller) |
| DOM handle | `createLoaderHandle`, `bindBusyRegion`, `mountStatusRegion` from `@wavelo/async/dom` | documented here, unit-tested in `tests/async.test.mjs` |
| Web Component | `bindControllerToElement` from `@wavelo/async/web-components` | documented here, writes onto `<wavelo-loader>` |

The three timing options are the whole presentation contract, and they are what lets a call
site stop hand-writing `setTimeout`: `showDelay` holds a loader off screen until the
operation has earned it, `minVisible` keeps one that painted from blinking out, and
`slowThreshold` is the moment a long operation can be given its own copy. Verified by
`tests/async.test.mjs` and by `npm run verify:examples`, which compiles every binding's call
site against the built declarations.

```tsx
// React: the latest start() owns the screen, and visible is not the same thing as pending.
'use client';
import { useLoadingController } from '@wavelo/async/react';

const { snapshot, start, reset } = useLoadingController({ showDelay: 150, minVisible: 300, slowThreshold: 1200 });

function save() {
  const operation = start(); // supersedes whatever save is already in flight
  void (async () => {
    const draft = await persistDraft();
    if (!operation.isCurrent()) return; // a newer click took the button over while this ran
    operation.succeed(draft);
    setTimeout(() => reset(), 1600); // the design's own success hold, not the request's
  })();
}
```

```ts
// Vue: the snapshot is a shallow ref, so the component derives its own computeds from it.
import { useLoadingController } from '@wavelo/async/vue';

const saving = useLoadingController({ showDelay: 150, minVisible: 300 });
const pending = computed(() => saving.snapshot.value.pending);
const shown = computed(() => saving.snapshot.value.visible);
```

```svelte
<!-- Svelte: a readable store, so $saving subscribes and the morph stays an attribute. -->
<script>
  import { createLoadingStore } from '@wavelo/async/svelte';
  import WaveloLoader from '@wavelo/svelte/WaveloLoader.svelte';

  const saving = createLoadingStore({ showDelay: 150, minVisible: 300, slowThreshold: 1200 });

  // Five statuses, four design states: a cancelled save is not an error a reader caused,
  // so it returns to idle. A settled success still needs the design held while it confirms.
  const designState = (status) =>
    status === 'pending' ? 'loading' : status === 'success' ? 'success' : status === 'error' ? 'error' : 'idle';
  const state = $derived(designState($saving.status));
  const showDesign = $derived($saving.visible || $saving.status === 'success');

  $effect(() => () => saving.dispose());
</script>

<button disabled={$saving.pending} aria-busy={$saving.pending}>
  {state === 'success' ? 'Saved' : state === 'loading' ? 'Saving' : 'Save draft'}
</button>
<WaveloLoader type="button-confirm" size={20} data-wavelo-state={state} loading={showDesign} />
```

```ts
// Angular: Observable-compatible, so it lands in a signal without AsyncPipe or Signals.
readonly saving = createAngularLoadingController({ showDelay: 150, minVisible: 300 });
readonly snapshot = signal(this.saving.getSnapshot());
private readonly subscription = this.saving.subscribe((next) => this.snapshot.set(next));

ngOnDestroy(): void {
  this.subscription.unsubscribe();
  this.saving.destroy();
}
```

More than one request behind a single spinner is a task group, not a counter: the weight is
what keeps a bar honest when the second of two stages is three times the work of the first,
and `indeterminate` is the difference between an honest 50% and a made-up one.

```ts
import { createTaskGroup } from '@wavelo/async';

const group = createTaskGroup();
group.start('validate', { total: 1 });
group.complete('validate');
group.start('persist', { weight: 3, total: 1 });
group.update('persist', 1, 3);

// 1 of 4 weighted units done: validate contributes its full weight, persist one third of its.
group.getSnapshot(); // { busy: true, pendingCount: 1, percent: 50, indeterminate: false, … }
```

Without a framework, the same snapshot can drive DOM directly. `createLoaderHandle` patches
compatible visual and ARIA attributes in place, so a CSS transition interpolates instead of
swapping nodes; `bindBusyRegion` reference-counts `aria-busy` across nested owners; and
`mountStatusRegion` keeps one polite `role="status"` node per container instead of one per
loader. These are unit-tested against a DOM implementation and are deliberately not one of
the five runnable projects.

```ts
import { createLoadingController } from '@wavelo/async';
import { bindBusyRegion, createLoaderHandle, mountStatusRegion } from '@wavelo/async/dom';

const controller = createLoadingController({ showDelay: 150, minVisible: 300 });
const loader = createLoaderHandle(document.querySelector('#slot')!, { type: 'ring', label: 'Saving' });
const releaseBusy = bindBusyRegion(document.querySelector('#panel')!).bindController(controller);
const status = mountStatusRegion(document.querySelector('#panel')!);

await controller.run(async (operation) => persistDraft(operation.signal));

loader.destroy();
status.destroy();
releaseBusy();
controller.dispose();
```

`@wavelo/async/web-components` is the one-call form of the same idea:
`bindControllerToElement(controller, element)` writes `loading`, `data-wavelo-state` and
`aria-busy` onto a `<wavelo-loader>` as the controller moves, and returns the unsubscribe.
The element itself still comes from `@wavelo/web-components/register`, and a page that
renders before an effect can run `ensureStyles` still imports `@wavelo/core/styles.css`.

The React binding declares its own client boundary: `@wavelo/async/react` carries
`'use client'` in the built file, so a component in the Next.js App Router imports the hook
directly and a Server Component never has to wrap it. The headless entries carry no
boundary, so `@wavelo/async`, `/stages`, `/transfer`, `/ai`, `/skeleton`, `/testing` and
`/innovation-*` stay constructible in a Server Component or a `.server.ts` module.
`npm run verify:react` asserts both halves of that sentence against the built artifact.

## Every async entry point

| Entry | What is in it | Recipe below |
| --- | --- | --- |
| `@wavelo/async` | `createLoadingController`, `createTaskGroup`, `createAnnouncementPolicy` | the two sections above |
| `@wavelo/async/dom` | `createLoaderHandle`, `bindBusyRegion`, `mountStatusRegion` | the DOM recipe above |
| `@wavelo/async/react` | `useLoadingController`, `useTaskGroup` | the React snippet above |
| `@wavelo/async/vue` | `useLoadingController`, `useTaskGroup` | the Vue snippet above |
| `@wavelo/async/svelte` | `createLoadingStore`, `createTaskGroupStore` | the Svelte snippet above |
| `@wavelo/async/angular` | `createAngularLoadingController`, `createAngularTaskGroup` | the Angular snippet above |
| `@wavelo/async/web-components` | `bindControllerToElement` | the paragraph above |
| `@wavelo/async/stages` | `createStageProgress`, `createWorkflowGraph` | stages and branches |
| `@wavelo/async/transfer` | `observeResponseStream`, `observeXhrProgress`, `formatTransferRate`, `createBatchTransfer` | measured transfer progress |
| `@wavelo/async/ai` | `createAiStreamPresenter` | streaming phases |
| `@wavelo/async/skeleton` | `renderSkeletonTree`, `reserveGeometry`, `skeletonFromSchema` | placeholder geometry |
| `@wavelo/async/boundary` | `createLoadingBoundary`, `createMediaReadiness` | content and media states |
| `@wavelo/async/action-button` | `bindLoadingButton` | submit-once buttons |
| `@wavelo/async/runtime` | `createVisibilityCoordinator`, `createTargetStyleManager`, `createLoadingDiagnostics` | offscreen and shadow targets |
| `@wavelo/async/themes` | `createThemePack`, `getLowMotionPose` | shared brand defaults |
| `@wavelo/async/custom-registry` | `createCustomDesignRegistry` | an in-house design |
| `@wavelo/async/schema` | `generateConfigSchema`, `generateCapabilityManifest` | editor completion |
| `@wavelo/async/export` | `exportLoaderBundle`, `exportStaticStrictCsp` | build-time export, strict CSP |
| `@wavelo/async/router` | `bindRouterNavigation`, `mapQueryState` | navigation ownership |
| `@wavelo/async/testing` | `createFakeClock` | deterministic tests |
| `@wavelo/async/innovation-ui` | `createPartialReveal`, `createAttentionCoordinator`, `applyRtlLayout` | partial reveal, attention, RTL |
| `@wavelo/async/innovation-progress` | `createStallMonitor`, `createWorkerProgressBridge`, `createTruthfulSmoother` | stalls, workers, smoothing |
| `@wavelo/async/innovation-session` | `createHandoffSnapshot`, `restoreHandoffSnapshot`, `createSessionRecorder`, `replaySession`, `createTimingCalibrator` | handoff, replay, calibration |

The worker bridge now has a maintained React + Vite consumer example; see
[examples/README.md](../examples/README.md). The coordinator, session/snapshot pair and
strict-CSP export still have tests in this repository but no maintained example project
of their own, as [V0_9_FEATURES.md](V0_9_FEATURES.md) records for F34, F37–F39 and F41.
The recipes below remain the consumer contract; the behavior is
`tests/async-f33-f42.test.mjs`.

## Honest presentation on top of a controller

`createStallMonitor` separates an operation that has simply been running a long time
(`snapshot.isSlow`, which is F02's elapsed threshold) from one whose updates stopped
arriving. It only reports the second, and the reason is whatever the application says it is:

```ts
import { createLoadingController } from '@wavelo/async';
import { createStallMonitor, createTruthfulSmoother } from '@wavelo/async/innovation-progress';

const controller = createLoadingController({ slowThreshold: 2000 });
const stall = createStallMonitor(controller, { stallTimeoutMs: 4000 });
const off = stall.subscribe((snap) => renderCopies(snap.stalled ? snap.reason : null));

// An application-reported cause replaces the default "Progress updates not received",
// and `deadlineMs` is the application's own countdown value: the monitor stores it and
// hands it back, it never derives one.
stall.setReason('Waiting for file permission', 30_000);

// F42: the display channel approaches the confirmed value and never passes it.
const smooth = createTruthfulSmoother({ reducedMotion: prefersReducedMotion(), stepFactor: 0.35 });
const unsubscribe = controller.subscribe((snap) => {
  smooth.push(snap.progress.percent);
  paintBar(smooth.tick()); // the accessible value stays snap.progress.percent, never this
});

off();
unsubscribe();
stall.dispose();
controller.dispose();
```

CPU work in a worker gets the same treatment through an explicitly versioned envelope. The
bridge binds an operation the application already owns — it never starts or supersedes one —
rejects a stale `operationId`, an out-of-order `seq` or an unrecognised `type` without
consuming that sequence number, coalesces progress to `coalesceMs`, and treats cancellation
as a *request* until the worker acknowledges it with a `cancel` envelope. `dispose()` removes
the port listener and its timer; the worker, the controller and the operation survive.

```ts
import { createWorkerProgressBridge } from '@wavelo/async/innovation-progress';

const operation = controller.start({ max: 100 });
const bridge = createWorkerProgressBridge(worker.port, controller, {
  operation,
  coalesceMs: 50,
  onCancelRequest: ({ operationId }) => worker.postMessage({ command: 'cancel', operationId })
});

// In the worker, every message is `{ v: 1, operationId, seq, type, value?, max? }`.
// Only the worker's `cancel` envelope settles the operation as cancelled.
bridge.requestCancel();
bridge.dispose();
```

A dashboard does not have to wait for all of itself: `createPartialReveal` swaps keyed
regions in place, so a ready price keeps its input focus and its box while the image
behind it is still a skeleton. Region keys must be unique and are matched by attribute
equality (`data-wavelo-region`), and the markup is `innerHTML`, so it is application-owned
and untrusted HTML has no business in it.

```ts
import { createPartialReveal } from '@wavelo/async/innovation-ui';

const reveal = createPartialReveal(card, [
  { key: 'title', skeletonHtml: '<div class="sk sk-line"></div>' },
  { key: 'image', skeletonHtml: '<div class="sk sk-block"></div>' }
], { reducedMotion: prefersReducedMotion() });

reveal.reveal('title', '<h2>Product</h2>'); // only the title region changes
reveal.fail('image', '<p>Image unavailable</p>');
reveal.resetRegion('image'); // back to its own skeleton, layout still reserved
```

## Surviving a reload, and proving a heisenbug

A handoff snapshot is presentation only: an opaque job reference, the last known stage and
percent, an owner scope and an expiry. Restoring produces a `reconnecting` view that the
application resolves against its own source of truth — nothing here resumes a promise or a
transport, and nothing stores a result, an error or a token.

```ts
import { createHandoffSnapshot, restoreHandoffSnapshot } from '@wavelo/async/innovation-session';

sessionStorage.setItem('import-view', createHandoffSnapshot({
  jobRef: job.id, stageId: 'index', percent: 55, userScope: session.userId, ttlMs: 300_000
}));

const restored = restoreHandoffSnapshot(sessionStorage.getItem('import-view')!, { userScope: session.userId });
if (restored) showReconnecting(restored.jobRef, restored.state); // null when expired or a different user
```

The recorder captures state transitions and relative timings — never labels, payloads, URLs
or prompts — and `replaySession` drives those events through `createFakeClock`, so a trace
reproduces the same sequence of statuses in a test with no real sleeps:

```ts
import { createSessionRecorder, replaySession } from '@wavelo/async/innovation-session';
import { createFakeClock } from '@wavelo/async/testing';

const trace = createSessionRecorder(controller, { maxEvents: 200 }).stop();
// trace.truncated is true when maxEvents cut the capture short.
replaySession(trace, createFakeClock()); // same statuses, same order, no network
```

`createTimingCalibrator` turns local durations into a starting point for F02's options. It
only counts completed work, refuses to recommend below `minSamples`, and clears on demand:

```ts
import { createTimingCalibrator } from '@wavelo/async/innovation-session';

const calibrator = createTimingCalibrator({ minSamples: 20 });
calibrator.record('search', elapsedMs, outcome); // 'success' | 'error' | 'cancelled'
calibrator.recommend('search'); // null until 20 completed samples exist
```

## Building an export instead of importing the catalog

`@wavelo/async/export` writes the stylesheet slices for an explicit allowlist, deduplicated,
optionally inside a cascade layer, and reports what the selection actually saved against the
full catalog sheet:

```ts
import { exportLoaderBundle, exportStaticStrictCsp } from '@wavelo/async/export';

const bundle = exportLoaderBundle(['ring', 'skeleton-card'], { layer: true, layerName: 'wavelo' });
// bundle.bytes: { selectedCssBytes, fullCatalogCssBytes, savedBytes }

// F41: for a page under `style-src-attr 'none'`, per-configuration classes replace
// inline style attributes. Values are validated; anything unsafe is reported and skipped.
const strict = exportStaticStrictCsp([
  { className: 'btn-spin', type: 'ring', size: '16px', color: '#6366f1' }
]);
// strict.classCount is the number of rules emitted, strict.diagnostics names the rejects.
writeFile('wavelo-strict.css', strict.css);
```

`exportStaticStrictCsp` covers `size` and `color` per class. A configuration that needs a
value the strict path cannot express produces a diagnostic rather than a silently inline
style, which is the honest version of the claim: this is a bounded allowlist of static
configurations, not runtime styling under any policy.


