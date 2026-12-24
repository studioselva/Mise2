
# Bloklayout: setback stacks and modular architecture

> **Status: partial implementation, verified as a read-only study.** The modular settings, stack geometry, depth fitting, scoring, UI panel and single-file Canvas build are implemented. The legacy generator and its placement/ranking method remain in `src/App.jsx`; this slice does not generate additional apartments or replace the default method. Flexible depths are opt-in and off by default. Old-method removal is deferred.
>
> **Verification (2026-12-24):** 28/28 modular tests and 225/225 legacy checks pass against the verified pushed baseline. Extracted legacy logic is byte-identical to that baseline, and five full, unnormalized layout comparisons match. A real saved 25-apartment L-60 layout was analyzed read-only in approximately 3–12 ms per configuration. Its existing seven hard failures remain, and the study separately reports nine missing-level stack failures, including the unresolved top ring. UI validation is static/source-level and UI-equivalent logic execution, not a browser benchmark or structural certification.

## 1. Design intent

Allow different level envelopes to produce setbacks and cantilevers without giving up vertical structural logic.

The proposed unit is a **vertical unit stack**, not an independent apartment rectangle on each floor:

- The front facade may follow the envelope of each level.
- The two party walls and the rear wall remain on a shared reference grid.
- At least **three sides of every unit stack align across participating floors**.
- A cantilever is measured relative to another level and must satisfy the active **own-level envelope rule**.
- Fixed module widths remain fixed. Flexible depths are opt-in and use UI-configured depth ranges and deviation limits.
- Undersized units and envelope deviations may be accepted only within UI-configurable limits. Beyond those limits, the candidate fails.
- Envelope adherence and flexibility cost remain visible scores whenever flexible mode is used.
- Hard-valid layouts with more apartments receive a visible yield reward. Allowed front movement, depth variation and cantilevers receive visible structural penalties.

**Implemented in this slice:** the pure stack/depth/settings modules, three-side and participating-level audits, deterministic depth fitting, signed envelope-exception selector, configurable limits and weights, visible score breakdown, and a read-only analysis of the currently drawn layout. The UI clearly labels the result as a study. It does not mutate the layout or production ranking.

**Still target behavior:** generating new setback/cantilever apartment layouts, integrating additional-apartment yield into production candidate ranking, replacing the default placement method, and removing the old method. The read-only study keeps apartment count fixed, so its default yield bonus is zero; a reference count can be entered to inspect the scoring mechanism.

This extends the current exact per-level outline model. It does not replace daylight, access, stair, supplier-module or overlap audits. Any bounded envelope exception must be explicit and measured.

## 2. Proposed geometric contract

### 2.1 One free side, three reference sides

For a conventional front-to-rear unit stack:

| Unit side | Rule across levels | Audit treatment |
| --- | --- | --- |
| Front facade | Follows the current level envelope and an allowed depth | Soft deviation penalty |
| Left party wall | Shared stack reference position | Hard alignment requirement |
| Right party wall | Shared stack reference position | Hard alignment requirement |
| Rear wall | Shared stack reference position | Hard alignment requirement |

The hard rule is:

```text
alignedSideCount(stack, lowerLevel, upperLevel) >= 3
```

The comparison is between the **same stack on adjacent levels**, not between unrelated walls elsewhere in the building. The implemented study requires the stack to exist on every participating level; split-level wings only include levels where that wing participates. Partial-height stacks inside an otherwise participating wing currently fail explicitly and need a separate presence and support rule before production use.

The alignment tolerance is explicit and UI-configurable, with a provisional 0.05 m default for stack-side identity. Supplier module cuts retain their existing exact-module tolerances. This is a design heuristic, not a structural standard.

### 2.2 Worked stack example

Assume a fixed 3 m module width, a shared rear wall at local `v = 12`, and supplier-approved depths `[5, 6, 7]` m:

