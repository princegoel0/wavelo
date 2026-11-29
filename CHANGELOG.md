# Changelog

## [Unreleased]

- Additive catalog expansion and the component-family roadmap continue after v0.9.0.

## [0.9.0]

- Add `@wavelo/async`, a headless controller family for operation ownership,
  anti-flicker visibility timing, weighted task groups, cancellation, disposal and
  progress snapshots.
- Bind the same controller semantics through React hooks, Vue composables, Svelte
  stores, an Angular-compatible Observable wrapper, Web Component attributes and
  updatable DOM loader/busy-region/status handles.
- Add loading boundaries, action buttons, media readiness adapters, serializable
  skeleton trees, geometry reservation, deterministic responsive placeholders and
  schema-to-skeleton mappings.
- Add stage-aware progress, dependency-graph presentation, transfer/XHR helpers, batch
  transfer views, AI/stream phase presentation and router/data-fetching bindings.
- Add visibility coordination, target-aware style adapters, custom design registration,
  theme packs, configuration/capability schemas and local diagnostics.
- Add partial-data reveal, attention coordination, stall explanations, worker progress
  bridges, presentation handoff, session recording/replay, timing calibration, RTL
  handling, strict-CSP export and authoritative progress smoothing.
- Complete Studio configuration round-tripping and local favorites for every supported
  visual option, including nested brand settings.
- Register `@wavelo/async` in the canonical eight-package pack, publish, recovery and
  registry-postflight chain.
- Bump all eight public packages and every internal pin to 0.9.0, regenerate the
  workspace lockfile, and extend package/export verification to the new package.
- Add async unit, browser, production-example and packed-consumer verification for the
  new controller, DOM and framework entry points.
- Declare `'use client'` inside `@wavelo/async/react`, so a Next.js App Router component
  imports the hooks with no wrapper file of its own, and extend `npm run verify:react` to
  fail if the boundary moves into a server-reachable entry.
- Make disposal a terminal event a subscriber can see: `dispose()` on a controller or task
  group now emits one final snapshot with `visible: false` before detaching listeners, so
  an application that disposes while still mounted releases its spinner instead of holding
  a pending state and the DOM behind it.
- Let a listener that calls `start`, `reset` or `dispose` during a notification win: the
  multi-step transition stops arming timers for an operation the listener already took
  over, and `getSnapshot()` inside a listener returns the snapshot being delivered.
- Rebind a disposed controller or group inside the React hooks, including subscriptions the
  application attached outside the hook, so an early `dispose()` no longer bricks the
  instance for the rest of the component's life; `useLoadingController` now also returns
  `dispose`.
- Expose `getCurrentOperation()` through every binding (root, React, Vue, Svelte, Angular)
  so an integration that did not call `start` itself — the worker bridge, a DOM handle —
  can reach the in-flight operation without superseding it.
- Bound task-group failure retention with `createTaskGroup({ maxRetainedFailures })`
  (default 20): past the cap the oldest summary is dropped while the task stays failed, so
  `errors` cannot grow with the number of failures.
- Accept a group's options in `useTaskGroup`, `createTaskGroupStore` and
  `createAngularTaskGroup`, and pass through `createMediaReadiness` listener bookkeeping so
  a superseded source's unfired listeners detach immediately.
- Validate partial-reveal region keys uniquely and match them by attribute equality rather
  than an interpolated selector; validate strict-CSP class names, sizes and colors and
  report `classCount` as the rules actually emitted.
- Arm the stall monitor for an operation already pending at construction, and stop the
  worker bridge from consuming a sequence number for an unrecognised envelope type.
- Add the async entry-point map, the honest-presentation, session and export recipes to
  `docs/RECIPES.md`, the per-framework async section to `docs/FRAMEWORKS.md`, the async
  peer and floor bullet to `docs/COMPATIBILITY.md`, and the package README table; document
  `@wavelo/async` in `PRD.md` and `docs/V0_9_FEATURES.md`.
- Gate the new contracts: `npm run docs:check` now compares every `@wavelo/async` peer
  range with its manifest, requires each exported subpath to appear in the recipes, and
  checks any published-package count against `release/packages.mjs`; `npm run pack:verify`
  asserts the optional-peer markers, the exact `@wavelo/core` pin and the root
  `getCurrentOperation` declaration in the installed package.

## [0.8.0]

- Observe dynamic Web Components state, constellation, and arbitrary `data-*`
  changes without observer loops or stale inner markup.
- Measure honored color and theme options from deterministic painted output rather
  than inherited computed styles, and regenerate the public option tables.
- Complete React progress exactly once under StrictMode, and make `skeleton-feed`
  count complete five-region posts with matching examples.
- Preserve Angular's documented string forms for `paused`, snapshot the immutable
  0.8 preset mapping, and runtime-render packed Vue, Svelte, and Angular floors,
  including Vue 3.0 through its setup-context attributes.
- Harden releases with npm trusted publishing, immutable checksum manifests, exact
  registry postflight verification, checksum-aware recovery, and stable/prerelease
  dist-tag enforcement.
- Deploy the gallery only from a verified release commit or an explicit manual
  dispatch, and add CodeQL, documentation, visual, adversarial, lint, dependency,
  runtime-profile, packed-package and example gates to CI.
- Upgrade the Nuxt and SvelteKit examples to patched major versions, migrate the
  SvelteKit 3 Vite configuration, and keep fail-closed visual baselines per platform.
- Patch `createRouteProgress` CSS progress tokens and `aria-valuenow` in place on
  updates so transitions interpolate smoothly instead of replacing DOM nodes.
- Keep the `brand-orbit` bead on its stationary pill track, default
  `progress-label-inline` to percentage text, and preserve `valueText: ''` as an
  explicit request to suppress that generated label.
- Resolve every PRD visual "must fix": radar gains phosphor persistence and multiple
  pings, dot-matrix ripples from its centre, alternating dots travel horizontally,
  the solar system tilts in 3D, flames use a deep-orange-to-white gradient, sand has a
  scaleY particle stream, AI shimmer uses three sequential lines, and neural-grid adds
  twelve animated synapses.
- Production-build all five maintained examples from packed local tarballs in CI and
  release validation.
