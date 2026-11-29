# Security policy

Wavelo is a stylesheet and a markup renderer. It has no network layer, no storage, no
`eval`, no runtime code generation, and no install-time scripts — the eight published
packages declare `build` and nothing that npm can run while installing, which
`npm run packages:check` refuses to let drift.

What it does touch is the DOM, and that is where a defect would matter.

## What counts

A configuration value becomes part of an HTML string or a CSS declaration. The renderer
escapes or rejects it first. A security report here is a case where that does not hold:

- markup injected through `className`, `label`, `valueText`, an id, or a `data-*` value;
- a CSS declaration injected through `style`, `color`, `backgroundColor`, `duration` or
  any other value that reaches a custom property;
- an ARIA attribute the configuration did not ask for, or one that should have been
  refused and was not;
- an object merged into defaults from an untrusted source (prototype pollution);
- something in a published tarball that is not in this repository.

Non-issues: a design that looks wrong, a size you disagree with, and anything about a
page Wavelo is *not* rendering into. A loading spinner cannot read your session; it can
only draw.

`@wavelo/async` changes one half of that sentence. The controllers themselves hold no
markup — a snapshot is numbers, ids and strings the application passed in — but the
presentation helpers that ship beside them write HTML the application supplies:
`createPartialReveal`, `createLoadingBoundary` and `createMediaReadiness` assign
`innerHTML` from `skeletonHtml`, `readyHtml`, `errorHtml` and the render callbacks without
sanitizing them, because the alternative is a parser inside a loading library. Those
arguments are documented as trusted, application-owned markup, and passing attacker-controlled
text into them is the application's injection bug, not Wavelo's. What *is* Wavelo's: the
region keys that select which element to write into are matched by attribute equality and
validated as unique, and `exportStaticStrictCsp` character-checks every class name, size and
colour it turns into a CSS rule. A report that either of those lets a value reach a element
or a declaration it should not is in scope.

## Where the guarantees are already enforced

- `packages/core/src/validation.ts` — the allow-lists. Every string that reaches markup
  is character-checked and length-capped, every number is bounded, colours and dimensions
  are patterned, and `role` / `aria-*` keys are refused outright because the renderer owns
  them. `escapeHtml` runs on the attribute values as a second barrier.
- `scripts/adversarial-suite.mjs` — the cases above, run as `ADV-SEC-01` through
  `ADV-SEC-05` (class injection, HTML in a label, CSS in a colour, CSS in a style object,
  foreign ARIA attributes), plus hostile-authoring-context and accessibility cases.
  Run it with `node scripts/adversarial-suite.mjs`.
- `npm run test:browser` — a page served with `style-src` and no `'unsafe-inline'`, where
  the loader is only styled if it carries the document's nonce.
- `npm run pack:verify` — installs the tarballs themselves into a clean project and
  renders from them, so what ships is what is tested.

## Reporting

Report privately through a [security advisory](https://github.com/princegoel0/wavelo/security/advisories/new).
Do not open a public issue for an exploitable defect. If that form is not available to you,
open an issue whose title is only `security report` with no detail in it: the maintainer
converts it into a private advisory and closes the issue.

Wavelo 0.9.0 is maintained by one person and follows semantic versioning within the
0.x line; full semantic-versioning guarantees begin at 1.0.0. There is no
formal response-time SLA. The shape of a fix is still concrete: forward-port it in the
next appropriate release, publish it as soon as it is verified, and file a CVE for
anything with an actual exploit path. Version numbers already published are never
rewritten or unpublished: a fixed release replaces them, and the defective ones are
deprecated with a message that says what to move to.

`docs/RELEASE.md` describes the publish order, immutable artifact checks and recovery
when a release stops halfway. Publishing uses GitHub OIDC trusted publishing rather
than a stored registry token; the `npm` environment requires human approval, and the
registry postflight verifies each package's provenance before the gallery can deploy.
