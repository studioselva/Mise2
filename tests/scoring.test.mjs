import test from "node:test";
import assert from "node:assert/strict";
import { normalizeFlexibleDepthSettings } from "../src/model/flexibleDepths.js";
import { aggregateFlexibilityMetrics, rankFlexibleLayouts, scoreFlexibility } from "../src/scoring/flexibility.js";

const weights = (overrides = {}) => ({
  yield: 6,
  frontDeviation: 2,
  depthChange: 3,
  cantilever: 4,
  adherence: 0,
  envelopeDeviation: 0,
  sizeShortfall: 0,
  depthDeviation: 0,
  ...overrides,
});

const scoringSettings = (overrides = {}) => normalizeFlexibleDepthSettings({ enabled: true, weights: weights(), ...overrides });

test("feature-off scoring is exactly the existing base minus existing penalties", () => {
  const result = scoreFlexibility({
    baseWeightedScore: 70,
    apartmentCount: 100,
    referenceApartmentCount: 0,
    stackFits: [{ ok: false, metrics: { totalFrontDeviationM: 99, depthChangingStackCount: 99, cantileveredStackCount: 99 } }],
    settings: normalizeFlexibleDepthSettings(),
    escapePenalty: 5,
    stairLoadPenalty: 2,
  });
  assert.equal(result.enabled, false);
  assert.equal(result.totalScore, 63);
  assert.equal(result.adjustment, 0);
  assert.equal(result.yieldBonus, 0);
  assert.equal(result.structuralPenalty, 0);
  assert.equal(result.hardFailures, 0);
  assert.equal(result.rankingEligible, true);
  assert.equal(result.terms.frontDeviationPenalty, 0);
  assert.equal(result.terms.escapePenalty, 5);
});

test("illustrative yield reward outweighs structural penalty by eight points", () => {
  const result = scoreFlexibility({
    baseWeightedScore: 70,
    apartmentCount: 4,
    referenceApartmentCount: 0,
    stackFits: [{ ok: true, metrics: {
      totalFrontDeviationM: 3,
      depthChangingStackCount: 2,
      cantileveredStackCount: 1,
      acceptedEnvelopeDeviationM: 0,
      flexibleDepthDeviationM: 0,
      smallUnitShortfallRatio: 0,
    } }],
    settings: scoringSettings(),
  });
  assert.equal(result.yieldBonus, 24);
  assert.equal(result.structuralPenalty, 16);
  assert.equal(result.adjustment, 8);
  assert.equal(result.totalScore, 78);
});

test("exact adherence scores best and accepted deviations add visible cost", () => {
  const settings = scoringSettings({ maxEnvelopeDeviationM: 0.5, weights: weights({ adherence: 2, envelopeDeviation: 4, sizeShortfall: 3, depthDeviation: 5 }) });
  const exact = scoreFlexibility({ baseWeightedScore: 70, apartmentCount: 1, referenceApartmentCount: 1, stackFits: [], settings });
  const deviating = scoreFlexibility({ baseWeightedScore: 70, apartmentCount: 1, referenceApartmentCount: 1, stackFits: [{ ok: true, metrics: {
    acceptedEnvelopeDeviationM: 0.25,
    flexibleDepthDeviationM: 0.2,
    smallUnitShortfallRatio: 0.1,
    totalFrontDeviationM: 0,
    depthChangingStackCount: 0,
    cantileveredStackCount: 0,
  } }], settings });
  assert.equal(exact.envelopeAdherenceScore, 1);
  assert.equal(deviating.envelopeAdherenceScore, 0.5);
  assert.equal(deviating.adherenceBonus, 1);
  assert.ok(deviating.flexibilityCost > 0);
  assert.ok(deviating.totalScore < exact.totalScore);
  assert.equal(aggregateFlexibilityMetrics([{ ok: true, metrics: { acceptedEnvelopeDeviationM: 0.25 } }]).acceptedEnvelopeDeviationM, 0.25);
});

test("yield is disabled without a reference or with a hard failure", () => {
  const noReference = scoreFlexibility({ baseWeightedScore: 50, apartmentCount: 20, stackFits: [], settings: scoringSettings() });
  assert.equal(noReference.yieldBonusEnabled, false);
  assert.equal(noReference.yieldBonus, 0);
  const failed = scoreFlexibility({ baseWeightedScore: 50, apartmentCount: 20, referenceApartmentCount: 0, hardFailures: 1, stackFits: [], settings: scoringSettings() });
  assert.equal(failed.yieldBonusEnabled, false);
  assert.equal(failed.yieldBonus, 0);
  assert.equal(failed.rankingEligible, false);
});

test("feasibility and failed checks rank before flexibility score", () => {
  const settings = scoringSettings();
  const candidates = [
    { layout: { feasible: false, seed: 1, aptCount: 100, evaluation: { weightedScore: 0, escapePenalty: 0, stairLoadPenalty: 0 } }, failedChecks: 1, referenceApartmentCount: 0, settings },
    { layout: { feasible: true, seed: 2, aptCount: 1, evaluation: { weightedScore: 50, escapePenalty: 0, stairLoadPenalty: 0 } }, failedChecks: 0, referenceApartmentCount: 1, settings },
    { layout: { feasible: true, seed: 3, aptCount: 3, evaluation: { weightedScore: 50, escapePenalty: 0, stairLoadPenalty: 0 } }, failedChecks: 0, referenceApartmentCount: 1, settings },
  ];
  const ranked = rankFlexibleLayouts(candidates, { settings });
  assert.equal(ranked[0].layout.seed, 3);
  assert.equal(ranked[1].layout.seed, 2);
  assert.equal(ranked[2].layout.seed, 1);
  assert.equal(ranked[2].flexibility.yieldBonus, 0);
});

test("invalid stack fits cannot be scored as hard-valid", () => {
  const result = scoreFlexibility({ baseWeightedScore: 100, apartmentCount: 10, referenceApartmentCount: 0, stackFits: [{ ok: false, metrics: {} }], settings: scoringSettings() });
  assert.equal(result.hardFailures, 1);
  assert.equal(result.rankingEligible, false);
  assert.equal(result.yieldBonus, 0);
});
