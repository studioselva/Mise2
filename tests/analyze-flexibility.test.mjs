import test from "node:test";
import assert from "node:assert/strict";
import { normalizeFlexibleDepthSettings } from "../src/model/flexibleDepths.js";
import { analyzeLayoutFlexibility } from "../src/model/analyzeFlexibility.js";

function setbackLayout() {
  const apartment = (level, depth) => ({
    kind: "apt", x: 0, z: 6, w: 3, d: depth, fac: "u", side: "max",
    u: 0, wu: 3, dv: depth, localX: 0, localZ: 6, wingIndex: 0, level,
  });
  return {
    feasible: true,
    aptCount: 2,
    checks: [{ label: "Existing hard check", ok: true, detail: "pass" }],
    evaluation: { weightedScore: 70, escapePenalty: 5, stairLoadPenalty: 2 },
    floors: [
      { level: 0, bars: [{ x: 0, z: 0, w: 12, d: 12, wingIndex: 0 }], rects: [apartment(0, 6)] },
      { level: 1, bars: [{ x: 0, z: 0, w: 12, d: 11, wingIndex: 0 }], rects: [apartment(1, 5)] },
    ],
  };
}

const settings = (overrides = {}) => normalizeFlexibleDepthSettings({
  enabled: true,
  minDepth: 5,
  maxDepth: 6,
  depthStep: 1,
  allowedDepths: [5, 6],
  minUnitWidth: 3,
  minUnitDepth: 5,
  minUnitArea: 15,
  maxEnvelopeDeviationM: 0.5,
  maxDepthDeviationM: 1,
  envelopeException: "contained",
  ...overrides,
});

test("read-only analysis fits exact own-level setback depths and exposes score terms", () => {
  const layout = setbackLayout();
  const before = JSON.stringify(layout);
  const result = analyzeLayoutFlexibility(layout, settings());
  assert.equal(result.studyOnly, true);
  assert.equal(result.studyOk, true, result.studyFailures.join(";"));
  assert.equal(result.stackFits.length, 1);
  assert.deepEqual(result.stackFits[0].selected.map((level) => level.depth), [6, 5]);
  assert.equal(result.score.metrics.depthChangingStackCount, 1);
  assert.equal(result.score.metrics.totalFrontDeviationM, 1);
  assert.equal(result.score.yieldBonus, 0);
  assert.equal(result.score.baseAfterExistingPenalties, 63);
  assert.equal(result.score.terms.frontDeviationPenalty, 2);
  assert.equal(result.score.terms.depthVariationPenalty, 3);
  assert.equal(JSON.stringify(layout), before);
});

test("feature-off analysis preserves the legacy score even when new stack fits fail", () => {
  const layout = setbackLayout();
  layout.floors[1].bars[0].d = 10;
  const result = analyzeLayoutFlexibility(layout, settings({ enabled: false, allowedDepths: [6] }));
  assert.equal(result.studyOk, false);
  assert.equal(result.score.enabled, false);
  assert.equal(result.score.totalScore, 63);
  assert.equal(result.score.adjustment, 0);
  assert.equal(result.score.hardFailures, 0);
});

test("analysis scopes Supplier import round-off and rejects a real 1 mm gap", () => {
  const supplier = setbackLayout();
  Object.assign(supplier, { typology: "corridor", modular: true, layoutSystem: "supplier" });
  supplier.floors.forEach((floor) => { floor.bars[0].d += 0.0000473606; });
  const scoped = analyzeLayoutFlexibility(supplier, settings());
  assert.equal(scoped.envelopeToleranceM, 0.0001);
  assert.equal(scoped.studyOk, true, scoped.studyFailures.join(";"));
  const scopedOff = analyzeLayoutFlexibility(supplier, settings({ enabled: false }));
  assert.equal(scopedOff.studyOk, true, scopedOff.studyFailures.join(";"));
  assert.equal(scopedOff.score.totalScore, 63);
  assert.equal(scopedOff.score.hardFailures, 0);

  const standard = setbackLayout();
  Object.assign(standard, { typology: "rowhouses", modular: false, layoutSystem: "free" });
  standard.floors.forEach((floor) => { floor.bars[0].d += 0.0000473606; });
  const strict = analyzeLayoutFlexibility(standard, settings());
  assert.equal(strict.envelopeToleranceM, 0.000001);
  assert.equal(strict.studyOk, false);

  const realGap = setbackLayout();
  Object.assign(realGap, { typology: "corridor", modular: true, layoutSystem: "supplier" });
  realGap.floors.forEach((floor) => { floor.bars[0].d += 0.001; });
  const rejected = analyzeLayoutFlexibility(realGap, settings());
  assert.equal(rejected.envelopeToleranceM, 0.0001);
  assert.equal(rejected.studyOk, false);
});

test("existing hard failures disable yield even with a lower reference count", () => {
  const layout = setbackLayout();
  layout.feasible = false;
  layout.checks = [{ label: "Existing hard check", ok: false, detail: "failed" }];
  const result = analyzeLayoutFlexibility(layout, { ...settings(), referenceApartmentCount: 0 });
  assert.equal(result.existingHardFailures, 1);
  assert.equal(result.score.hardFailures, 1);
  assert.equal(result.score.yieldBonusEnabled, false);
  assert.equal(result.score.yieldBonus, 0);
  assert.equal(result.score.rankingEligible, false);
});
