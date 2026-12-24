# Bloklayout: setback stacks and modular architecture

> **Status: design sketch only.** The working generator has not been changed for this proposal. The current single-file Canvas remains the tested baseline. Flexible depths are opt-in. Default placement replacement and old-method removal are deferred.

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

The comparison is between the **same stack on adjacent levels**, not between unrelated walls elsewhere in the building. The initial mode should require the stack to exist on every participating level. Partial-height stacks need a separate presence and support rule later.

The alignment tolerance must be explicit. A possible starting point is 0.05 m for stack-side identity, while supplier module cuts retain their existing exact-module tolerances. This is a design proposal, not a structural standard.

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

The UI should expose:

- Fixed-mode allowed depth sets, and flexible-mode minimum and maximum depths.
- Minimum unit width, depth or area, or an equivalent configurable size tolerance.
- Maximum accepted envelope deviation and depth deviation.
- Envelope-adherence and flexibility-cost weights.

Exact envelope adherence is always preferred when a valid solution exists. An accepted deviation is never free: it reduces the adherence score and adds a visible flexibility cost. A deviation beyond the configured limit remains a hard failure.

The signed geometry of an envelope exception, especially interior shortfall versus outward protrusion, remains part of the deferred placement-method decision. It must not be inferred silently from the flexible-depth toggle.

Door openings may move along an aligned wall only when the access and door-width audits still pass. The wall centerline itself remains aligned.

## 3. Generation flow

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

The current generator already has:

- Feasibility-first ranking, followed by failed-check count and other priorities.
- A soft wall-alignment and repetition score.
- An apartment-count score when an explicit target count is supplied.

It does **not** currently have a per-unit three-side stack audit or a general additional-apartment bonus when no target count is set.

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

- `referenceApartmentCount`: the best hard-valid feature-off result for the same input. If no valid reference exists, disable the yield bonus until a valid baseline is available.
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

The React Canvas runtime still expects one self-contained file. The modular source should therefore be authoritative, with a build script generating the single-file Canvas as a **build artifact**.

Do not make the generated Canvas the place where logic is maintained. Tests should import the source modules directly instead of extracting logic from a large Markdown file.

### 6.2 Proposed source tree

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

### 6.3 Dependency direction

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

### 6.4 Initial module contracts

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

| Phase | Work | Parity gate |
| --- | --- | --- |
| 0. Freeze baseline | Preserve current fixtures, golden layouts and the 225 passing checks | No production behavior change |
| 1. Extract pure core | Move contracts, geometry, envelope handling and pure audits into modules | Same golden outputs; tests import modules directly |
| 2. Extract generation and search | Move typologies, supplier fitting, connectors and deterministic search | Same seeds produce the same layouts and rankings |
| 3. Extract UI and build | Move React rendering and add the single-file Canvas build | Existing Canvas behavior and styling remain intact |
| 4. Add stack audit | Introduce `UnitStack` and the three-side hard audit as opt-in | Feature-off results remain unchanged |
| 5. Add envelope-driven depth fit | Enable front setbacks, cantilevers, fixed depth sets and opt-in flexible depths with UI limits | New synthetic fixtures pass; invalid stacks and out-of-tolerance deviations fail |
| 6. Add scoring and calibrate | Add yield bonus, envelope adherence, flexibility cost, deviation penalties and score breakdown | Hard failures still rank first; adherence and cost are visible |

Do not extract the UI and rewrite the geometry in the same step. Behavior-preserving modularization should land before the new generator mode.

## 8. First test matrix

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

## 9. Recommended first implementation slice

Start with **modular extraction plus the pure vertical-stack audit**, not the full setback generator.

The first vertical slice should contain:

- Direct module tests instead of Canvas logic extraction.
- A `UnitStack` contract and three-side alignment report.
- One synthetic two-level fixture with a front setback and one with a cantilever.
- An allowed depth set of `[5, 6, 7]` for that fixture only.
- An opt-in flexible-depth toggle with UI-configurable size, depth and envelope limits.
- A score-breakdown view model with yield, envelope adherence, flexibility cost and structural terms separated.
- Feature flags defaulting to off, leaving the current generator and old placement method untouched.

This proves the geometry and module boundaries before changing the production search. Default-method replacement and old-code removal are explicitly outside this slice.

## 10. Decisions to calibrate before enabling the mode

- Default experimental placement and old-method removal: deferred until the method and scope are chosen.
- Whether the free side is always the front, and how corner or through-units are handled.
- The supplier-approved depth sets, flexible-depth ranges and maximum setback or cantilever magnitudes.
- Numeric defaults for the UI-configurable size, depth and envelope-deviation limits.
- The reference level or common grid used to establish each stack.
- The geometric alignment tolerance and stack-presence rules.
- The reference apartment count, yield weight, structural weights and any bonus cap.

These are design and engineering inputs. The scoring penalties are heuristic decision support, not a structural calculation or certification of cantilevers.