| Level | Left party | Right party | Rear | Front | Depth | Envelope relationship |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| L0 | `u = 0` | `u = 3` | `v = 12` | `v = 6` | 6 m | Reference position |
| L1 | `u = 0` | `u = 3` | `v = 12` | `v = 7` | 5 m | 1 m setback |
| L2 | `u = 0` | `u = 3` | `v = 12` | `v = 5` | 7 m | 1 m cantilever relative to L0 |

On every level, the left party wall, right party wall and rear wall align. Only the front side moves. Each rectangle must still be fully inside its own source ring and pass every existing hard audit.

For corner, through-unit or other ambiguous stacks, the free side must be identified explicitly. If three reference sides cannot be identified, the stack should remain in the existing mode or be rejected, not silently approved.

### 2.3 Why fixed sizes need a depth set

With the rear wall and party walls fixed, moving the front edge changes depth by exactly the front displacement.

Therefore:

- `allowedDepths: [5]` preserves the current single-depth behavior and normally rejects a moved front edge.
- `allowedDepths: [5, 6, 7]` permits only those three supplier-approved depths.
- In fixed-depth mode, arbitrary continuous depths should not be invented to make an envelope fit.
- Width and party-wall cuts remain on the shared module grid.
- Apartment area and program fit may change by level. Any category change must be reported explicitly rather than hidden by a shared stack ID.

### 2.4 Opt-in flexible depths and UI-configurable limits

Flexible depths are **off by default**. When off, the current exact depth and minimum-size rules remain unchanged. When on, the generator may use depths within the configured range and may accept undersized units or envelope deviations within the configured limits.

The implemented study UI exposes:

- Fixed reference depth sets, flexible minimum/maximum depths and depth step.
- Minimum unit width, depth and area, plus configurable width/depth and area shortfall limits.
- Maximum accepted envelope deviation, depth deviation and stack-alignment tolerance.
- Envelope-adherence, additional-apartment, structural-deviation and flexibility-cost weights.

Exact envelope adherence is always preferred when a valid solution exists. An accepted deviation is never free: it reduces the adherence score and adds a visible flexibility cost. A deviation beyond the configured limit remains a hard failure.

The signed geometry is implemented as an explicit selector: exact/contained, interior shortfall only, outward protrusion only, or both. Positive deviation means outward protrusion and negative means interior shortfall. The default is `contained`, which accepts no exception. Numerical round-off is separate from these limits: the read-only analyzer uses 0.0001 m only for explicit Supplier corridor post-transform layouts and 0.000001 m elsewhere. A real 0.001 m gap is not waived as round-off.

Door openings may move along an aligned wall only when the access and door-width audits still pass. The wall centerline itself remains aligned.

## 3. Target generation flow (not yet implemented)

The implemented slice performs steps 2, 4 and 5 as a read-only analysis of drawn apartments. It does not execute the following production generation flow or assemble new candidates.

```mermaid
sequenceDiagram
  participant E as Envelope input
  participant S as Stack generator
  participant D as Depth fit
  participant A as Hard audits
  participant R as Scoring and ranking
  E->>S: Level rings and reference module grid
  S->>D: Fixed party walls and rear wall
  D->>D: Choose depth within active rules
  D->>A: Candidate unit stacks
  A-->>S: Reject invalid stacks
  A->>R: Hard-valid layouts only
  R-->>E: Score breakdown and ranking
```

1. Build reference stacks from a base level or a common structural module grid.
2. For each level, intersect the possible front positions with that level's exact envelope.
3. Convert those positions into candidates using the fixed allowed depth set or the opt-in flexible depth range.
4. Reject candidates that fail the applicable containment or bounded-envelope rule, daylight, access, overlap, supplier-module, size-limit or vertical-alignment rules.
5. Choose the depth combination with a deterministic dynamic program or equivalent global fit, rather than greedy floor-by-floor placement.
6. Assemble the floors and rerun all combined audits, including continuous stairs and circulation.
7. Score only the surviving candidates and retain a complete score breakdown.

## 4. Hard rules versus soft trade-offs

