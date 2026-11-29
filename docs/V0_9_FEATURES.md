# v0.9.0 feature expansion list

**Status:** Proposed backlog, not shipped functionality or a release commitment.  
**Baseline reviewed:** Repository v0.8.0, 29 November 2026.  
**Release theme:** Make loading behavior as reusable as loading visuals.

This is the canonical v0.9.0 candidate list referenced by the [PRD](../PRD.md).
All feature names and API names below are proposals. Implementation should begin
with the recommended scope, not all 32 candidates at once. Checkboxes remain open
until implementation, documentation and the relevant release gates are complete.

## What the shipped code already provides

| Reviewed area | Existing capability | Opportunity beyond v0.8.0 |
| --- | --- | --- |
| [Catalog](../packages/core/src/catalog.ts), [configuration](../packages/core/src/types.ts) | 188 designs, 308 named presets, 120 pattern presets; typed rendering with 28 configuration keys | Solve application loading workflows rather than inflate the catalog with cosmetic duplicates. |
| [React hooks](../packages/react/src/hooks.ts), [Vue composables](../packages/vue/src/composables.ts), [Svelte stores](../packages/svelte/src/stores.ts) | Four-state lifecycle, promise wrapping, reset timers, simulated/manual progress | Shared operation identity, concurrency, cancellation, visibility timing and aggregation. These are extensions, not a proposal to add hooks for the first time. |
| [DOM mounting](../packages/core/src/dom.ts), [route progress](../packages/core/src/route-progress.ts) | Mount/detach; route-specific in-place progress patching and completion hold | General update handles and overlapping-operation ownership. The route controller's existing transition fix should be reused. |
| [Styles](../packages/core/src/styles.ts), [recipes](RECIPES.md) | Nonces, deduplicated document styles, request-scoped SSR collector, cascade-layer stylesheet, overlay/router/data-fetching recipes | Target-aware style insertion and reusable behavior above those recipes. Do not count SSR collection or Tailwind support as new work. |
| [Brand configuration](BRAND_LOADER.md), [studio](../apps/docs/src/index.ts) | Brand variants, live editing, framework snippets and partial URL-state persistence | Complete configuration round-tripping, validation feedback and reusable local collections. |
| [Release process](RELEASE.md), [compatibility](COMPATIBILITY.md) | Packed-consumer checks, tested framework floors, immutable publishing, visual/runtime/adversarial gates | Apply those gates to the new modules; no replacement release pipeline is needed. |

The PRD is broader than the current exports: several composition and component
ideas are already aspirations. They appear below as implementation candidates,
not as newly discovered requirements or claims that the shipped API is defective.

## Compatibility and scope rules

1. Preserve the v0.8 alias/preset freeze, import paths and existing behavior. Do
   not repurpose a preset, rename a loader, or add orchestration fields to the
   existing `LoaderConfig` merely to support the new controllers.
2. The PRD's pre-0.8 public-surface freeze remains the default for the existing
   seven packages. New controllers and component families should use separately
   versioned, optional family packages. An additive subpath in an existing package
   requires an explicit architecture amendment before implementation. This
   planning document does not silently relax that freeze.
3. Keep the controller implementation independent of UI frameworks, DOM globals
   and the visual catalog. Bindings subscribe to it. New package names are
   provisional until naming, availability and release-manifest work is complete.
4. Existing hooks, composables and stores keep their contracts. Reusing the new
   implementation internally is allowed only when compatibility tests prove the
   same observable behavior; richer semantics belong to the new opt-in API.
5. No automatic `fetch` interception, backend job engine, analytics upload,
   accounts or remote configuration. Applications own their work and their data.
6. Measured progress and estimated activity stay distinct. Unknown work must not
   acquire a fabricated percentage, ETA or automatic success state.

## Priority and effort

**P0:** recommended v0.9.0 scope. **P1:** next candidates if capacity and validation
allow. **P2:** exploratory/stretch candidates; carry forward rather than delay a
coherent release. Effort is relative: **S** isolated work, **M** cross-module work,
**L** a new abstraction or component family. These are not calendar estimates.

### P0 — reliable loading behavior and immediate developer value