- Add `@wavelo/core/styles.layer.css` (`@layer wavelo`) for Tailwind v4 / Cascade
  Layers consumers, `createStyleCollector` for request-scoped SSR slice collection,
  `@wavelo/web-components/register` auto-registration, `HTMLElementTagNameMap`
  augmentation, `./package.json` export parity across all seven packages, Angular
  `data-*` attribute observation, and router/data-fetching recipes.
- Reject unknown root configuration keys instead of silently ignoring them, and
  reserve internal `data-wavelo-*` attributes while keeping `data-wavelo-state`
  and `data-wavelo-constellation` as the documented built-in controls.
- Prevent route-progress config from overriding controller-owned `type`, `value`,
  `max`, or `loading`.
- Publish strict cross-version Vue component types and defer Vue progress
  autostart to mount/browser execution so SSR creates no timer.
- Add generated `PresetId`/`presetIds` exports and a 0.8 alias/preset freeze policy.
- Prove React 16.8, Vue 3.0, Svelte 5.0, and Angular 14 floors; cap React at `<20`
  and Angular at `<23` until newer majors are tested.
- Resolve every packed core subpath and all 188 loader modules in consumer tests.

## 0.7.0

- Added five one-click StackBlitz playgrounds seeded from the maintained Next.js,
  React + Vite, Nuxt, SvelteKit, and Angular examples. The gallery exposes them
  directly and verifies every link.

- Added seven catalog designs: `brand-orbit`, `brand-scan`, `brand-aurora`,
  `progress-signal`, `progress-path`, `scroll-horizontal`, and `scroll-chapters`.
  The catalog now has **188 public IDs**, 308 named presets, and 120 pattern presets.

- Added a canonical brand-loader variant family with shared nested configuration,
  family-wide accessible naming, determinate support, forced-colors handling, and
  live gallery editing.

- Added signal-bar and SVG-route determinate progress, horizontal document-scroll
  progress, and three-stage chapter progress. The chapter fill uses an opacity
  reveal so it stays compositor-friendly rather than dirtying layout.

- Regenerated honored-option metadata and all 188 visual baselines; added core,
  Chromium, Firefox, WebKit, gallery, and style-fidelity coverage for the new IDs.

## 0.6.0

- Added Svelte 5 `waveloState` and `waveloProgress` stores, completing the
  lifecycle and progress-control parity offered by the React hooks and Vue
  composables. Both include explicit cleanup for component teardown.

- Added six one-word `brand-loader` presets: `brand-minimal`, `brand-wave`,
  `brand-pulse`, `brand-shimmer`, `brand-typewriter`, and `brand-progress`.
  Preset values act as defaults, so explicit `brand` options still win.

- Added the README hero rendered from the shipped stylesheet, giving the front
  page a real preview of the brand loader and twelve catalog designs.

- Updated the measured toolchain to Angular 22.3.0, Vue 3.5.46, Svelte 5.59.2,
  and axe-core 4.14.1. TypeScript stays exactly on 6.0.3 because Angular 22.3
  compiler-cli still calls an API removed in TypeScript 7; Dependabot ignores
  only TypeScript 7+ until that pair is re-measured.

- Catalog totals are now 181 designs, 301 named presets, and 120 pattern presets.
  Added core, framework, and Chromium regressions for the new public APIs.

## 0.5.0

- Corrected Tesseract, Mobius Band, Torus Ring and Magnetic Field after review of
  their full animation cycles. Kept projected geometry away from edge-on collapse,
  strengthened small wireframe strokes, closed the torus surface, and rebuilt the
  magnetic field with six coordinated loops and two anchored poles.

- Added `brand-loader` with custom text, captions, seven text animations, optional
  ring/bar/dot indicators, typography and timing controls, and determinate progress.
  The typed `brand` configuration works across every adapter and merges with app
  defaults. The gallery includes a live brand editor and framework examples.
  The catalog now has 181 public IDs, no deprecated aliases, and 28 configuration keys.

- Added Lotus Bloom, Signal Beacon, Conveyor Belt, Zipper Flow, Book Pages and
  Pixel Weave, bringing the catalog to 180 public IDs with no deprecated aliases.
  Each ships as a modular import and works through all seven framework packages.

- Fixed all 18 findings from the design audit: default loading animations, pause and
  reduced-motion handling (including pseudo-elements and delays), 3D flattening,
  inherited ring/orbit decoration, dark-theme ring contrast, aurora and metaball motion.
- Rebuilt tesseract, voxel and Möbius geometry; restored the monochrome half disc,
  code line numbers and map route; removed chat overlap. Corrected the AI shimmer
  and glyph matrix descriptions to match their rendered designs.
- Added catalog-wide animation-control regressions and targeted geometry checks.
- Moved the restored Media Transcode scan to transform animation to avoid layout
  on every frame; expanded customization measurement to include SVG strokes.

- **Fix — `className` now accepts the way consumers actually style things.** The validator
  allowed letters, digits, space, dash and underscore, so every Tailwind variant
  (`dark:text-indigo-400`, `md:size-6`, `group-hover:opacity-50`) and every arbitrary value
  (`[--wavelo-size:24px]`, `bg-red-500/50`, `data-[state=open]:opacity-50`) threw
  `LoaderConfigurationError: className contains unsupported characters.` The accepted set now
  covers the characters class attributes contain, to 256 of them, and the error names the value
  it rejected. Arbitrary *selector* variants (`[&>*]:mt-2`) stay refused: `&` and `>` have no
  business in an attribute value, and a wrapper element carries those rules. Strictly more
  permissive than 0.4.0, so nothing that used to work stops working.
- **Documented, and measured:** `docs/RECIPES.md` now states the precedence a Tailwind user
  needs — a consumer class on the loader wins over the sheet's own size rule, while a parent's
  `text-*` does not reach the colour because the sheet declares an explicit default, so
  `color="currentColor"` or `[--wavelo-color:var(--color-…)]` is the way to ask for it.
- **`@wavelo/react` now ships its own Server Component boundary.** The package was one module
  with no directive: `<Loader>` uses an effect, so a Next.js App Router page had to declare a
  client boundary itself, which is what `docs/RECIPES.md` told every React user to write. The
  surface is split three ways — `dist/client.js` declares `'use client'` and holds the provider,
  the components and the hooks, `dist/server.js` declares none and holds `renderReactLoader`, and
  the package entry re-exports both, so `<Loader>` works from a Server Component and
  `@wavelo/react/server` stays on the server. New `./client` and `./server` export conditions;
  `@wavelo/react` keeps every name it exported before. `npm run verify:react` reads the built
  files and fails if a boundary moves, if the server entry reaches a module that declares one, or
  if the entry loses an export; `npm run pack:verify` resolves the three specifiers out of the
  installed tarball and renders through the server entry with no DOM.