| Topic | Hard rule | Soft scoring |
| --- | --- | --- |
| Own-level geometry | Containment, or only an explicitly enabled bounded envelope exception | Accepted deviation and envelope-adherence score |
| Unit size | Minimum size, or only the configured bounded size deviation | Small-unit and flexibility-cost penalties |
| Vertical stack | At least three sides align within tolerance | None for a violation |
| Party and rear walls | Shared reference positions remain continuous | Additional repetition reward may remain |
| Front facade | Must produce a valid unit under the active envelope rule | Displacement from the reference front |
| Cantilever | Must satisfy the active envelope and support-related design rules | Number and magnitude of cantilevered stacks |
| Supplier dimensions | Fixed mode uses allowed sets; flexible mode uses configured ranges and limits | Number of stacks with multiple depths and depth-deviation cost |
| Daylight and access | Every existing hard audit remains authoritative | Existing liveability scores remain separate |
| Apartment yield | Only hard-valid units count | Bonus relative to a hard-valid reference layout |

A yield bonus must never compensate for a failed hard check.

## 5. Scoring proposal

### 5.1 Current position

The legacy generator already has:

- Feasibility-first ranking, followed by failed-check count and other priorities.
- A soft wall-alignment and repetition score.
- An apartment-count score when an explicit target count is supplied.

The new read-only study adds a per-unit three-side stack audit, participating-level checks and a separate flexibility score breakdown. It does **not** alter legacy generation or ranking. Production additional-apartment rewards and calibration against real candidate pools remain deferred.

### 5.2 Visible adjustment

Keep the existing weighted evaluation and add separately reported terms:

```text
yieldBonus = Y × max(0, apartmentCount - referenceApartmentCount)

structuralPenalty =
  Pf × totalFrontDeviationM
  + Pd × depthChangingStackCount
  + Pc × cantileveredStackCount

envelopeAdherenceScore = clamp01(
  1 - acceptedEnvelopeDeviationM / configuredMaxDeviationM
)
adherenceBonus = Ka × envelopeAdherenceScore
flexibilityCost =
  Ce × acceptedEnvelopeDeviationM
  + Cs × smallUnitShortfallRatio
  + Cd × flexibleDepthDeviationM

totalScore = max(
  0,
  baseWeightedScore + yieldBonus + adherenceBonus
  - structuralPenalty - flexibilityCost
  - escapePenalty - stairLoadPenalty
)
```

Definitions:

- `referenceApartmentCount`: an optional UI input for the read-only study. Blank means the current drawn count, so the default yield bonus is zero. Production integration should use the best hard-valid feature-off result for the same input and disable the bonus if no valid reference exists.
- `totalFrontDeviationM`: sum of absolute front displacement from the stack reference across participating levels.
- `depthChangingStackCount`: stacks using more than one depth under the active depth rules.
- `cantileveredStackCount`: stacks projecting beyond the supporting-level reference.
- `Y`, `Pf`, `Pd` and `Pc`: configurable scoring weights, not building regulations.
- `acceptedEnvelopeDeviationM`: accepted deviation from the target envelope under the active signed-geometry rule.
- `smallUnitShortfallRatio`: normalized size shortfall within the configured limit.
- `flexibleDepthDeviationM`: depth deviation accepted only in flexible mode.
- `Ka`, `Ce`, `Cs` and `Cd`: configurable adherence and flexibility-cost weights.
- If `configuredMaxDeviationM` is zero, adherence is 1 for zero deviation and 0 otherwise.

The existing structure score should initially remain in place. During calibration, check for double counting between that score, the adherence bonus, the deviation penalty and the flexibility cost.

### 5.3 Illustrative numerical example

These weights are **examples only**, not final constants:

```text
Y = 6 points per additional apartment
Pf = 2 points per metre of front deviation
Pd = 3 points per depth-changing stack
Pc = 4 points per cantilevered stack
```

To isolate the original yield-versus-structure trade-off, assume identical adherence and flexibility terms and equal existing penalties for two candidates with a base weighted score of 70:

