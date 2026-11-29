# `@wavelo/async`

Headless async loading controllers, anti-flicker timing, weighted task groups, and accessible DOM/framework bindings for Wavelo.

- **Zero runtime dependencies** on the root entry (`@wavelo/async`).
- **No DOM globals or framework imports** in the headless controller (`createLoadingController`, `createTaskGroup`, `createAnnouncementPolicy`).
- **Anti-flicker timing (`showDelay`, `minVisible`, `slowThreshold`):** Separates `pending` from `visible` so fast work never flashes a spinner and slower work stays visible for a smooth minimum window.
- **Latest-operation ownership:** Starting a new operation supersedes stale requests and distinguishes `cancelled` from `error`.
- **Updatable DOM handle (`@wavelo/async/dom`):** `createLoaderHandle` patches compatible visual/ARIA attributes in place, `bindBusyRegion` reference-counts `aria-busy`, and `mountStatusRegion` manages a single polite `role="status"` announcer.
- **Framework bindings:** `@wavelo/async/react`, `@wavelo/async/vue`, `@wavelo/async/svelte`, `@wavelo/async/angular`, `@wavelo/async/web-components`.