- **npm metadata:** all seven packages were listed on the registry with a one-line
  internal description (`React component integration for Wavelo`) and about nine keywords,
  which is invisible in a search for `loading spinner react` or `skeleton loader`. Each now
  carries a description that says what the package renders and how, and fourteen or fifteen
  keywords including the terms a searcher actually types (`loading-indicator`, `preloader`,
  `skeleton-loader`, `react-spinner`, `nextjs`, `aot`). Metadata only — no code changed, and
  `npm run packages:check` still validates every description against the pattern the search
  page accepts.
- **Repository hygiene:** `.github/` gained a security policy that names the real surface
  (a configuration value reaching markup or a stylesheet) and the guard for it, a
  contributing guide that maps the repository and says which gate applies to which change,
  issue forms and a pull-request checklist built from the actual commands, and a dependabot
  configuration that watches npm and Actions weekly without grouping framework majors —
  those are pinned because the compatibility claims are measured against them. Claiming no
  install-time scripts is now enforced: `packages:check` refuses a manifest that declares one.

- **README:** version, downloads, licence, size and typed badges, a one-line index of the
  nine documents the repository keeps, and the install line for all seven packages — the
  first twenty seconds a stranger spends on a project are spent here, and it had no image,
  no badge and no map. `npm run docs:check` now resolves every relative link in the
  maintained documents, which is how the PRD's link to
  `COMPREHENSIVE_DESIGN_AUDIT_REPORT.md` was found: the file has always lived in `docs/`,
  and the link has never pointed there.
- **Angular floor, stated exactly:** three documents said the built package's "declarations
  carry `minVersion: "14.0.0"`". Only the component declaration does — the metadata and
  factory declarations around it say 12.0.0, and the floor is the newest of the three because
  a linking application must satisfy every one of them. `PRD.md`,
  [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md) and
  [docs/FRAMEWORKS.md](docs/FRAMEWORKS.md) now say that, and `npm run docs:check` compares
  every `minVersion` a maintained document quotes against the built artifact, so the sentence
  cannot fall behind the emit again.

- **Repository tidy:** the tracked tree carried 35 markdown files, ten of them at the root —
  `WAVELO_COMPONENT_INVENTORY.md`, `WAVELO_FINDINGS_REGISTER.md`, `RELEASE_CHECKLIST.md`,
  `RELEASE_READINESS_AUDIT.md` and six more — alongside seven audit reports in `docs/` and a
  folder of review screenshots. None of it is documentation a consumer needs, and all of it
  stood in front of the eight documents in `docs/` that are. Those fourteen files and the
  evidence directory now live in the ignored `release-audit/`, and the scripts that
  regenerate them write there too, so the tidy holds. `PRD.md` pointed at two of them; those
  sentences now say what the repository actually enforces instead.

- **`examples/`:** five runnable projects — Vite + React, Next.js App Router, Nuxt,
  SvelteKit and a standalone Angular app — each showing the same four patterns a loader is
  actually bought for: a spinner inside a button that does not resize it, one route progress
  bar for the app, a skeleton that holds the shape of the content, and a loader sitting on
  the text line. They are ordinary npm projects, not workspace members, so `npm install &&
  npm run dev` in any of them is what a consumer would type. `npm run verify:examples`
  compiles every source against the built packages: the Svelte components for both the client
  and the server build, the Vue single-file components with `@vue/compiler-sfc`, the Angular
  application with the Angular compiler and `strictTemplates`, the React application with
  `tsc`, and every `@wavelo/*` import against the shipped declarations and the project's own
  dependencies — which is what checks the Next.js and Nuxt sources, whose frameworks are not
  installed here. Verified by breaking it: an invented binding, an undeclared subpath, an
  unclosed tag and a missing dependency each fail the check. The Next.js project pins
  `@wavelo/react@0.5.0`, the release that carries the Server Component boundary.

## 0.4.0

- **12 New Modern Micro-Interaction Loaders:** Expanded the catalog to 165 public IDs across 4 new modern interaction categories:
  - *Category A (AI & Agent Reasoning):* `agent-tree` (bioluminescent multi-step reasoning DAG), `aurora-ribbon` (rotating ambient gradient container border), `glyph-matrix` (monospace character decryption matrix).
  - *Category B (Fintech & Auth):* `coin-flip` (3D isometric coin flip with specular reflection), `biometric-reticle` (conic laser radar & concentric fingerprint ridges), `vault-tumbler` (dual counter-rotating notched tumbler gears).
  - *Category C (Dev Tools & Terminal):* `git-rebase` (branch commits splitting and merging into trunk with elastic snap), `packet-pipeline` (modular circuit bus with high-speed neon data packet pulses), `crt-scanline` (retro terminal bracketed progress bar with horizontal phosphor scanline).
  - *Category D (Organic Physics & Liquid Dynamics):* `gooey-metaballs` (fluid droplets stretching and coalescing with visceral surface tension), `camera-iris` (6 polygonal aperture blades constricting and opening), `newton-cradle` (3-ball kinetic pendulum with elastic momentum transfer).
