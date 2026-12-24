# Mise-En-Place 2

A React housing-block layout study exported from the Bloklayout Canvas.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with:

```sh
npm run build
```

## Current architecture

- `src/App.jsx` still contains the complete legacy generator, audits, candidate ranking and main UI. Its placement method has not been replaced.
- `src/model/` contains the new pure flexible-depth, vertical-stack, drawn-layout adapter and read-only analysis modules.
- `src/scoring/flexibility.js` contains the separate flexibility score and feasibility-first ranking adapter.
- `src/ui/FlexibleDepthStudy.jsx` contains the opt-in study controls and score/stack results.
- `scripts/build-canvas.mjs` generates the self-contained `generated/CANVAS.md` without external build dependencies. The modular sources are authoritative for new code; do not edit the generated artifact independently.
- `src/main.jsx` mounts the React application, and `src/index.css` enables Tailwind CSS. Vite, Tailwind CSS and PostCSS configuration files are included for a standalone local setup.
- `docs/setback-stacks-and-modular-architecture.md` records the implemented slice, target architecture, migration status and calibration decisions.

The Canvas YAML frontmatter is intentionally omitted from `src/App.jsx`. The builder preserves the existing Canvas name, title and frontmatter formatting.

## Implemented read-only study

The Data tab includes a **Vertical stack study** for the currently drawn plan. It can:

- Derive candidate stacks and audit three reference sides across participating levels.
- Fit fixed reference depths or opt-in flexible depths against each level envelope.
- Apply explicit contained/interior/outward/both envelope rules and configurable size, depth, envelope and alignment limits.
- Show additional-apartment, adherence, front-deviation, depth-variation, cantilever and flexibility-cost terms separately.
- Keep existing layout failures, study failures and score eligibility separate.

Flexible depths are **off by default**. The study does not mutate the plan, place additional apartments, replace the default placement method or rerank production candidates. Its default yield bonus is zero because the drawn apartment count is fixed; an optional reference count exposes the scoring mechanism. Feature-off scoring is exactly the existing base minus existing escape and stair penalties.

Numerical facade round-off is scoped to 0.0001 m only for explicit Supplier corridor post-transform layouts and 0.000001 m elsewhere. It is separate from configured deviation limits and does not waive a real 0.001 m gap as round-off.

## Verification

```sh
npm test
# Or run the dependency-free steps directly:
node scripts/build-canvas.mjs
node --test tests/*.test.mjs
node scripts/build-canvas.mjs --check
```

Verified on 2026-12-24:

- 28/28 modular tests pass.
- 225/225 legacy checks pass against the verified pushed baseline.
- Extracted legacy pure logic is byte-identical to that baseline: 465771 bytes, SHA-256 `81ae39b15a7c5e1adba970dd724903135db1134df7e3259c34b41d358c329918`.
- Five full, unnormalized baseline-versus-generated layout comparisons match exactly.
- A real saved 25-apartment L-60 layout runs read-only in approximately 3–12 ms per configuration. The study derives 13 stacks and reports nine missing-level failures; the layout's existing seven hard failures remain unchanged.

The preserved baseline was pushed as commit [`71cc5d9`](https://github.com/studioselva/Mise2/commit/71cc5d9cf3737c282ba13cc9ee726751d064dd89).

## Scope and limitations

The Dutch Bbl checks are indicative rules of thumb, not a certified Bbl or NEN assessment. Exact per-level polygon outlines, deterministic search, source-ring daylight, continuous stairs and explicitly audited Supplier corridor connector junctions remain supported by the legacy generator. Other positive-area overlaps remain rejected.

The verified L-60 Supplier corridor search still has a different top ring with zero apartments and seven hard failures, so whole-layout feasibility is false. The new study also fails closed on missing participating stack levels. Full flexible-depth placement, production additional-apartment rewards, default-method replacement and old-method removal remain deferred.

UI validation is static/source-level and UI-equivalent logic execution, not a separate browser benchmark. The flexibility weights are heuristic decision support, not a structural calculation or certification of setbacks or cantilevers.