| Term | Calculation | Points |
| --- | ---: | ---: |
| Baseline score | No adjustment | 70 |
| Additional apartments | 4 × 6 | +24 |
| Front deviation | 3 m × 2 | -6 |
| Depth variation | 2 stacks × 3 | -6 |
| Cantilevers | 1 stack × 4 | -4 |
| Adjusted candidate | 70 + 24 - 6 - 6 - 4 | **78** |

The separate adherence bonus and flexibility cost would then be applied to both candidates according to their measured geometry.

In this example, the additional apartments outweigh the structural penalty by 8 points. This demonstrates the mechanism; it does not guarantee that every higher-yield candidate should win.

Calibrate the weights against real candidate pools and show at least:

- Base weighted score.
- Apartment-yield bonus.
- Envelope-adherence score and bonus.
- Flexibility cost, including any accepted small-unit or depth deviation.
- Front-deviation penalty.
- Depth-variation penalty.
- Cantilever penalty.
- Existing escape and stair-load penalties.
- Final score and hard-check status.

## 6. Modular source architecture

### 6.1 Important Canvas constraint

The React Canvas runtime still expects one self-contained file. The new study modules are authoritative for the new code, and `scripts/build-canvas.mjs` generates the single-file Canvas as a **build artifact**. The legacy generator remains in `src/App.jsx` until the later migration phases; it has not yet been extracted into geometry/generation/audit modules.

Do not maintain new logic in the generated Canvas. New tests import source modules directly. Legacy regression scripts still extract the unchanged generator temporarily so its byte-level and full-layout parity can be verified against the pushed baseline.

### 6.2 Implemented source tree

```text
src/
  App.jsx                         Legacy generator, ranking and main UI
  model/
    flexibleDepths.js             Settings, signed deviations and size/depth limits
    unitStack.js                  Stack contract, three-side audits and depth DP
    layoutStacks.js               Read-only drawn-layout adapter
    analyzeFlexibility.js         Study coordinator; no layout mutation
  scoring/
    flexibility.js                Visible flexibility terms and feasibility-first adapter
  ui/
    FlexibleDepthStudy.jsx         Opt-in controls and result breakdown
scripts/
  build-canvas.mjs                Dependency-free modular-to-Canvas builder
tests/
  flexible-depths.test.mjs
  unit-stacks.test.mjs             Includes drawn-layout adapter coverage
  scoring.test.mjs
  analyze-flexibility.test.mjs
  build-canvas.test.mjs
generated/
  CANVAS.md                       Generated build artifact
docs/
  setback-stacks-and-modular-architecture.md
```

### 6.3 Target source tree (migration not complete)

```text
bloklayout-source/
  package.json
  src/
    main.jsx
    App.jsx
    model/
      contracts.js
      envelope.js
      unitStack.js
    geometry/
      orientedRect.js
      polygon.js
      overlap.js
    io/
      outlineJson.js
      obj.js
    generation/
      index.js
      supplierModules.js
      corridor.js
      rowhouses.js
      connector.js
      stackDepthFit.js
    audits/
      index.js
      containment.js
      daylight.js
      access.js
      supplier.js
      verticalStacks.js
    scoring/
      evaluation.js
      structuralDeviation.js
      apartmentYield.js
      rank.js
    search/
      candidates.js
      seeds.js
    render/
      PlanSVG.jsx
      ScoreBreakdown.jsx
      ChecksPanel.jsx
  tests/
    fixtures/
    golden/
    geometry.test.js
    verticalStacks.test.js
    scoring.test.js
  scripts/
    build-canvas.mjs
    verify-golden.mjs
  generated/
    CANVAS.md
```

Plain ES modules with JSDoc contracts are a low-friction first step. TypeScript can be introduced later without changing the runtime architecture.

### 6.4 Dependency direction

```mermaid
flowchart TD
  IO["IO adapters"] --> Model["Envelope and settings model"]
  Geometry["Pure geometry"] --> Generation["Generators"]
  Model --> Generation
  Generation --> Audits["Hard audits"]
  Geometry --> Audits
  Model --> Audits
  Audits --> Scoring["Scoring and ranking"]
  Model --> Scoring
  Scoring --> Search["Deterministic search"]
  Search --> View["View model"]
  View --> UI["React Canvas UI"]
  Source["Modular source"] --> Build["Canvas build script"]
  Build --> Bundle["Generated single-file Canvas"]
```

