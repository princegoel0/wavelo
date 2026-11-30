# Release

This is the Wavelo release runbook. Publishing is irreversible, so validation, publication,
registry verification and documentation deployment are separate gates.

---

# Part 1 — Wavelo

## One-time owner setup

1. Configure an npm trusted publisher on **each of the eight public packages** for the
   GitHub repository `princegoel0/wavelo`, workflow `release.yml`, and environment `npm`.
   The source repository must be public for npm to generate provenance. A newly added
   package must first exist on npm through the owner-approved placeholder setup; npm cannot
   configure a trusted publisher for a package name that has never been published.
2. Enable **Allow npm dist-tag** for each trusted publisher. Publishing permission alone
   does not grant OIDC dist-tag management. Normal publication sets its tag with the
   publish request, but recovery needs this permission when repairing channel drift.
3. Protect the GitHub `npm` environment with the required human approver. Keep
   `RELEASE_ENABLED` unset or `false` except during an approved release.
4. Set the repository Pages source to **GitHub Actions**. Set `GALLERY_ENABLED=true` only
   when the gallery is ready to deploy.
5. Require the CI and CodeQL checks on `main`, with an up-to-date branch and reviewed
   pull request.

No registry credential is stored in the repository or workflow. The publish job receives
only `contents: read` and `id-token: write`; GitHub's OIDC identity is exchanged directly
with npm. npm generates provenance automatically for trusted publishing, so the publish
command has no provenance switch.

## Validate a candidate

```powershell
npm ci
npm run lint
npm run audit:dependencies
npm run build
npm run check
npm run verify:examples:build
npm run docs:build
npm run docs:verify
npm run release:validate -- --local-only
npx playwright install --with-deps chromium firefox webkit
npm run test:browser
npm run test:browser:firefox
npm run test:browser:webkit
npm run test:visual
npm run test:adversarial
npm run audit:runtime
npm run audit:customization
npm run audit:layout
npm run audit:visual:correctness
npm run packages:check
npm run pack:check
npm run pack:verify
```

`npm run check` is the broad local gate; it is not the whole release gate. CI adds lint,
dependency audit, documentation verification, release-stamp validation, adversarial and
runtime-profile checks. The browser job adds Chromium, Firefox, WebKit, visual baselines,
customization and layout audits. Visual baselines are platform-specific because browser
rasterization differs across operating systems; a missing platform baseline fails closed
and uploads a candidate artifact for intentional review. The visual audit pins each
preview card into an integer-positioned viewport lane before capture so unrelated page
layout shifts do not change its pixel hash. Release validation repeats the packed-package
and example production builds. CodeQL runs separately on pushes, pull requests and a
weekly schedule.

`release:validate -- --local-only` checks one version across the root, eight packages and
lockfile; exact internal dependency pins; a non-empty `[Unreleased]` section and current
changelog section; the gallery badge derived from root `package.json`; every example's
`@wavelo/*` dependency and README stamp; and the current stamps in the customization,
bundle-size and examples documents. The full `release:validate` additionally refuses a
version already present on npm.

The current whole-catalog sheet is 43,727 B gzipped. `npm run docs:check` compares document
claims with the built catalog, measured bundles and stylesheet. `npm run docs:verify`
checks that every gallery card and playground is present.

## Prepare and approve

1. Make the source change on `dev`, regenerate catalog outputs when required, add the
   consumer-facing entry under `[Unreleased]`, and pass the gates above.
2. Bump the root and all package versions, internal pins, lockfile, changelog heading,
   gallery source of truth, examples and version-stamped documents. Do not hand-edit a
   generated gallery version. Re-run validation after the bump.
3. Open a pull request to `main`. A merge queues validation; it does not bypass the
   release gate or environment approval.
4. Set `RELEASE_ENABLED=true` for the approved release, then have a human merge and approve
   the `npm` environment deployment. Set it back to `false` immediately afterwards.

The release workflow publishes only from `refs/heads/main`. Pull requests and manual runs
on other refs can validate but cannot publish.

## Immutable artifacts and publication