| ID / status | Feature and developer value | Proposed scope | Acceptance condition | Effort / dependencies |
| --- | --- | --- | --- | --- |
| F01 — [x] | **Headless async operation controller.** Stop stale requests from overwriting newer loading state. | Operation IDs, subscriptions, explicit latest-operation ownership, reset/dispose, optional caller-provided `AbortSignal`; cancellation distinct from failure. | A slow search resolving after a newer search cannot change its state; original results/errors remain intact; disposed controllers emit nothing. No server-side timer at import or construction. | L; architectural foundation |
| F02 — [x] | **Anti-flicker visibility policy.** Avoid flashes for fast work and abrupt disappearance for slower work. | Separate `pending` from `visible`; opt-in show delay, minimum visible duration and a slow-operation threshold. | Fast work never paints a spinner; slow work honors the minimum display window; pending state settles immediately even while presentation remains visible; all timers clean up. | M; F01 |
| F03 — [x] | **Scoped task groups and weighted progress.** Represent a page waiting on several independent operations. | Explicit task registration, reference-counted busy state, weights, scoped groups and known/unknown progress. No scheduling of the underlying work. | One completed task cannot hide another; duplicate settlement is harmless; unknown totals remain indeterminate; membership changes and failed/cancelled tasks follow a documented aggregation policy. | L; F01 |
| F04 — [x] | **Updatable DOM loader handle.** Let vanilla apps and integrations update progress without remounting. | New opt-in handle with update/destroy; patch compatible visual values and accessible attributes, replace only for structural changes. Keep `mountLoader`'s detach return unchanged. | Value updates preserve node identity and CSS interpolation; structural updates are safe; destruction is idempotent and stylesheet deduplication remains intact. | M; independent, reuse route update approach |
| F05 — [x] | **Accessible busy-region binding.** Associate a loader with the content it describes. | Explicit region target, `aria-busy` ownership and descriptive association; configurable retain-content policy. No modal behavior by default. | Restore pre-existing attributes on final release/disposal; nested owners cannot clear each other's state; focus remains in the region unless the app deliberately moves it. | M; F01, F03, F04 |
| F06 — [x] | **Announcement policy and localized messages.** Communicate useful milestones without speaking every animation or percentage update. | One scoped status announcer, configurable milestone/throttle rules, completion/error/cancellation messages and a formatting callback. | Determinate semantics remain synchronized; repeated updates are coalesced; terminal messages occur once; reduced motion does not suppress status; manual screen-reader checks supplement axe. | M; F01, F05 |
| F07 — [x] | **Native bindings for the new controller family.** Offer the same behavior across supported stacks. | React hooks, Vue composables, Svelte stores, Angular service/Observable binding, vanilla subscriptions and documented Web Component binding. | Same lifecycle/concurrency fixtures pass in each binding; SSR and teardown are verified; Angular does not require Signals and existing tested framework floors remain intact. | L; F01–F06 |
| F08 — [x] | **Complete studio configuration round-trip.** Share a brand treatment without losing fonts, timing or nested options. | Versioned URL/JSON serialization for every supported option, import/export and precise validation messages; preserve current links. | Export → reload/import → identical supported configuration and snippet, including nested `brand`; invalid/oversized payloads fail safely; config URLs warn that embedded text is public. | M; independent |

### P1 — reusable components, real progress and integration depth

