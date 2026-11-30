examples/
  README.md                    what each project demonstrates and how to run it
  react-vite/                  Vite + React 19 SPA
  next-app-router/             Next.js App Router: server shell, client island
  nuxt/                        Nuxt 4 with the sheet in global CSS
  sveltekit/                   SvelteKit 3 with runes
  angular-standalone/          Angular 22 standalone component, AOT

Each project is its own npm package on purpose: no workspace linking, no shared
lockfile, so `npm install && npm run dev` inside any folder is the real thing a
consumer would type. The `@wavelo/*` versions they declare are the releases that
carry the API each one uses.

## One-click playgrounds

The gallery links directly to StackBlitz projects rooted at each example:

- [Next.js App Router](https://stackblitz.com/github/princegoel0/wavelo/tree/main/examples/next-app-router)
- [React + Vite](https://stackblitz.com/github/princegoel0/wavelo/tree/main/examples/react-vite)
- [Nuxt](https://stackblitz.com/github/princegoel0/wavelo/tree/main/examples/nuxt)
- [SvelteKit](https://stackblitz.com/github/princegoel0/wavelo/tree/main/examples/sveltekit)
- [Angular standalone](https://stackblitz.com/github/princegoel0/wavelo/tree/main/examples/angular-standalone)

`npm run verify:examples` from the repository root checks these files against the
built packages — it compiles the Svelte and Vue sources, type checks the React and
Angular ones, and refuses any `@wavelo/*` import the shipped declarations do not
export. Run it after changing the library surface; an example that no longer
compiles is a bug in the library or in the example, never a documentation detail.
`npm run verify:examples:build` additionally packs the local 0.9.0 tarballs, installs
each project in a temporary directory, and runs its real production build.

## The four visual patterns the examples cover

The five projects demonstrate these patterns across the framework ecosystem; not
every project includes every pattern.

| Pattern | Why it is the one worth copying |
| --- | --- |
| a spinner inside a button | the button must not change width when the label is replaced, and the loader must be announced |
| a route progress bar | one bar for the whole app, driven by navigation, not by each page |
| a skeleton for a block of content | shape first: the layout must not jump when the data arrives |
| inline in running text | a loader that sits on the text line without pushing it down |

House style, reduced motion and the `data-*` passthrough are configured in each
project's root so the call sites stay short.

## Async loading, in all five

Every maintained example depends on `@wavelo/async@0.9.0` and drives one of its own
operations through that framework's binding, so the visual patterns above sit on top of
a real request rather than a boolean the file has to time by hand. Each binding is the
same controller: `pending` is the request, `visible` is the window the anti-flicker
options (`showDelay`, `minVisible`, `slowThreshold`) decided, `isCurrent()` is what tells
the newest request from the one it replaced, and `reset()` hands the presentation back to
idle.

| Project | Binding it demonstrates | File | What the binding is doing there |
| --- | --- | --- | --- |
| Next.js App Router | `useLoadingController` from `@wavelo/async/react` | `next-app-router/components/save-button.tsx` | latest-request ownership on a save: a superseded write never commits, and the design paints on `visible`, not on `pending` |
| React + Vite | `useTaskGroup` from `@wavelo/async/react` | `react-vite/src/SaveButton.tsx` | one weighted group folds a validate/write pair into the single `busy` the button needs |
| Nuxt | `useLoadingController` from `@wavelo/async/vue` | `nuxt/components/SaveButton.vue` | a composable whose snapshot is a shallow ref, so the page derives its own computeds from it |
| SvelteKit | `createLoadingStore` from `@wavelo/async/svelte` | `sveltekit/src/lib/SaveButton.svelte` | a readable store: `$saving` subscribes, `data-wavelo-state` stays an attribute, `$effect` disposes |
| Angular standalone | `createAngularLoadingController` from `@wavelo/async/angular` | `angular-standalone/src/save-button.component.ts` | an Observable-compatible controller subscribed once into a signal, torn down in `ngOnDestroy` |

## Worker-owned progress

The React + Vite example also demonstrates a worker-owned calculation through
`createWorkerProgressBridge` from `@wavelo/async/innovation-progress`. Its versioned
messages carry the controller's operation ID, coalesced progress updates, and an
acknowledged cancellation; the bridge does not start or dispose the application's
operation. The worker code is an illustrative calculation, not a service integration or
performance benchmark. `npm run verify:examples:build` compiles the dedicated worker and
builds the consumer project.

The DOM and Web Component helpers in the same package — `createLoaderHandle`,
`bindBusyRegion` and `mountStatusRegion` from `@wavelo/async/dom`, and
`bindControllerToElement` from `@wavelo/async/web-components` — are recipes rather than
projects here: see [../docs/RECIPES.md](../docs/RECIPES.md).