- **CommonJS & Dual Module Packaging (WAV-PKG-01):** Dual CJS/ESM distribution bundling via `esbuild` emitting `dist/index.cjs` with conditional exports map, allowing legacy Node.js environments to synchronously `require('@wavelo/core')` without `ERR_REQUIRE_ESM`.
- **Perceptual Physics & Keyframe Compositing:** All keyframes refactored to GPU-composited `transform` and `opacity` properties with zero layout recalculation.
- **3D Suite Elevation:** `atom-orbital` re-cut as volumetric spheres with specular pinpricks and orbital occlusion rather than flat discs; `coin-flip` given an alternating toss with a specular reflection so the two faces read as one object; `newton-cradle`, `sphere-lattice`, `crystal-cluster`, `camera-iris`, `crt-scanline` and the spatial ring and dot kinds refined to match.
- **One layout cost removed on measurement, not on assertion:** `biometric-reticle` swept its laser with `top`, which costs the browser a layout on every frame — the same travel is now a `translateY` scaled by the loader's own height, and `multi-wave`, whose frames became transforms, no longer needs an exception recorded for it. `npm run audit:layout` re-measures all 165 and refuses a design that dirties layout without a stated reason.
- **`atom-orbital` orbits are now static:** the `orbit` kind animates every part's transform, and this design draws its three elliptical paths on those parts, so the paths revolved along with the electrons. Each part now holds a fixed tilt (0°, 60°, 120°) sized to its own ellipse, and only the electron travels. Verified frame by frame: the ring orientations are identical at every phase of the cycle.
- **`cube` is a closed cube:** it shipped three quads, so for half its turn every face was turned away and the loader read as an open shell — measured at 12 of 24 sampled phases with no face toward the camera. Each face now carries its opposite, turned outward, and exactly three faces face the camera at every phase.
- The Chromium suite's part-stacking check compares transforms as well as bounding boxes. Two ellipses authored at 60° and 120° fill the same axis-aligned box while being plainly different drawings; the check still fires when two parts collapse onto the same transform, which is the bug it exists for.
- **Studio & DX Upgrades:** Added high-contrast canvas background modes (Pure Black `#000` and Brand gradient) and standalone accessible HTML & CSS exporter tab with `currentColor` inheritance and `@media (prefers-reduced-motion: reduce)`.
- **Catalog Totals:** 174 public IDs, 174 active designs, no deprecated aliases, 288 named presets, 114 pattern presets, 12 stylesheet slices, 26 verified 3D spatial designs.

## 0.3.0

Published 2026-11-02. It carries the widened adapter peer ranges and the fix that makes
`@wavelo/angular` compilable by an Angular application, which `0.1.0` and `0.2.0` do not.

- **Framework Ecosystem Compatibility:** Broadened `peerDependencies` across the framework
  adapters to remove npm `ERESOLVE` friction for downstream consumers:
  - `@wavelo/react`: from `>=19.3.1 <20` to `react: ">=16.8.0"`, `react-dom: ">=16.8.0"` declared
    optional — the adapter imports only 16.8 API and no module imports `react-dom`.
  - `@wavelo/vue`: from `>=3.5.44 <4` to `>=3.0.0 <4.0.0` — Composition API only.
  - `@wavelo/svelte`: from `>=5.57.3 <6` to `>=5.0.0 <6.0.0` — the floor is where runes landed.
  - `@wavelo/angular`: from `>=22.2.3 <23` to `>=14.0.0`, which the built artifact now proves:
    its partial component declaration carries `minVersion: "14.0.0"` (the metadata and factory declarations say 12.0.0; the newest is the floor).
- **Fix — `@wavelo/angular` is now a library an application can use:** it was compiled by `tsc`
  alone, so its component carried no Ivy definition and an AOT `ng build` rejected it with
  `NG2012` while every JIT test passed. `packages/angular` builds with `ngc` in
  `compilationMode: "partial"`; a consumer component written the way `docs/FRAMEWORKS.md`
  describes compiles against it. Both `@wavelo/angular@0.1.0` and `@wavelo/angular@0.2.0` on the
  registry have the defect, and this is the first version an Angular application can build with.
- **Guards:** `npm run verify:angular` fails if the package stops being library-compiled, if the
  Angular peer floor drops below the artifact's `minVersion`, or if the consumer fixture stops
  compiling; `npm run docs:check` now compares every peer range this repository documents with
  the manifest that declares it; `tests/framework.test.mjs` server-renders the Svelte component
  through `svelte/server`, which is what the SSR claim had been assuming.
- **Build toolchain:** TypeScript `6.0.3` and Angular `22.2.4` (`@angular/compiler-cli` for that
  major requires `>=6.0 <6.1`), CI moved to Node 24, and `react`, `vue`, `svelte` and the
  `@angular/*` packages are now explicit root devDependencies — they had only been present
  because npm auto-installs workspace peers, so a widened range could have lifted the tested
  version above the pinned `@angular/compiler` and `react-dom` without anyone changing a line.

## 0.2.0

### Highlights & Major Enhancements
- **Flagship 3D Suite (20 New 3D Loaders):** Introduced 20 innovative, pure-CSS 3D loaders categorized into three distinct tiers:
  - *Tier 1 Viral Flagships:* `gyroscope` (triple gimbal rings), `tesseract` (4D hypercube inversion), `sphere-lattice` (geodesic wireframe globe), `prism-refraction` (spectral dispersion fan beam), `atom-orbital` (planetary electron orbital planes).
  - *Tier 2 Showcase Spatial Structures:* `dna-double-helix` (intertwining helical ladder with base-pair rungs), `hologram-pyramid` (inverted holographic pyramid over laser pedestal), `black-hole-accretion` (relativistic accretion disk with Doppler beaming), `crystal-cluster` (faceted quartz crystals with specular highlights), `mobius-band` (single-sided Mobius topological band), `vortex-tunnel` (hyperspace warp gates), `isometric-deck` (floating card restacking), `voxel-cluster` (elastic exploding voxel cubes), `torus-ring` (geometric torus flow), `cylindrical-wave` (pin-matrix terrain wave).
  - *Tier 3 Unprecedented Simulations:* `liquid-mercury` (microgravity fluid surface tension droplet), `dna-decode` (genome sequencing scanner beam), `quantum-superposition` (wavefunction probability cloud collapsing into singularity), `magnetic-field` (dipole poles and toroidal flux loops), `aurora-borealis` (undulating atmospheric plasma curtains).
- **Catalog Modernization (11 Upgraded Loaders):** Comprehensively re-engineered `cube` (3-face isometric cube), `folding-squares` (origami 3D fold), `radar` (CRT sonar HUD with ping sweep), `sand-timer` (hourglass chambers with trickling sand), `solar-system` (Keplerian orbits with glowing Sun and Saturn rings), `triangles` (triforce sacred geometry counter-spin), `neural-grid` (bioluminescent action potential wave), `ai-shimmer` (iridescent LLM completion text beam), `dot-matrix` (concentric ripple radiation), `alternating-dots` (orbital weave), `fire-rise` (thermal flame gradient).
- **Catalog Totals (v0.2.0):** 153 public IDs, 153 active designs, 231 preset configurations, 78 pattern configurations, 12 stylesheet slices, 25 verified 3D spatial designs.
- **Zero WebGL & Zero Layout Shifts:** 100% hardware-accelerated CSS3 3D transforms (`transform-style: preserve-3d`, `perspective`, `rotateX/Y`, `translateZ`) executing on the compositor thread with 0 layout recalculations.

