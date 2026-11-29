# Nuxt 4

```sh
npm install
npm run dev
```

| File | The thing worth copying |
| --- | --- |
| `nuxt.config.ts` | `css: ['@wavelo/core/styles.css']` — the sheet is global CSS, so a server-rendered page arrives styled |
| `plugins/route-bar.client.ts` | `createRouteProgress()` started and finished by Nuxt's `page:start` and `page:finish` hooks |
| `pages/index.vue` | `provideWaveloDefaults()` for the subtree's house style, `skeleton-feed` while `useAsyncData` is pending |
| `components/SaveButton.vue` | `useLoadingController()` from `@wavelo/async/vue` owning the save: its snapshot is a shallow ref, so the component derives the design state and the anti-flicker window from it |

The loader in `app.vue` is the same component the browser would render; `ensureStyles` does
not run during SSR, which is why the sheet comes from the config and not from the component.
The controller is DOM-free and schedules nothing until an operation starts, so calling the
composable during a server render costs a snapshot object and no timer.

Wiring for Nuxt itself — the plugin hooks and the `css` entry — is executed by
`npm run verify:examples:build`, which installs packed local tarballs and runs the
production build. The library calls in these files are also checked by
`npm run verify:examples` against the built packages.