`release/packages.mjs` is the canonical publish order: core, async, vanilla,
web-components, react, vue, svelte, angular. The validate job runs `release/pack.mjs` to
pack exactly those public workspaces and then `release/manifest.mjs`, which records for
every publishable package:

- exact package name and version;
- tarball filename and byte length;
- SHA-256 and SHA-512 integrity;
- exact `@wavelo/*` dependency pins;
- release commit SHA and target dist-tag.

The tarballs and `release-manifest.json` are uploaded together as
`wavelo-<version>-release`. The publish job downloads those bytes, checks every checksum
and the released commit, and inspects every exact registry version **before the first
write**. The workflow pins npm 11.21.0; recovery also accepts npm 12.2.0 or newer on the
12.x line for OIDC dist-tag support and rejects unsupported minor or major versions.

Stable versions publish with `latest`; prereleases publish with `next`. After publishing
the missing packages, the job reads each expected channel and writes it only when it is
not already correct, so a partial earlier attempt can still synchronize mixed tags without
issuing redundant dist-tag operations.

## Registry postflight

The separate `Registry postflight` job reads public npm metadata and attestations with
bounded requests. It fails unless all eight packages have:

- the exact requested version;
- tarball integrity identical to the checksum manifest;
- internal dependency pins identical to the validated manifests;
- an npm SLSA provenance attestation whose subject digest matches the tarball, whose DSSE
  signature is valid, and whose workflow identity and source commit match this release;
- the expected `latest` or `next` dist-tag pointing at that exact version.

A successful report is uploaded as `wavelo-<version>-postflight`. A pipeline exit code by
itself is not evidence that the family is complete or correctly tagged.

## If publication stops halfway

Every published version is permanent. Recover the original validated bytes; never repack
a moved working tree and never overwrite a different artifact.

1. Open the original release run and re-run only the failed `Publish npm packages` and/or
   `Registry postflight` jobs. Do not start a new workflow: a new validate job correctly
   refuses a partially published version.
2. `release/publish.mjs` reads each exact registry version. It skips an existing artifact
   only when integrity, dependency pins and provenance match the manifest. Any mismatch
   stops before another publish or tag write.
3. Missing artifacts are published in canonical order. Each expected dist-tag is read back
   and repaired only when it differs, and postflight runs again.
4. If registry metadata or provenance has not propagated yet, wait and re-run the failed
   job. If an artifact is wrong, stop and deprecate or publish forward; do not unpublish a
   dependency that other adapters pin exactly.
5. Record the incident and final verified state in the release notes. Create the version
   tag and release notes from the verified commit, then set `RELEASE_ENABLED=false`.

## Documentation deployment

`pages.yml` has **no push trigger**. A `workflow_run` deployment is eligible only when the
release workflow succeeded and its `Registry postflight` job succeeded. The build checks
out `workflow_run.head_sha`, so npm and the gallery always refer to the same released
commit. A validation-only release with publishing disabled cannot deploy.

`workflow_dispatch` is the only other deployment path. It requires an explicit full
`released_sha`; the operator must supply the verified release commit because this manual
path does not query npm. Both paths still require `GALLERY_ENABLED=true` and run
`docs:verify` before uploading the Pages artifact.

## Permissions

| Workflow or job | Permissions | Reason |
|---|---|---|
| `ci.yml` jobs | `contents: read` | build and test only |
| `codeql.yml` analyze | `actions: read`, `contents: read`, `security-events: write` | read source and upload SARIF |
| `release.yml` validate | `contents: read` | validate and upload release artifacts |
| `release.yml` publish | `contents: read`, `id-token: write` | npm trusted publishing and OIDC dist-tags |
| `release.yml` postflight | `contents: read` | read public registry metadata and attestations |
| `pages.yml` build | `actions: read`, `contents: read` | confirm postflight and check out the released SHA |
| `pages.yml` deploy | `contents: read`, `pages: write`, `id-token: write` | deploy the Pages artifact |

All third-party actions are pinned to full commit SHAs.

## Adding another package

