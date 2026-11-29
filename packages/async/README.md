# `@wavelo/async`

Headless async loading controllers, anti-flicker timing, weighted task groups, and accessible DOM/framework bindings for Wavelo.

- **Dependencies:** The package declares `@wavelo/core` as an exact runtime dependency (it is not optional, and npm resolves it to the matching release). It is only loaded by the visual entries that render or style loaders — `@wavelo/async/dom`, `/boundary`, `/action-button`, `/runtime`, `/schema`, `/custom-registry`, and `/export`. The headless root entry (`@wavelo/async`) and the headless helpers (`/stages`, `/transfer`, `/ai`, `/skeleton`, `/testing`, `/innovation-*`) import no runtime dependencies.
- **Framework peers are optional:** react >=16.8.0 <20.0.0, vue >=3.0.0 <4.0.0, svelte >=5.0.0 <6.0.0 and @angular/core >=14.0.0 <23.0.0 are declared as optional peer dependencies; install only the framework whose entry you use (`@wavelo/async/react`, `/vue`, `/svelte`, `/angular`). `@wavelo/async/web-components` needs no framework.
- **No DOM globals or framework imports** in the headless controller (`createLoadingController`, `createTaskGroup`, `createAnnouncementPolicy`).
- **Anti-flicker timing (`showDelay`, `minVisible`, `slowThreshold`):** Separates `pending` from `visible` so fast work never flashes a spinner and slower work stays visible for a smooth minimum window. Visual timing is per-operation: a superseded or settling operation cannot shorten the next operation's `minVisible` window.
- **Latest-operation ownership:** Starting a new operation supersedes stale requests and distinguishes `cancelled` from `error`. `getCurrentOperation()` exposes the in-flight context without superseding it.
- **Updatable DOM handle (`@wavelo/async/dom`):** `createLoaderHandle` patches compatible visual/ARIA attributes in place, `bindBusyRegion` reference-counts `aria-busy`, and `mountStatusRegion` manages a single polite `role="status"` announcer.
- **Framework bindings:** `@wavelo/async/react`, `@wavelo/async/vue`, `@wavelo/async/svelte`, `@wavelo/async/angular`, `@wavelo/async/web-components`. The React hooks (`useLoadingController`, `useTaskGroup`) survive React 18/19 StrictMode remounts (verified in Chromium): the exposed controller/group proxy stays stable and rebinds a live controller after a simulated unmount/remount, while final unmount disposes the live instance and stops updates.
- **React Server Components:** `@wavelo/async/react` declares `'use client'` in the built artifact, so a hook-using component imports the entry directly with no wrapper of its own. The headless entries (`@wavelo/async`, `/stages`, `/transfer`, `/ai`, `/skeleton`, `/testing`, `/innovation-*`) declare no boundary and stay constructible in a Server Component; `scripts/verify-react-entries.mjs` fails the build if either half drifts.
- **Task group failures:** `fail(id, error)` keeps only a sanitized summary (`name`/`message` clipped to bounded lengths, never the original error object) and exposes it as `TaskGroupSnapshot.errors`. Retention is bounded twice over: `createTaskGroup({ maxRetainedFailures })` (default 20) keeps the most recently failed summaries and drops the least recently failed ones (reported in registration order), and `remove`, `reset`, restarting the task, or `dispose` drop a summary. Past the cap a task stays failed and still counts in `failedCount` — the cap limits what the snapshot carries, not what happened.
- **Disposal is terminal, per binding:** `dispose()` on a controller or group releases its timers, listeners and abortable operation, and the same instance never becomes live again. Each binding decides what happens afterwards. The React hooks hand out one stable proxy that builds a fresh instance when the hook's effect remounts (the StrictMode cycle) and stays inert after the final unmount; `useLoadingController` also returns `dispose` for an early release. The Vue composables bind disposal to the effect scope or component instance, so an explicit `dispose()` ends the object they returned — call the composable again for a new one. The Svelte stores and Angular wrappers are the controller itself, so the application constructs a new one.

## Entry points

The subpaths are separate import specifiers on purpose: nothing outside the entry you name
is pulled into the bundle, and only the visual entries reach `@wavelo/core`.

| Entry | What it holds |
| --- | --- |
| `@wavelo/async` | `createLoadingController`, `createTaskGroup`, `createAnnouncementPolicy` and their types |
| `@wavelo/async/dom` | `createLoaderHandle`, `bindBusyRegion`, `mountStatusRegion` |
| `@wavelo/async/react` | `useLoadingController`, `useTaskGroup` (declares `'use client'`) |
| `@wavelo/async/vue` | `useLoadingController`, `useTaskGroup` composables over shallow refs |
| `@wavelo/async/svelte` | `createLoadingStore`, `createTaskGroupStore` readable stores |
| `@wavelo/async/angular` | `createAngularLoadingController`, `createAngularTaskGroup` (Observable-compatible) |
| `@wavelo/async/web-components` | `bindControllerToElement` |
| `@wavelo/async/stages` | `createStageProgress`, `createWorkflowGraph` (F14, F25) |
| `@wavelo/async/transfer` | `observeResponseStream`, `observeXhrProgress`, `formatTransferRate`, `createBatchTransfer` (F15, F26) |
| `@wavelo/async/ai` | `createAiStreamPresenter` (F16) |
| `@wavelo/async/skeleton` | `renderSkeletonTree`, `reserveGeometry`, `skeletonFromSchema` (F11–F13, F28) |
| `@wavelo/async/boundary` | `createLoadingBoundary`, `createMediaReadiness` (F09, F18, F27) |
| `@wavelo/async/action-button` | `bindLoadingButton` (F10) |
| `@wavelo/async/runtime` | `createVisibilityCoordinator`, `createTargetStyleManager`, `createLoadingDiagnostics` (F19, F21, F24) |
| `@wavelo/async/themes` | `createThemePack`, `getLowMotionPose` (F20, F29) |
| `@wavelo/async/custom-registry` | `createCustomDesignRegistry` (F22) |
| `@wavelo/async/schema` | `generateConfigSchema`, `generateCapabilityManifest` (F23) |
| `@wavelo/async/export` | `exportLoaderBundle`, `exportStaticStrictCsp` (F30, F41) |
| `@wavelo/async/router` | `bindRouterNavigation`, `mapQueryState` (F17) |
| `@wavelo/async/testing` | `createFakeClock` (F31) |
| `@wavelo/async/innovation-ui` | `createPartialReveal`, `createAttentionCoordinator`, `applyRtlLayout` (F33, F34, F40) |
| `@wavelo/async/innovation-progress` | `createStallMonitor`, `createWorkerProgressBridge`, `createTruthfulSmoother` (F35, F36, F42) |
| `@wavelo/async/innovation-session` | `createHandoffSnapshot`, `restoreHandoffSnapshot`, `createSessionRecorder`, `replaySession`, `createTimingCalibrator` (F37–F39) |

Integration recipes, including the worker-bridge envelope and the strict-CSP export, are in
[../../docs/RECIPES.md](../../docs/RECIPES.md); the feature record is in
[../../docs/V0_9_FEATURES.md](../../docs/V0_9_FEATURES.md).