## 0.1.0

Published 2026-11-01.

### Breaking (relative to nothing — this is the first release)

Nothing has shipped, so none of this breaks a consumer. It is recorded because it is the
list of things that were decided, and after 0.1.0 the same changes need a major.

- The public ID set is 153 public IDs and 231 preset configurations. Twenty-two visually duplicate
  designs were consolidated out of the earlier 155 (`arc`, `half-circle`, `rotating-diamond`,
  `orbiting-circles`, `conic-ring`, `thin-line`, `thick-stroke`, `four-dots`, `five-dots`,
  `bouncing-dots`, `scaling-dots`, `vertical-dots`, `bouncing-bars`, `vertical-pulse-bars`,
  `waveform`, `audio-waveform`, `gradient-bars`, `signal-bars`, `spectrum`,
  `expanding-circles`, `progress-gradient-ring`, `progress-timer`), and seven keyframe
  modules with them. Five of the twenty-two are reachable by configuration; the rest are
  recorded as capability decisions in the deduplication audit, an internal review artifact
  that is not shipped with the package.
- No `variant` configuration key. It was removed before release: it duplicated `type` and
  the theme, and a key that no design honours is worse than no key.
- `LoaderDefinition` carries `dimension: '2d' | '3d'`, and five designs are `3d` because
  their keyframes run `rotateX`/`rotateY`/`rotate3d` under a perspective. The label is
  derived-checked by a test against the built sheet, not asserted by hand.
- `count` is honoured by the designs built from repeated tracks, and only by those.

- Dependency-free core that renders markup and styles separately: `renderLoader`
  returns escaped markup plus the stylesheet slice the design needs.
- Generated modular catalog: `packages/core/src/catalog.ts` is the single authored
  source; loader entry points, the loaders barrel and the typed `LoaderId` union
  are generated from it, and `npm run catalog` fails when they drift.
- 153 public IDs, each with its own implementation and no deprecated aliases. A
  browser test asserts that no two designs render identically, and that designs
  whose names promise a count (a 3x3 matrix, a ring of eight dots, six orbiting units)
  render it.
- The streaming lane: `typing-dots`, `thinking-glow`, `stream-cursor`, `token-stream`,
  `ai-shimmer` and `neural-grid` under a new `ai` category, for the state between
  sending a prompt and receiving an answer. Four composite skeletons join them —
  `skeleton-inbox`, `skeleton-chat`, `skeleton-code` and `skeleton-metric` — plus five
  single-box designs: `comet-orbit`, carved out of a conic gradient by a radial mask,
  `neon-ring`, which turns while its glow swells,
  `liquid-blob`, whose corner radii keep changing while it stays in place, and
  `trip-orbit`, three arcs a third of a turn apart.
- Eighteen designs that move like something rather than spinning: `rubber-band`,
  `snake`, `clock-spinner` (two hands a factor of twelve apart), `sand-timer`,
  `eye-blink` and `metronome` for the spinner lane; `magnetic-dots`, `pendulum`,
  `constellation`, `bubble-rise`, `fireflies` and `solar-system` for the dots lane;
  `piano-keys`, `fire-rise` and `breathing` for bars, plus `heartbeat`, an ECG trace
  that scrolls by half its own width. Two presets join them, `survey-progress` and
  `vitals`.
- Five designs redone because they did not render what their names say. `dotted-circle`
  showed a drifting cluster rather than a ring: its dots were never centred, and the
  shared `wavelo-dot-orbit` keyframe animated `transform`, which replaced the per-dot
  placement as soon as it started. `rotating-dots` had five dots at one point of one
  circle because nothing staggered them; `helix` placed its dots with pixel offsets that
  ignored `size` and were overwritten anyway; `triangles` showed one triangle because the
  root's own `clip-path` clips its subtree, so the three orbiting parts were cut away;
  `ellipse` inherited the ring's open side, so it was a squashed arc rather than an
  ellipse and its in-plane turn was imperceptible. The rule they now share: place parts
  with `top`, `left` and `margin`, and let a keyframe own only the motion, with any
  radius written against the loader's size rather than the part's own box. A browser test
  now freezes every design across its cycle and fails if two parts share a position and a
  size, which is what found four of the five.
- A second fidelity pass on two designs that had been redrawn once and still did not
  read as their names. `infinity` printed the `∞` character as text and slid two
  ellipses past each other, so at a glance it was a cluster of circles with a glyph in
  it; the track is now two circle outlines that touch at the centre of the box, and
  three nodes run that path on a sixteen-stop lemniscate — eight stops per lobe, 45
  degrees apart, which is the coarsest sampling whose chord error is invisible and keeps
  the speed constant because equal angles on equal radii are equal arcs. `helix` was six
  dots in one column swinging left and right: one strand swinging is a sine wave, not a
  double helix. It is now eighteen parts in six rows of base pair, far node and near
  node, each row a fifth of a turn behind the one above so the twist travels downward;
  the far strand runs half a turn behind its own pair, smaller and dimmer, and each base
  pair is widest when its two nodes are at opposite edges and closes to nothing as they
  cross. The box is two sizes tall, as the fallback of `--wavelo-height` rather than as
  an override, so setting a height still works.
- Twenty-two designs consolidated away after every one of them was rendered and compared
  with its neighbours: the ring variants `thin-line`, `thick-stroke`, `arc` and
  `half-circle` are `ring` with `strokeWidth`; `conic-ring` and `rotating-diamond` were
  mask and rotation variants of designs that remain; `expanding-circles` is
  `ripple-circles`; `orbiting-circles` is `orbiting-dots`; `waveform`, `bouncing-bars`,
  `vertical-pulse-bars`, `audio-waveform`, `gradient-bars`, `spectrum` and `signal-bars`
  are bar-row variants of `equalizer` and `growing-bars`; `four-dots`, `five-dots`,
  `bouncing-dots`, `scaling-dots` and `vertical-dots` are dot-row variants of
  `three-dots` and `pulsing-dots`; `progress-gradient-ring` and `progress-timer` are
  `progress-ring` and `progress-bar` at a value. Seven keyframe modules went with them.
  Nothing is published yet, so this is a catalog shape decision rather than a breaking
  change, and `docs/MIGRATION.md` points at surviving designs only.