Add the workspace, its tests and packed-consumer coverage first. Then add it in dependency
order to `release/packages.mjs`; the packer, checksum manifest, publisher, registry
postflight, package metadata validator and clean-consumer proof derive their package list
from that one source. Before the first workflow release, the owner creates the package and
placeholder version, configures the OIDC trusted publisher, and enables `Allow npm dist-tag`;
`release:validate` refuses to publish provenance into a package name that npm does not yet
recognize.

Choose the name before its first release. A published package name cannot be safely
renamed: exact dependency pins and consumer lockfiles make that a breaking change.

## Versioning and compatibility

From 1.0.0, semantic versioning applies in full: patch for backward-compatible fixes,
minor for backward-compatible functionality, major for breaking public API changes.
Prereleases are for integration testing and use `next`.

Canonical IDs, presets, entry points, configuration keys and documented peer ranges are
public API. Deprecated aliases remain for at least two minor releases and are removed
only in a major. `npm run audit:customization` and the browser suites measure the
compatibility claims rather than inferring them from a design name.

Consumers must include `@wavelo/core/styles.css` (or the required slices) in a server-
rendered document head; adapters do not inline the sheet. State that in release notes.

---

# Part 2 — Portable release runbook

## One-time setup

| Build this | Generic form | Failure prevented |
|---|---|---|
| One package list | A canonical ordered manifest shared by pack, publish and verification | A built package silently never publishes |
| Named gates | Explicit build, test, audit, docs, pack and release commands | A release becomes a memory test |
| Measured claims | Recompute every documented number and capability | Green checks over stale documentation |
| Immutable artifacts | Checksummed tarballs tied to one source commit | Recovery publishes different bytes |
| Short-lived identity | Workflow OIDC trusted publishing | A stored registry token leaks or rots |
| Separate decisions | Validation, publication, postflight and deployment jobs | A passing test becomes a release |
| Kill switch | Default-off publication flag | A merge silently publishes |
| Human approval | Protected deployment environment | An unreviewed irreversible write |
| Non-cancelling release | Queue releases; never cancel a publish in progress | A half-published family |
| Consumer proof | Clean installs and real example production builds | Unit tests over unusable artifacts |

## Every release

1. Change source and regenerate derived files.
2. Verify locally, including docs, packed consumers, real browsers and security checks.
3. Push the working branch and require the same CI checks.
4. Choose the version by written policy.
5. Update every manifest, pin, lockfile, changelog and version stamp.
6. Re-verify after the bump and confirm the exact version is not published.
7. Write consumer-facing `[Unreleased]` notes and open a reviewed pull request.
8. Let a human merge and approve the protected publishing environment.
9. Pack once, checksum the exact artifacts and bind them to the released commit.
10. Publish through OIDC in dependency order, with stable or prerelease tags explicit.
11. Read back exact versions, integrity, pins, provenance and dist-tags.
12. Recover only missing artifacts whose published checksums match; refuse mismatches.
13. Tag and write release notes from the verified commit.
14. Deploy secondary surfaces only after registry postflight, at that same commit.
15. Turn the release kill switch off again.

## When publication is wrong

Prefer the least destructive remedy:

1. Deprecate affected versions with a precise migration message.
2. Publish the fix forward and name the defect in the changelog.
3. Unpublish only when the content must not be installable; npm's time window is limited,
   version numbers remain burned, and exact pins break.
4. Never assume caches disappear because a registry version was removed.

## Reversibility map

| Action | Reversible? | Blast radius |
|---|---|---|
| Push a branch | Yes | collaborators |
| Open a pull request | Yes | nobody until merged |
| Merge to the release branch | Only by revert | everyone who pulls |
| Publish a version | Effectively no | every consumer |
| Deprecate | Yes | consumers who install it |
| Unpublish | No | consumers with exact pins |
| Rename a package | No | every consumer and lockfile |
| Deploy documentation | Yes | readers, until redeployed |

Name irreversible consequences in the approval request. Prove a new guard fails before
trusting it, and re-read registry state rather than relying on a publish command's exit
code.
