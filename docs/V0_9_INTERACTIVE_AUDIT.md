# v0.9.0 Interactive Gallery and Documentation Audit

## Scope and provenance

- Reviewed the deployed Gallery at <https://princegoel0.github.io/wavelo/> on
  2026-11-30. It identifies itself as v0.9.0.
- GitHub Pages records its latest successful deployment as commit
  `fc691ee874e9571d4fb92610a2bca69cc24885c0` (2026-11-29). A later Gallery run
  failed on 2026-11-30. At audit start, local `dev` was
  `ee4d50fa7e470100f9a357b90083fe6d39b15bdb`; audit changes are not live.
- Interactively reviewed representative newer or higher-risk designs in the
  Studio and inspected their generated examples and API documentation. This is
  a targeted sample, not a visual sign-off of all 188 designs.
- Browser: integrated Chromium browser. Apple Safari, screen readers, and
  other assistive technologies were not tested.

## Visual review

| Design | Observation | Result |
| --- | --- | --- |
| Tesseract | The projected wireframe silhouette and rotation read as a geometric, spatial loader. Dragging tilts the preview and resets it on release; it does not orbit a 3D camera. | Matches with wording correction |
| Pixel weave | The repeated tile pattern and staggered movement are visible and align with the design's name. | Matches in the sampled preview |
| Gooey metaballs | The soft, merging blobs read as a fluid metaball effect. | Matches in the sampled preview |
| AI tool handoff | Three endpoint/connector elements communicate a tool pipeline. Its approval, success, error, and denied visuals exist in CSS, but the deployed Studio offers no state control and its generated example omits the state attribute. | Visual matches; Studio/docs gap confirmed |
| Agent reasoning tree | At 48px and 80px, the preview reads primarily as three glowing nodes in a horizontal line. The faint dashed lines do not make a branching tree apparent at these sizes. | Display name and description revised locally to “Agent workflow graph”; API ID remains unchanged |

## Confirmed documentation and UX findings

1. **3D API descriptions overclaimed implementation and performance.** The API modal
   generalized that every 3D design uses specified CSS properties, runs entirely on
   the GPU compositor thread, and causes zero layout recalculations. The Tesseract
   source is a projected SVG animation, and the blanket performance guarantees were
   not substantiated. The local source now describes 3D-style CSS motion, preview
   tilting, and device-dependent performance without promising compositor behavior.
   The Studio label now says “Drag to tilt.”
2. **AI tool handoff's documented state support was hidden.** The CSS supports
   `loading`, `approval`, `success`, `error`, and `denied`; the deployed Studio's
   state selector excluded this design, and the API panel omitted those states.
   “Interactive approval” also implied an approval control, while the loader only
   visualizes state supplied by the host application. The local source now exposes
   the design-specific states and documents them as application-driven visual
   states, not approval actions or outcome announcements.
3. **The contrast badge used misleading WCAG labels.** It applied 4.5:1/7:1 text
   thresholds to every loader color, including non-text graphics, then labeled
   results AA/AAA. The local source now shows the calculated ratio without claiming
   WCAG conformance and explains that it is informational.
4. **Hero copy implied universal validation.** “Production-Ready Loaders” and
   “ARIA Compliant” were broader than the available per-design and manual
   accessibility evidence. The local source now says “Motion Designs” and “ARIA
   support,” and describes accessibility/reduced-motion features without asserting
   blanket conformance.
5. **Documentation entry points are not prominent.** The primary navigation is
   Studio, Showcase, and GitHub; framework and compatibility guidance is reached
   through repository documentation rather than a dedicated docs landing page.
   Consider adding a clear documentation index when the site navigation is next
   updated.

## Follow-up and limits

- If a branching “tree” remains the desired visual, strengthen its branches at
  intended display sizes; the local display name now better matches the sampled
  three-node graph.
- Visually test all AI tool handoff states after the Studio fix is deployed.
- Complete the pending Safari and assistive-technology checks in
  [V0_9_STABILIZATION_PLAN.md](./V0_9_STABILIZATION_PLAN.md). Automated browser and
  baseline checks do not replace these reviews.
- Do not treat this sample as proof that all 188 designs match their names.

## Visual-regression check investigation

The documentation-copy corrections changed the gallery's vertical layout. The visual
test captured previews at their page positions, so fractional pixel offsets changed
all 188 PNG hashes even though preview markup was identical. The capture now pins cards
into fixed, integer-positioned viewport lanes before taking screenshots. This removes
unrelated page-layout shifts from the visual signal; the Windows baselines were
regenerated for the stable capture. The Linux baseline is refreshed separately from
the CI-generated candidate artifact.

## Validation

- `npm run build` — passed; all packages and the docs workspace built.
- `npm run docs:check` — passed; docs match the 188-design registry and measured
  bundle sizes.
- `npm run docs:verify` — passed; all 188 cards and the stylesheet are present.
- `npm run test:docs` — passed, 2 local-browser interaction tests. CI runs this
  after `docs:build`; the Gallery deployment remains browser-install-free.
- `npx biome lint apps/docs/src/index.ts packages/core/src/catalog.ts packages/core/src/loaders/agent-tree.ts packages/core/src/loaders/ai-tool-handoff.ts tests/docs-interactions.test.mjs`
  — passed without warnings.
- `npm test` — passed, 143 tests.
- `npm run test:visual:update` — passed; regenerated the 188 Windows baselines using
  the normalized capture.
- `npm run test:visual` — passed twice consecutively, 188/188 on both runs.
- `npm run measure` — passed; runtime-selected core measured 62,076 B gzipped and
  Angular 63,666 B. The bundle-size reference and PRD measurements were updated to
  match.
- Local generated-page browser check — passed: the AI handoff state selector lists
  all five states; each updates the preview and generated config, and a shared URL
  restores `denied`. The API panel lists its state meanings. The Tesseract modal no
  longer makes compositor/layout guarantees, and the contrast pill shows a ratio
  without AA/AAA labels.

The first docs check after editing catalog copy caught the resulting bundle
measurement changes; documentation figures were updated and the check then passed.
No deployment or npm publish was performed as part of this audit.