| ID / status | Feature and developer value | Proposed scope | Acceptance condition | Effort / dependencies |
| --- | --- | --- | --- | --- |
| F09 — [x] | **Loading boundary.** Stop rebuilding pending, refresh, empty and error layouts. | Optional component family with explicit content/fallback/error/empty slots and retain-content mode. Application supplies state; not a replacement for framework Suspense. | First load and background refresh behave differently; content state and focus survive refresh; retry is application-owned; no hydration mismatch. | L; F01, F02, F05, F07 |
| F10 — [x] | **Loading action/button family.** Prevent duplicate submits without layout jumps. | Native button semantics, reserved label space, spinner placement, optional success/error feedback and explicit disabled policy. | Keyboard/form behavior remains native; rapid activation starts one owned action; focus is retained; no implicit form submission or retry behavior. | L; F01, F02, F06, F07 |
| F11 — [x] | **Serializable skeleton composition.** Build placeholders that match a product's actual layout. | Constrained block/text/avatar/row/stack/grid primitives with reusable layouts; validated data only, no HTML or executable callbacks in serialized definitions. | Same definition renders consistently in all integrations; bounded nesting/node counts; stable SSR IDs and dimensions; custom layouts need no new catalog entry. | L; separate family, F07 for bindings |
| F12 — [x] | **Content geometry reservation.** Reduce jumps when placeholders resolve. | Explicit aspect ratios, minimum block sizes and text-line metrics; optional client measurement only after a safe initial layout. | Representative image/card/table fixtures remain stable through loading; no claim of zero CLS without measurement; no hidden DOM cloning or blocking font downloads. | M; F09, F11 |
| F13 — [x] | **Deterministic responsive skeletons.** Keep server and client placeholders consistent. | Seeded line-length variation and CSS-driven responsive arrangements using F11, with a documented non-container-query fallback. | Server and client use the same seed; viewport changes do not require random regeneration or hydration-time markup replacement. | M; F11 |
| F14 — [x] | **Stage-aware progress model.** Show upload → processing → indexing honestly. | Named stages, weights, indeterminate stages, skipped/failed states and app-supplied stage updates. | Completed stages stay completed; unknown stages stay unknown; denominator and retry/reset rules are explicit; stage text is available to assistive technology. | M; F03, F06 |
| F15 — [x] | **Explicit transfer-progress helpers.** Remove repeated byte-counting glue. | Wrappers for caller-owned response streams and XHR progress events, cancellation and optional rate/ETA formatting. No global network patching. | Unknown/unreliable totals stay indeterminate; declared totals are validated; stream locking, cancellation, errors and backpressure are preserved; no unbounded response buffering. | L; F01, F03, F06 |
| F16 — [x] | **AI/streaming phase presentation.** Distinguish waiting, tool work, receiving content and completion. | A provider-neutral event adapter and phase-to-existing-design mapping; optional elapsed time and explicit stop action. | No guessed token percentage or fabricated server phase; reconnect/stop/error are represented accurately; tokens and prompts are never logged or announced by default. | M; F01, F06, F14 |
| F17 — [x] | **Tested router and data-library bindings.** Promote useful recipes into maintained, opt-in integrations. | Prioritize integrations demonstrated by the existing five examples; navigation ownership, cancellation, redirects and background fetch mapping. Version ranges declared per binding. | Overlapping or cancelled navigation cannot prematurely finish another; completion comes from supported framework signals; listeners dispose; peers remain optional. | L; F01–F03, F07 |
| F18 — [x] | **Background refresh indicator pattern.** Preserve usable content while showing revalidation or saving. | Recipe/preset collection above F09 with inline updating/saved/stale/error states, using existing stateful designs before adding new visuals. | Failed refresh retains previous content and identifies staleness; refresh is non-blocking by default; no false “saved” state before app confirmation. | S; F09, F06 |
| F19 — [x] | **Visibility-aware animation coordinator.** Reduce work from large collections of offscreen loaders. | Opt-in shared observers for viewport/document visibility; explicit pause/resume ownership. Does not pause the application's async work. | Offscreen visual motion stops; explicit `paused` and reduced-motion settings win; no observer leaks; measured runtime benefit on a many-loader fixture. | M; independent |
| F20 — [x] | **Versioned design-system theme packs.** Share brand conventions across applications. | Validated, serializable bundles of existing tokens/defaults and per-design overrides; local registration and CSS export. | Clear precedence over presets and under instance overrides; scoped themes do not leak; packs cannot silently rewrite frozen built-in presets. | M; F08, reuse existing defaults |
| F21 — [x] | **Document/ShadowRoot-aware stylesheet targets.** Embed loaders in widgets and other documents. | New target-aware style adapter accepting an explicit owner document or shadow root; nonce support and target-local deduplication. | Two roots each receive their needed styles once; iframe owner document is respected; SSR import is safe; shared styles are not removed while another consumer uses them. | M; F04, reuse style collector |
| F22 — [x] | **Typed custom-design registration.** Support internal company loaders without a fork. | Separate registry extension with namespaced IDs and trusted developer-authored render/style definitions; freeze built-in registrations. | Collision detection, validation and capability metadata work; importing one custom design does not import the full catalog; arbitrary remote HTML/CSS is not accepted. | L; architecture review, F24 |
| F23 — [x] | **Generated configuration schema and capability manifest.** Power editor completion and integrations. | Machine-readable versioned schema for serializable configuration and measured design capabilities, generated from the same source as runtime validation. | Schema and validator agree on shared fixtures; unsupported JSON constructs are explicit; manifest marks supported options per design rather than implying universal support. | M; independent, supports F08/F20/F22 |
| F24 — [x] | **Local loading diagnostics.** Explain why a loader appears stuck or ignores an option. | Opt-in development inspector for active operations, timers, chosen design, effective defaults, measured capabilities and mounted style targets. | Production entry is unaffected; sensitive labels/payloads are omitted by default; no telemetry; unsupported options are explained without changing strict validation. | M; F01, F03, F23 |

