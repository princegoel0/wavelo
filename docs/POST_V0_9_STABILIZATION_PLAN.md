# Post-v0.9 Stabilization Plan

Status snapshot: 2026-11-30  
Current released version: `0.9.0`  
Publication gate: `RELEASE_ENABLED=false`

## Goal

Stabilize the v0.9.0 eight-package release, keep the development branch aligned
with the released baseline, and use consumer evidence to choose the next scope.
Do not begin another catalog expansion or enable publication as part of this
plan.

## Work plan

### 1. Close maintenance and branch synchronization

- [x] Review the `@types/react` development dependency update in PR #64.
- [x] Merge PR #64 after its CI and CodeQL checks passed.
- [x] Correct the local `dev` branch upstream to `origin/dev`.
- [ ] Merge the released `main` baseline into protected `dev` through PR #65.
- [ ] Confirm the remote branch tips are aligned after PR #65 merges.

**Exit condition:** PR #65 has passing required CI/CodeQL checks, is reviewed,
and is merged without force-pushing or publishing packages.

### 2. Maintain the v0.9 release baseline

- [x] Confirm all eight public packages report `0.9.0` from the npm registry.
- [x] Confirm the v0.9 release workflow passed validation, publication, and
  registry postflight.
- [x] Confirm the release gate is disabled after publication.
- [ ] Keep the npm release gate disabled during ordinary development.
- [ ] For any reported package issue, reproduce it from the published tarball
  or a clean consumer install before deciding whether a patch release is needed.

**Exit condition:** No unresolved release-integrity or consumer-install defect
is known. Do not republish `0.9.0`; npm package versions are immutable.

### 3. Review catalog quality with evidence

- [x] Confirm automated catalog, browser, visual-regression, and
  visual-correctness gates were part of the v0.9 release validation.
- [ ] Review the 188-design gallery interactively, prioritizing designs added
  since the last detailed visual review and any user-reported mismatches.
- [ ] Record findings by public ID, expected behavior, observed behavior,
  reproduction, and proposed fix in the maintained visual audit.
- [ ] Fix only confirmed defects; preserve IDs and compatibility.

**Exit condition:** Every reported mismatch is either reproduced and fixed with
a regression test or explicitly marked as not reproduced with evidence. A
passing screenshot baseline alone is not treated as proof of design quality.

### 4. Decide whether to finish F32

F32 is partially complete. Studio favorites, configuration export/import, stale
design reporting, and storage fallback shipped in v0.9. The documented deferred
item is side-by-side phase/motion/theme comparison.

- [ ] Gather user/developer evidence that this comparison mode is needed.
- [ ] If justified, define a bounded UI and acceptance tests without changing
  existing preset, configuration, or storage contracts.
- [ ] Otherwise keep the item deferred and avoid expanding scope solely to turn
  its status marker into complete.

**Exit condition:** A recorded scope decision with a user value statement,
compatibility assessment, and testable acceptance criteria.

### 5. Select the next release scope only after stabilization

- [ ] Triage verified user feedback, support requests, and reproducible defects.
- [ ] Choose either a focused corrective release or a small feature milestone.
- [ ] Update `[Unreleased]`, compatibility statements, examples, and tests for
  the selected changes.
- [ ] Choose a version only after the scope and compatibility impact are known.
- [ ] Run the documented release gates from [RELEASE.md](./RELEASE.md).
- [ ] Enable `RELEASE_ENABLED` only for an explicitly approved publication
  window; disable it immediately afterwards.

**Exit condition:** A reviewed PR, passing required checks, a validated
release manifest, explicit owner approval, and successful registry postflight.

## Current evidence and risks

- The release workflow and public registry show v0.9.0 for all eight packages.
- The last v0.9 release run passed validation, publish, and registry postflight.
- The latest recorded CI and CodeQL checks for PR #64 passed; it has been merged.
- PR #65 is the current synchronization PR from `chore/sync-main-to-dev` into
  `dev`. Do not start new feature work on the stale `dev` baseline until it is
  merged or otherwise resolved.
- `RELEASE_ENABLED` is false. `npm whoami` returned `E401` in the local
  environment; this does not prevent public registry reads or the successful
  GitHub OIDC release, but local manual npm operations require renewed login.
- Automated visual gates passed for the release. They do not independently
  establish that every animation is subjectively distinct or appropriate, so
  interactive review remains useful.

## Explicit non-goals

- Do not publish, tag, or create a release as part of this stabilization plan.
- Do not change versions just to advance a number.
- Do not increase the loader count to satisfy a numeric target.
- Do not remove public IDs or aliases without a migration plan.
- Do not enable automatic publishing during regular development.