- `count` reaches the two families whose whole design is a repeated track: `three-dots`
  and `equalizer` now divide both the track width and the animation phase by the number
  the page asked for, through a twenty-third custom property, `--wavelo-parts`, that the
  renderer writes only when a count is set. It is opt-in per design rather than universal,
  because a `snake` has five segments and a `count` that cannot change the render is a
  lie in the option list — which is exactly what `npm run audit:customization` exists to
  catch, and both designs now appear in that measured table with `count` honoured.

- 12 render kinds and 12 stylesheet slices, so importing one design ships its own
  rules instead of the whole catalog's. `@wavelo/core/styles.css` carries the
  complete sheet for server rendering.
- Thirteen determinate progress designs, because a level is not a spinner: `battery`,
  `half-ring`, `wave-fill`, `count`, `dots-fill`, `label-inline`, `gradient-ring`,
  `multi-step`, `upload-multi`, `ai-generate`, `skill`, `timer` and `orbit-fill`. Two of
  them are the interesting ones. `count` prints its own percentage with a CSS counter
  over a registered `<integer>` property, so the number animates to its new value with no
  timer, no JavaScript and no re-render; `label-inline` prints the caller's `valueText`
  through `attr()`, which is the same string `aria-valuetext` carries, so the label and the
  announcement cannot drift apart. A queue of files divides one value across its tracks,
  and the renderer decides which units are filled because CSS cannot compare a value
  against an index.
- `--wavelo-count`, the twentieth custom property: the same determinate value as a whole
  percentage, written only for the designs that can draw a value.
- `progress-scroll`: a reading-progress bar driven by a CSS scroll timeline
  (`animation-timeline: scroll(root block)`), so the document's scroll position
  fills the bar with no JavaScript, no scroll listener and no re-render. It takes
  no `value` and therefore never fabricates an `aria-valuenow`; where scroll
  timelines are unsupported the same keyframes sweep on the document clock. Both
  paths are asserted in Chromium, including the fill width at 0%, 50% and 100% of
  the scroll range.
- Stylesheets are injected into the document head once per distinct slice rather
  than inlined into every component instance.
- Every slice carries the shared base, so a page with two render kinds injects it
  twice and the second copy lands after the first kind's rules. The base also sets
  `background`, `display` and `animation-duration`, so at equal specificity a design
  lost all three to a later sibling: a shape loader on a page that also drew a ring
  rendered hollow and on the wrong clock. The base's defaults now sit at zero
  specificity, which leaves a single-slice page exactly as it was and makes the
  injection order unable to matter.
- 27 configuration keys: `type`, `size`, `width`, `height`, `color`,
  `secondaryColor`, `backgroundColor`, `speed`, `duration`, `strokeWidth`, `theme`,
  `direction`, `paused`, `label`, `className`, `style`, `reducedMotion`,
  `data-testid`, `value`, `max`, `labelledBy`, `describedBy`, `valueText`,
  `decorative`, `loading`, `count`, `inline`, plus arbitrary `data-*` attributes.
- Each design advertises only the keys it actually honours.
  `scripts/honoured-options.mjs` renders every design in Chromium with each key set
  and unset, and the measurement becomes `LoaderDefinition.options`, the gallery's
  option list and the documentation: `skeleton-card` no longer advertises a
  `strokeWidth` it never reads, `ring` no longer advertises `secondaryColor`, and a
  static track no longer advertises `duration`. `npm run audit:customization`
  re-measures the table and fails CI when it drifts. The probe now settles two frames
  before it reads, because a scroll- or view-driven animation is sampled while frames
  render and the frozen transform differed between two identical pages; the mask is one
  of the properties it compares, so a stroke that carves a ring rather than drawing a
  border is measured as honoured. `npm run audit:layout` keeps every copy it measures
  inside the viewport for the same reason: Chromium does not animate boxes it cannot
  see, so 150 copies stacked in normal flow let one design report 120 layouts on a run
  and 0 on the next, and the 0 looked like a design that had stopped costing layout.
- Pattern presets resolve: `renderLoader({ type: 'download-progress' })` renders
  `progress-upload`, reports `resolution: 'preset'`, and is not a fallback. An
  unknown ID reports `resolution: 'default'` with `fallback: true`, which is now the
  only case meaning "not understood".
- Validation is stricter where it matters and wider where it didn't: colours accept
  `oklch()`, `lab()`, `hwb()`, `color-mix()` and keywords while anything that could
  break out of a declaration is rejected; dimensions accept container and query
  units plus `calc()`, `min()`, `max()`, `clamp()`, `env()` and `var(--wavelo-*)`.
  `style` now throws on a key it cannot apply instead of dropping it silently.
- `<wavelo-loader>` reads `--wavelo-*` properties from its `style` attribute, and a
  bad attribute value no longer blanks the element: it keeps the last valid render,
  sets `data-wavelo-error`, and logs one console error rather than throwing out of a
  lifecycle callback. `paused` means the same thing in a config object and in an
  attribute.
- `theme` selects the skeleton palette (`light` by default, `dark`, or `system`).
- `reducedMotion: 'always'` reduces motion without an operating-system
  preference; `'never'` opts out when one exists.
- `paused` and `direction` drive `animation-play-state` and
  `animation-direction` on the element that actually animates, verified against
  computed styles and `document.getAnimations()` in Chromium.
- Accessibility is configurable rather than fixed: `labelledBy` and `describedBy`
  reference visible text, `valueText` gives assistive technology a reading of a
  determinate value instead of a bare number, and `decorative` hides a labelled
  loader when a caption already announces it. Passing `aria-*` or `role` directly is
  rejected with a message naming the option that does the job, instead of being
  dropped on the floor.
- Framework bridges for React, Angular, Vue, Svelte, vanilla DOM and Web
  Components, each accepting the full configuration surface.
