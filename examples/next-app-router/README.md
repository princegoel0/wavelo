# Next.js App Router

Requires `@wavelo/react@0.9.0`, `@wavelo/async@0.9.0` and `@wavelo/core@0.9.0`, the release line
carrying the Server Component boundary.
Earlier 0.x releases did not all declare that boundary, so each file rendering `Loader` needed
its own `'use client'` line.

```sh
npm install
npm run dev
```

| File | The thing worth copying |
| --- | --- |
| `app/layout.tsx` | the sheet imported once in the root layout — a server-rendered page has no effect that could inject it |
| `app/page.tsx` | `renderReactLoader` from `@wavelo/react/server` for the first-paint placeholder: markup in the HTML, no JavaScript for the loader |
| `app/loading.tsx` | `<Loader>` in a route-level `loading.tsx`, which is a Server Component — no directive needed here |
| `components/save-button.tsx` | `useLoadingController()` from `@wavelo/async/react` owning the save: the newest `start()` supersedes the one in flight, and the design paints on `visible` rather than on `pending` |

The rule the whole example follows: a loader whose state is known while the page renders is
server markup; a loader that changes after hydration is a client component. Wavelo has an
entry for each, and the package declares the boundary so your files do not have to.

The save button is the async half of that rule: the request lives in the headless controller
from `@wavelo/async` — no DOM globals and no framework import in it — and only its
presentation, `data-wavelo-state` and whether the design is on screen, is read back through
the React binding.