Dependency rules:

- Geometry, model, generation, audits and scoring contain no React code.
- Geometry does not import generators.
- Audits return facts and hard-check results; they do not decide the final score.
- Scoring consumes audit results but cannot turn a hard failure into a pass.
- React components consume view models rather than generator internals.
- IO adapters normalize input into the same envelope contract.

### 6.5 Target module contracts

| Module | Responsibility | Representative interface |
| --- | --- | --- |
| `envelope.js` | Validate and normalize level rings | `normalizeEnvelope(input) -> BuildingEnvelope` |
| `unitStack.js` | Store reference sides and per-level fronts | `createUnitStack(reference, levels) -> UnitStack` |
| `stackDepthFit.js` | Choose allowed depths deterministically | `fitStackDepths(stack, envelope, settings) -> FitResult` |
| `verticalStacks.js` | Count aligned sides and report violations | `auditVerticalStacks(layout) -> AuditReport` |
| `structuralDeviation.js` | Measure allowed structural variation | `measureDeviation(layout) -> DeviationMetrics` |
| `apartmentYield.js` | Compare hard-valid yield with baseline | `measureYield(layout, baseline) -> YieldMetrics` |
| `rank.js` | Apply feasibility-first ranking | `rankLayouts(candidates, context) -> RankedLayout[]` |
| `build-canvas.mjs` | Bundle source for the Canvas runtime | `buildCanvas() -> generated Canvas` |

A minimal stack record could be:

```js
{
  id: "W1-S07",
  freeSide: "front",
  reference: { leftU: 0, rightU: 3, rearV: 12 },
  levels: [
    { level: 0, frontV: 6, depth: 6, rectId: "L0-A07" },
    { level: 1, frontV: 7, depth: 5, rectId: "L1-A07" },
    { level: 2, frontV: 5, depth: 7, rectId: "L2-A07" }
  ]
}
```

## 7. Migration plan

| Phase | Work | Status | Parity gate |
| --- | --- | --- | --- |
| 0. Freeze baseline | Preserve fixtures, golden layouts and the 225 checks | **Complete** | Baseline commit `71cc5d9`; no production behavior change |
| 1. Extract pure core | Move contracts, geometry, envelope handling and pure audits into modules | **Partial: new study modules only** | New tests import modules directly; legacy logic remains byte-identical |
| 2. Extract generation and search | Move typologies, supplier fitting, connectors and deterministic search | **Deferred** | Same seeds must produce the same layouts and rankings |
| 3. Extract UI and build | Move React rendering and add the single-file Canvas build | **Partial: study UI and builder only** | Existing Canvas identity, legacy UI and styling remain intact |
| 4. Add stack audit | Introduce `UnitStack` and the three-side audit as opt-in | **Implemented read-only** | Feature-off scoring and legacy results remain unchanged |
| 5. Add envelope-driven depth fit | Fit front setbacks, cantilevers, fixed sets and flexible depths with UI limits | **Implemented read-only; production generation deferred** | Synthetic fixtures pass; invalid stacks and out-of-tolerance deviations fail |
| 6. Add scoring and calibrate | Add yield, adherence, flexibility cost, deviation penalties and breakdown | **Mechanism implemented; production integration/calibration deferred** | Hard failures still rank first; adherence and cost are visible |

Do not extract the UI and rewrite the geometry in the same step. Behavior-preserving modularization should land before the new generator mode.

## 8. First test matrix

Items 1–13 are covered by the modular tests. Item 14 is covered by the 225 legacy checks and the direct full-layout baseline comparisons. These tests exercise the read-only study and legacy parity, not a new production placement method.

