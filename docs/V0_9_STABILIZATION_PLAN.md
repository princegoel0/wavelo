# v0.9.0 Stabilization Plan

## Goal

Close verified release-operational and validation gaps without expanding the loader
catalog or changing the frozen visual API. Work on `dev`, run the required checks,
then propose the finished changes to `main` through a pull request. Do not publish
to npm without explicit approval.

## Baseline

- All eight published packages report version `0.9.0`.
- The catalog has 188 active designs, 308 named presets and 120 pattern presets.
- `main` and `dev` contain the same source tree.
- Catalog, documentation and customization checks pass.
- The latest `Gallery` workflow failed when a successful release-validation run
  skipped both publishing and Registry postflight. Gallery treated the absence of
  postflight as an error instead of a normal non-deployment case.

## Work plan

### Phase 1 — Correct release-gated Gallery behavior (complete)

- Implemented in PR #67 and merged into `dev` after all required CI checks passed,
  including the browser workflow.
- Treat a successful release workflow without a successful `Registry postflight`
  as ineligible for Gallery deployment, not as a failed Gallery build.
- Continue to require a full commit SHA and successful Registry postflight before
  a release-triggered deployment.
- Preserve manual deployment through `workflow_dispatch` with an explicit full SHA.
- Add regression tests for validation-only runs, published runs, manual dispatch,
  and malformed input.

**Exit condition:** A validation-only release is a successful skip; a published
release and an explicitly selected manual SHA still build and deploy; malformed
inputs fail clearly.

### Phase 2 — Close evidence gaps (pending external verification)

- Perform and record keyboard and screen-reader checks for loading announcements,
  progress semantics, busy regions, errors and cancellation. Automated axe checks
  are not a substitute for this review.
- Run the documented compatibility smoke suite on Apple Safari, including the
  oldest supported Safari version available. Playwright WebKit is useful evidence
  but is not Apple Safari.

**Exit condition:** Record tested assistive technology, browser/OS versions,
scenarios, results and any follow-up issues. Do not claim these checks are complete
until run on the relevant environments.

### Phase 3 — Reconcile performance goals (complete)

- Adopt the user-approved, measured, entry-point-specific v0.9.0 release budgets; the
  original 5 KB
  per-loader and 10 KB core goals remain explicitly unmet aspirations, not release gates.
- Current gates: 12,800 B for one build-time-selected design, 17,920 B for the busiest
  render kind, 67,584 B for runtime-selected core, and 68,096 B for Angular.
- Keep runtime-selected and build-time-selected imports measured separately; a
  runtime-selected renderer includes the full catalog, while a design entry
  includes its shared renderer and stylesheet slice.
- Preserve the enforced CI budgets and document the decision in the PRD and bundle-size
  reference.

**Exit condition:** Every published performance claim maps to a measured entry point
and an approved budget; no measured miss is presented as meeting the original goal.

### Phase 4 — Prioritize incomplete and under-demonstrated features (complete)

- Keep F32's side-by-side phase/motion/theme comparison deferred; reopen it when there
  is explicit user demand rather than expanding the 0.9.0 Studio surface speculatively.
- Add a maintained React + Vite consumer example for F36 worker progress, including
  versioned operation messages, progress coalescing and cancellation acknowledgement.
- Reuse the existing worker-bridge regression tests and type-check/build the example's
  dedicated Web Worker separately from its DOM TypeScript project.
- Reassess unconsumed APIs before adding more async surface or catalog designs.

**Exit condition:** Each selected feature has a concrete use case, maintained
example, regression coverage and documented limitations. Deferred features remain
clearly marked rather than implied to be complete.

## Validation and release discipline

For code changes, run the focused regression test first, then the repository's
documented validation commands and CI on `dev`. Review the generated diff and
workflow results before opening a PR from `dev` to `main`. Preserve the release
gate state and do not publish packages as part of stabilization.