### P2 — distinctive extensions after the foundation is proven

| ID / status | Feature and developer value | Proposed scope | Acceptance condition | Effort / dependencies |
| --- | --- | --- | --- | --- |
| F25 — [x] | **Parallel workflow progress view.** Explain several simultaneous processing branches. | Bounded, accessible dependency graph or list derived from caller-supplied tasks; presentation only, not a job scheduler. | Cycles and oversized graphs rejected; keyboard/read-order alternative works; aggregate progress follows F03; failed branches remain identifiable. | L; F03, F14 |
| F26 — [x] | **Batch transfer UI family.** Present file-by-file progress with a useful overall summary. | Per-item pending/active/paused/error/completed rows and caller-owned retry/cancel actions; virtualized-list recipe for large batches. | Removing or retrying an item follows defined total rules; actions never pretend to cancel a transport they do not own; no uploaded content retention. | L; F03, F10, F15 |
| F27 — [x] | **Media readiness placeholder.** Keep a placeholder until media is actually ready. | Explicit image load/decode and video readiness adapters with aspect reservation, error fallback and source-generation identity. | Cached images, failed decode and rapid source changes are covered; obsolete events cannot reveal the wrong media; existing image components remain usable. | M; F01, F09, F12 |
| F28 — [x] | **Schema-to-skeleton recipes.** Generate useful placeholders from UI schemas. | Build-time mappings from explicit table-column, form-field or card-layout descriptors into F11. No scraping production DOM or inferring private data. | Deterministic output, editable generated definitions and unsupported-field diagnostics; no heavyweight schema framework in the runtime dependency graph. | M; F11, F23 |
| F29 — [x] | **Authored low-motion treatments.** Make complex designs legible when rotation is disabled. | Per-design static poses or restrained alternatives, optional intensity in the new theme layer; audit existing reduced-motion behavior first. | Existing `auto`/`always`/`never` contracts remain unchanged; no motion is added under `always`; every alternate preserves the visual identity and meaning. | M; F20, per-design visual review |
| F30 — [x] | **Build-time loader export tool.** Produce only the styles and examples a team uses. | Explicit design allowlist, CSS/layered-CSS output, framework snippets and a bundle report; validate selected IDs and configuration. | Deterministic offline generation, no arbitrary config execution, correct shared-keyframe deduplication and published-consumer imports; report actual savings against current modular imports. | L; F23, existing modular exports |
| F31 — [x] | **Deterministic consumer testing helpers.** Make loading states easy to test in consuming apps. | Optional fake-clock driver and scenarios for fast, slow, overlapping, cancelled, failed and streaming work; animation phase capture helper. | Tests require no real sleeps or network, existing fake timers integrate, cleanup assertions are available; no test utilities enter production bundles. | M; F01–F03; reusable internally first |
| F32 — [x] | **Local preset collections and comparison mode.** Help teams evaluate and reuse approved loaders. | Studio favorites, side-by-side phase/motion/theme comparison and versioned file export/import; builds on existing previews and F08. | Works without an account; stale IDs/migrations are reported; exact configurations round-trip; local storage failure falls back gracefully. | M; F08, F20, F23 |

## Contracts to settle before implementation

### Operation ownership and presentation timing

F01 owns task identity; F02 owns only the visibility of its presentation. A task
may be pending while the spinner is not yet visible, or settled while a minimum
display period ends. Busy-region attributes follow actual work, not that visual
hold. A new operation invalidates old completion/reset timers. Disposing detaches
listeners and timers; aborting the underlying operation requires an explicitly
owned controller or a caller callback. Retry is always an application decision.

Do not expand the existing four-value `WaveloState` union in place. The new
controller can distinguish cancellation, slow work and disposal in its own
snapshot, then map presentation onto the existing loader states deliberately.

### Aggregation without misleading progress