1. A 1 m front setback passes with three aligned sides and an allowed smaller depth.
2. A 1 m cantilever relative to the lower level passes only when it satisfies the active envelope rule.
3. A unit beyond the applicable envelope limit fails regardless of yield.
4. A party-wall or rear-wall deviation beyond tolerance fails.
5. A stack with only two aligned sides fails.
6. A moved front with fixed rear and `allowedDepths: [5]` produces no candidate unless the required depth is allowed.
7. An unapproved continuous depth is rejected when flexible mode is off.
8. Flexible mode is opt-in and feature-off golden results remain unchanged.
9. An undersized unit or envelope deviation within the UI-configured limit is accepted with a visible cost.
10. The same deviation beyond the configured limit fails.
11. Zero envelope deviation receives the best adherence score; accepted deviation reduces adherence and increases flexibility cost.
12. Additional apartments cannot compensate for any hard failure.
13. The illustrative scoring example produces a visible +24 yield bonus, -16 structural penalty and +8 net adjustment before the separate adherence and flexibility terms.
14. Feature-off golden tests preserve the current L-60, rowhouse/Auto and rectangular-mode results.

## 9. Implemented first slice

The first vertical slice contains **modular study boundaries plus a pure vertical-stack audit**, not the full setback generator:

- Direct module tests for the new code; temporary legacy extraction is retained only for parity verification.
- A `UnitStack` contract, three-side alignment report and participating-level checks.
- Synthetic two-level fixtures with front setbacks and cantilevers.
- Fixed allowed depth sets and deterministic global depth fitting.
- An opt-in flexible-depth toggle with UI-configurable size, depth, envelope and alignment limits.
- Explicit signed envelope exceptions and numerical round-off scope.
- A score-breakdown view model with yield, envelope adherence, flexibility cost and structural terms separated.
- A dependency-free build script that preserves the existing Canvas frontmatter and generates a self-contained React Canvas.
- Feature flags defaulting to off, leaving the current generator, production ranking and old placement method untouched.

This proves the geometry and module boundaries before changing production search. Default-method replacement, production yield integration and old-code removal are explicitly outside this slice.

## 10. Decisions to calibrate before production generation

- Default experimental placement and old-method removal: deferred until the method and scope are chosen.
- Whether the free side is always the front, and how corner or through-units are handled.
- The supplier-approved depth sets, flexible-depth ranges and maximum setback or cantilever magnitudes.
- Numeric defaults for the UI-configurable size, depth and envelope-deviation limits.
- The reference level or common grid used to establish production stacks. The current study derives references from drawn apartments instead.
- The geometric alignment tolerance and partial-height stack-presence/support rules.
- The reference apartment count, yield weight, structural weights and any bonus cap.

These are design and engineering inputs. The scoring penalties are heuristic decision support, not a structural calculation or certification of cantilevers.

## 11. Build and verification

```sh
node scripts/build-canvas.mjs
node --test tests/*.test.mjs
node scripts/build-canvas.mjs --check
```

`npm test` runs the build and modular tests in a normal local checkout. The builder has no package dependency and can also be run directly with Node. The generated Canvas must not be edited independently; change the source modules and rebuild.

The verified slice has 28 modular tests and 225 legacy checks. Legacy parity uses the pushed baseline as the golden reference, byte comparison of the extracted pure generator, and five full JSON layout comparisons without metadata normalization. The earlier four rectangular mismatches were traced to an older fixture that lacked the already-verified `fac`, `u`, `wu` and `dv` metadata; updating the modular regression reference to the pushed baseline resolved them without weakening the full-signature assertions.

A real saved L-60 layout also runs through `analyzeLayoutFlexibility` with feature off, narrow fixed depths and a narrow flexible range. The analysis is read-only, derives 13 stacks from 25 apartments, and reports missing participating levels rather than approving the unresolved top ring. Existing layout feasibility, study failures and score eligibility remain separate.

No esbuild or browser benchmark has run in the sandbox. The UI evidence is static/source-level plus UI-equivalent logic execution. No new real user OBJ was supplied, and no whole-layout L-60 feasibility or structural certification is claimed.