- All seven determinate progress designs render their documented contract,
  verified by measurement in Chromium: the ring is square so its conic fill reads
  as a circle, `progress-steps` fills whole steps in proportion to the value,
  `segmented-bar` fills to the value instead of saturating at 20%,
  `progress-upload` and `page-transition` have their own motion and no longer
  render pixel-identical to `progress-bar`, and `page-transition` exposes
  `progressbar` semantics because determinate behaviour now follows the render
  kind rather than the catalog category.
- Colours that are not set are no longer emitted as self-referencing custom
  properties, which CSS resolves to nothing: the default palette, the gradient
  designs and the overlay scrim now paint, and a page-level `--wavelo-color`
  override reaches the designs that inherit it.
- Skeleton `card`, `table` and `dashboard` presets paint their parts: percentage
  widths inside an auto-sized grid track resolved to zero, so the shimmer had
  nothing to show. The tracks are now sized with `minmax(0, 1fr)` and the presets
  carry a usable minimum box.
- Global defaults now work. A value the caller did not choose is no longer written
  into every element's `style` attribute; each token's default lives in the rule that
  reads it, so `--wavelo-size`, `--wavelo-duration`, `--wavelo-stroke`,
  `--wavelo-direction`, `--wavelo-play-state` and the colours can be set once on
  `:root` or a class and reach every loader inside, with a loader's own options
  winning. An unconfigured loader renders with no `style` attribute at all.
- `style` carries any CSS declaration — `position`, `marginTop`, camelCase or
  kebab-case — not just `--wavelo-*`, and the token names are a typed `WaveloTokens`
  interface, so they autocomplete instead of being guessed.
- `--wavelo-progress` is registered with `@property`, so a determinate value
  animates between readings instead of jumping, including the conic ring where a
  width transition cannot help.
- Defaults can be registered for a subtree without a global: `WaveloProvider` and
  `useWaveloDefaults` in React, `provideWaveloDefaults` in Vue and Svelte, the
  `WAVELO_DEFAULTS` injection token in Angular, and `createWavelo()` in the core and
  vanilla packages. Nothing lives in a module singleton, because a shared default
  would leak one request's theme into the next under server rendering. Registered
  defaults may also name a design, so an app chooses its loader once.
- `loaderFor(type, defaults)` in React and Vue returns a component bound to one
  design and its house options, so a call site reads `<ButtonSpinner loading={busy} />`
  instead of repeating a configuration. Precedence runs outward to inward: registered
  defaults, the bound component's own options, then the call site.
- `loading` binds visibility to a value instead of mounting and unmounting a
  component: `false` returns empty `html` and empty `css`, `ensureStyles` ignores an
  empty slice, and the adapters emit no element, so a hidden loader costs nothing and
  leaves nothing behind.
- `count` repeats the tracks of the designs that are authored from them — a stack of
  skeleton lines (the last one short, as a paragraph ends), table rows, dashboard
  tiles, card text lines, progress steps — validated as a whole number of 1 to 12.
  A single counted line stacks inside an auto-sized grid track whose percentage
  children resolve to zero width, so the stack declares its own `minmax(0, 1fr)`.
- `inline` puts a loader on the text line: middle alignment for an inline-level box,
  and an inline twin (`inline-block`/`inline-grid`) for every design authored as a
  block or a grid, so a skeleton line can replace one word rather than a paragraph.
  A fixed overlay advertises neither, because there it changes nothing.
- Vue declared `paused`, `decorative`, `loading` and `inline` as `Boolean` props,
  which Vue resolves to `false` when the call site passes nothing: a registered
  default was erased, and a loader nobody asked to hide was hidden. They are now
  declared without a type, so an absent prop stays absent and the core's single
  boolean rule (`''` and `'true'` mean true; `false`, `'false'` and `'0'` mean
  false) applies on every path.
- The measured option table now ignores the element's own `class` when deciding
  whether a key did something, so a key is credited for the effect it has on screen
  rather than for switching a mechanism on. That is what makes `fullscreen` report no
  `inline` while `ring` reports it.