For a fixed group whose task totals are known, calculate
`sum(weight * completed / total) / sum(weight)` using validated positive weights
and bounded per-task fractions. Keep completed tasks in the denominator until the
group resets. Expose pending count separately. If a contributing task has unknown
progress, the default overall presentation is indeterminate; a known-subset
percentage must be explicitly labelled as partial. Do not hide backward movement
caused by a changed task set with a fake monotonic number. Define empty-group,
zero-total, retry, exclusion and cancellation behavior before freezing the API.

### Accessibility is shared behavior, not new decoration

F05/F06 must coordinate busy-region ownership and messages rather than multiply
live regions. An unknown progress value should not set `aria-valuenow`; region
busy state and progress relationships should follow the
[WAI-ARIA 1.2 progressbar guidance](https://www.w3.org/TR/wai-aria-1.2/#progressbar).
Progress attribute updates alone are not a live announcement, which is why a
separate, restrained status-message policy is useful; see
[W3C technique ARIA25](https://www.w3.org/WAI/WCAG22/Techniques/aria/ARIA25).
Custom messages and localization remain application-owned. A busy region is not
automatically a modal: no implicit focus trap, scroll lock or interaction blocking.

### Real integration boundaries

F15 observes an explicitly supplied transfer. Do not promise portable fetch upload
progress or treat a response byte count as total server-processing progress.
F16 receives explicit phase events; it does not infer what an AI provider is doing.
F17 must verify actual router/library contracts before supporting a version, and
must not advertise a universal navigation-complete event. Prototype each against
packed packages and the relevant maintained example.

## Suggested delivery sequence

| Milestone | Candidate IDs | Exit condition |
| --- | --- | --- |
| 1. Architecture and fixtures | F01, F23 spike; F31 scenarios used internally | Agree optional package boundary and compatibility policy; specify ownership, cancellation, timer and schema contracts. No publication implied. |
| 2. Behavior foundation | F01–F04 | Concurrency, unknown progress, timing, disposal and stable-node tests pass without any framework dependency. |
| 3. Accessible integration | F05–F07 | Shared conformance cases pass across bindings and maintained SSR/framework floors; keyboard and screen-reader review complete. |
| 4. Practical adoption | F08, updated examples and guides | Config round-trip works; each maintained example demonstrates a fast request, overlapping requests and one real-progress scenario. |
| 5. Optional expansion | Prefer F11 and F14, then F09/F10 | Add only if the foundation is ready and new family packaging is validated. Other P1/P2 candidates remain backlog. |

Recommended release scope is **F01–F08**, with skeleton composition (F11) and
stage-aware progress (F14) the strongest stretch additions. The full list is an
expansion inventory, not a recommendation to ship 32 features in one minor release.

## Release acceptance and success measures

- Existing imports, frozen preset snapshots, config validation, renderer semantics
  and all supported framework floors remain compatible. No version bump or new
  published package is part of this documentation change.
- New controllers have zero runtime dependencies and import no DOM globals,
  framework code or catalog CSS. Verify this from packed consumer bundles.
- Compare the seven existing package bundles against the v0.8 baseline. The
  target for opt-in behavior is no added cost for existing consumers; any measured
  increase needs an explanation and an explicitly reviewed budget, not a blind
  budget increase. Establish separate budgets for new entries after prototypes.
- Run the repository's existing checks, packed-package and production-example
  builds, adversarial validation, browser suites, visual checks, layout and runtime
  profiling for the changed surfaces. Test slow completion, racing completion,
  double settlement, cancellation, nested regions, hydration and teardown.
- Maintain a behavior matrix showing which bindings ship and which remain proposed.
  Every claimed binding uses the same conformance fixtures. Do not call a recipe a
  native integration or claim unavailable framework parity.
- Measure developer value with executable before/after recipes: application code
  removed for a search box, multi-request dashboard, save action and staged upload.
  Measure spinner flash frequency, retained DOM identity, teardown leaks and
  layout shifts in fixtures; report observations, not unmeasured improvement claims.
- Keep new catalog designs tied to a concrete use case and distinct behavior.
  Prefer composing existing designs for the workflow candidates above.

## Explicitly deferred

General-purpose charts, modal/dialog engines, full animation timelines, automatic
network interception, backend queues, a hosted preset marketplace and AI-generated
runtime markup are outside this release recommendation. Charts/modals remain
possible later component families under the existing PRD, but loading behavior
offers a more focused next step for this package.