- The styling a config key does not cover is a token, and the tokens now reach the
  rules that draw: `--wavelo-radius` on bars, tracks, steps and placeholders (not on
  a design's own shape), `--wavelo-gap` on every composite that spaces its parts,
  `--wavelo-ease` as the timing function of every authored animation, keeping each
  design's own timing as the fallback, and `--wavelo-z-index` on the fixed top bars
  and the full-screen layer, which now default to `9999` because an overlay that a
  page can scroll under is not an overlay.
- No design caps a size it is given. `min-width`/`min-height` floors and
  `max-height` ceilings became the defaults of the rules that had them, so a 2 rem
  progress bar is 2 rem tall, a skeleton card takes the height asked for, and a
  skeleton line takes its width. `height` is now measured as honoured on 15 more
  designs, `width` on `dot-matrix` and `grid-pulse`; `progress-scroll` no longer
  reads `size` because it fills its container instead.
- `fullscreen` draws its scrim: it was declared with the same translucent layer as
  `overlay` in the prose but with no background in the sheet, so a full-screen
  loading layer showed the page behind it at full strength.
- `theme` is the page's palette rather than only the skeleton's. `dark` also sets the
  colour a design falls back to (`#a5b4fc`) and the overlay scrim (`#0f172a`),
  `system` follows `prefers-color-scheme`, and an explicit `color` or
  `backgroundColor` still wins — so `theme` moved from 6 designs to every design in the catalog.
- `npm run docs:check` now compares the custom properties three ways: what the sheet
  reads, what `WaveloTokens` declares and what the README table documents. A token in
  only one of those places fails the build.
- `progress-view`: a bar driven by a CSS **view** timeline, so it fills as the
  element it sits in travels through the viewport - the per-section and
  scroll-reveal case that `progress-scroll` (document scroll) cannot express. It
  tracks its own element by default; `--wavelo-timeline` names another subject
  declared with `view-timeline`, and where view timelines are missing the same
  keyframes sweep on the document clock. Its options are measured like everyone
  else's, so it advertises no `duration`, no `speed` and no `value`.
- `createRouteProgress()`: the top-of-page bar for route changes, which creeps
  toward a ceiling while a navigation is in flight, takes a real percentage from a
  router that has one, and removes itself after `done()` - with no label, because a
  page announces a route change through focus movement. It is inert during server
  rendering, and it mounts the `progress-top` design through the same renderer as
  everything else.
- Container-query sizing is documented and tested end to end: `size: '12cqi'` and an
  ancestor's `--wavelo-size: 25cqi` both resolve against the loader's query
  container, in a browser, not just in the type.
- A design missing from the measured option table now renders with no options and
  fails `npm run catalog` by name, instead of throwing when the registry is
  imported - which made it impossible to measure a catalog that had just grown.
- A page under a `style-src` content security policy works without `'unsafe-inline'`:
  every injected `<style>` carries the nonce declared by
  `<meta name="wavelo-csp-nonce">`, and `ensureStyles`, `mountLoader`,
  `createLoaderElement` and `renderStylesheets` take it explicitly for a caller who
  knows it. The nonce is read per injection rather than kept in a module, so two
  responses rendered in one process cannot share one. Verified against a real CSP
  header in Chromium, including the counterfactual that the same page without the
  meta element is unstyled.
- `npm run packages:check` asserts the manifest of every published package — name,
  description, licence, author, `engines.node`, repository directory, keywords,
  `sideEffects`, peers, and that every path in its `exports` map exists in the build
  output with a declaration beside it. All seven packages now carry `author`,
  `engines`, `repository.directory`, `publishConfig.access` and search keywords; the
  adapters declare `sideEffects: false` so a bundler may drop what is unused.
- The documentation gallery shows each design's **measured** option list as chips, so
  the table that used to live only in `loaderRegistry` is what a visitor reads.
- A configuration playground sits above the gallery: pick a design, move size,
  stroke, duration, value, colour, radius, paused, reverse and dark surface, and the
  stage writes `--wavelo-*` properties on the box around the loader — the same
  mechanism a page's own CSS uses — while the code block below writes the equivalent
  configuration object.
- New: [docs/RECIPES.md](docs/RECIPES.md) for server rendering per framework, content
  security policy, Tailwind v4 `@theme`, dark mode and container-query sizing, each
  line marked tested or documented; and
  [docs/MIGRATION.md](docs/MIGRATION.md) for moving off react-spinners, loaders.css,
  react-content-loader, MUI and Chakra skeletons and NProgress, including the
  differences that will bite — `speed` means the opposite of what it means there, and
  an unlabelled loader is `aria-hidden` rather than "Loading…".
- Four bar designs stopped costing the browser a layout on every frame. `equalizer`,
  `gradient-bars`, `growing-bars` and `alternating-bars` animated `height: 20% → 100%`;
  they now animate `transform: scaleY(.2 → 1)` on a full-height box anchored to the
  bottom, which measured 119–120 layouts per two seconds across 150 copies before and
  0 after. The change was kept on a measurement, not an argument: every bar's box was
  compared at three points of the animation cycle across all eight bar designs and
  matched within 0.6 px, and the residual difference is recorded — about 0.5% of
  pixels, all on the caps, because a vertical scale also compresses the 2 px corner
  radius while the bar is short. The same conversion was tried on `waveform`, failed
  that geometry check by 30 px, and was reverted: its slide is a percentage of a
  height that is itself animating.
- `progress-view`'s fill became a scale rather than a width, for the same reason — a
  reading indicator that re-lays-out the page while you scroll is the one thing it
  must not do.
- `npm run audit:layout` measures the layout and style-recalculation counters of every
  design in Chromium and fails when one costs a layout per frame with no recorded
  reason, and when a recorded reason stops being true. Three designs remain
  layout-driven and each says why in `docs/PERFORMANCE.md`.
- A dead keyframe went: `wavelo-bars` was imported by the bars slice and named by the
  kind's default rule, which every design in that family overrides, so nothing ever
  ran it. 126 bytes off the catalog sheet.
- New: [docs/PERFORMANCE.md](docs/PERFORMANCE.md) — per-frame cost, per-kind slice
  bytes, and which command measures each claim.
- `@wavelo/core/tokens.css` — the `--wavelo-*` defaults as a `:root` block, for a page
  that wants them declared and editable rather than inherited from the sheet. It is
  generated from the built stylesheet and lists a property only where every rule that
  reads it agrees on the same default, which is why radius, gap, easing and the
  `--wavelo-size` chain are absent: one global value would flatten designs that
  author their own. A Chromium test compares 13 designs with and without it and
  requires every computed value to match.
- An unknown `type` now leaves a trace where it is looked at: the element carries
  `data-wavelo-fallback="<what was asked for>"` beside the default design's own
  classes, alongside the `resolution` and `fallback` the result already reported. A
  preset that resolved and an absent `type` carry nothing, because neither is a
  mistake.
- Design resolution is a `Map` lookup rather than a scan of the catalog, which
  happens on every render.
- The PRD said pnpm, Vitest and `pnpm-workspace.yaml`; the repository is npm
  workspaces, `node --test` and one `tsconfig.json`. Corrected, and the versioning
  section now says what may change during `0.x` and what never does.
- A Gecko smoke suite (`npm run test:browser:firefox`, in CI next to the Chromium
  suite): the sheet applies in Firefox, geometry, stroke, the dark palette,
  `paused`, `direction`, `reducedMotion` and ancestor tokens all reach the loader,
  every design paints something, the custom element re-renders, and the two timeline
  designs run on the document clock. Measured on Firefox 157:
  `animation-timeline: scroll()` and `view()` are unsupported, so the fallback this
  library documents is what that engine actually gets — previously it was a claim
  with one engine behind it.
- A WebKit smoke suite (`npm run test:browser:webkit`, in CI beside the other two),
  standing in for Safari with Playwright's build of the same engine. It closes the other
  half of that claim: measured on WebKit 27.2, `scroll()` and `view()` are supported, so
  the two timeline designs run on a real `ScrollTimeline` and `ViewTimeline` there. Each
  path is now measured on a browser, one on each side of the support line. The suite also
  checks that a conic gradient is carved by a mask and that a registered `<integer>`
  reaches a CSS counter, both of which the progress tranche depends on.
- Registry-driven static documentation gallery, axe-checked in a real browser.
- Test suites: unit (markup, validation, catalog, entry points),
  adapter (SSR rendering, prop parity), and browser (computed styles, style
  injection, accessibility). Bundle budgets and catalog/doc drift are enforced
  in CI.
