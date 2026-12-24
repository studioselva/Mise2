import test from "node:test";
import assert from "node:assert/strict";
import {
  ENVELOPE_ROUND_OFF_TOLERANCE_M,
  FLEXIBLE_DEPTH_DEFAULTS,
  SUPPLIER_CORRIDOR_ENVELOPE_ROUND_OFF_TOLERANCE_M,
  evaluateDepthDeviation,
  evaluateEnvelopeDeviation,
  evaluateUnitSize,
  flexDepthCandidates,
  measureEnvelopeDeviation,
  normalizeFlexibleDepthSettings,
} from "../src/model/flexibleDepths.js";

const flexible = (overrides = {}) => normalizeFlexibleDepthSettings({
  enabled: true,
  minDepth: 5,
  maxDepth: 7,
  depthStep: 1,
  allowedDepths: [5, 6, 7],
  minUnitWidth: 3,
  minUnitDepth: 5,
  minUnitArea: 15,
  maxSizeShortfallM: 0.5,
  maxAreaShortfallM2: 3,
  maxEnvelopeDeviationM: 1,
  maxDepthDeviationM: 2,
  ...overrides,
});

test("flexible depths are opt-in and feature-off settings preserve fixed depths", () => {
  const settings = normalizeFlexibleDepthSettings();
  assert.equal(settings.enabled, false);
  assert.equal(FLEXIBLE_DEPTH_DEFAULTS.enabled, false);
  assert.deepEqual(flexDepthCandidates(settings, 6, 5), [6]);
  assert.deepEqual(flexDepthCandidates({ ...settings, allowedDepths: [5, 6] }, 6, 5), [5, 6]);
  assert.equal(evaluateEnvelopeDeviation(measureEnvelopeDeviation(5, 6, -1), settings).ok, false);
  assert.equal(evaluateDepthDeviation(6, settings, null).ok, true);
});

test("UI numeric strings are normalized and invalid ranges fail clearly", () => {
  const settings = normalizeFlexibleDepthSettings({ enabled: true, minDepth: "5", maxDepth: "7", depthStep: "0.5", maxEnvelopeDeviationM: "0.25" });
  assert.equal(settings.minDepth, 5);
  assert.equal(settings.maxDepth, 7);
  assert.equal(settings.depthStep, 0.5);
  assert.equal(settings.maxEnvelopeDeviationM, 0.25);
  assert.throws(() => normalizeFlexibleDepthSettings({ minDepth: 8, maxDepth: 7 }), /Minimum depth/);
  assert.throws(() => normalizeFlexibleDepthSettings({ envelopeException: "sideways" }), /Envelope exception/);
});

test("flexible candidates include an off-step exact envelope depth but stay inside limits", () => {
  const settings = flexible({ depthStep: 1, maxDepthDeviationM: 2 });
  const candidates = flexDepthCandidates(settings, 6, 6.37);
  assert.ok(candidates.includes(6.37));
  assert.ok(candidates.every((depth) => depth >= 5 && depth <= 7));
  assert.equal(evaluateDepthDeviation(6.37, settings, 6).ok, true);
  assert.equal(evaluateDepthDeviation(7, flexible({ allowedDepths: [5], maxDepthDeviationM: 0.5 }), 5).ok, false);
});

test("signed envelope geometry distinguishes interior shortfall from outward protrusion", () => {
  // Rear v=12, outward=-1: front v=7 is inward from envelope v=6;
  // front v=5 is outward beyond envelope v=6.
  const interior = measureEnvelopeDeviation(7, 6, -1);
  const outward = measureEnvelopeDeviation(5, 6, -1);
  assert.equal(interior.kind, "interior");
  assert.equal(interior.signedM, -1);
  assert.equal(outward.kind, "outward");
  assert.equal(outward.signedM, 1);
  assert.equal(evaluateEnvelopeDeviation(interior, flexible({ envelopeException: "interior" })).ok, true);
  assert.equal(evaluateEnvelopeDeviation(interior, flexible({ envelopeException: "outward" })).ok, false);
  assert.equal(evaluateEnvelopeDeviation(outward, flexible({ envelopeException: "outward" })).ok, true);
  assert.equal(evaluateEnvelopeDeviation(outward, flexible({ envelopeException: "contained" })).ok, false);
  assert.equal(evaluateEnvelopeDeviation(outward, flexible({ envelopeException: "both", maxEnvelopeDeviationM: 0.5 })).ok, false);
});

test("numerical envelope tolerance is scoped and never waives a real 1 mm gap", () => {
  const off = normalizeFlexibleDepthSettings({ enabled: false });
  const importRoundoff = measureEnvelopeDeviation(0, 0.0000473606, -1);
  assert.equal(importRoundoff.kind, "outward");
  assert.equal(evaluateEnvelopeDeviation(importRoundoff, off).ok, false);
  assert.equal(evaluateEnvelopeDeviation(importRoundoff, off, SUPPLIER_CORRIDOR_ENVELOPE_ROUND_OFF_TOLERANCE_M).ok, true);
  assert.equal(SUPPLIER_CORRIDOR_ENVELOPE_ROUND_OFF_TOLERANCE_M, 0.0001);
  assert.equal(ENVELOPE_ROUND_OFF_TOLERANCE_M, 0.000001);
  const standardRoundoff = measureEnvelopeDeviation(0, 0.0000005, -1);
  assert.equal(standardRoundoff.kind, "aligned");
  assert.equal(evaluateEnvelopeDeviation(standardRoundoff, off).ok, true);
  const realGap = measureEnvelopeDeviation(0, 0.001, -1, SUPPLIER_CORRIDOR_ENVELOPE_ROUND_OFF_TOLERANCE_M);
  assert.equal(realGap.kind, "outward");
  assert.equal(evaluateEnvelopeDeviation(realGap, off, SUPPLIER_CORRIDOR_ENVELOPE_ROUND_OFF_TOLERANCE_M).ok, false);
});

test("small units are accepted only inside configured size and area limits", () => {
  const settings = flexible({ minUnitWidth: 3, minUnitDepth: 5, minUnitArea: 16, maxSizeShortfallM: 0.5, maxAreaShortfallM2: 4 });
  const accepted = evaluateUnitSize({ width: 2.8, depth: 4.8, area: 13.44 }, settings);
  assert.equal(accepted.ok, true);
  assert.equal(accepted.acceptedDeviation, true);
  assert.ok(accepted.smallUnitShortfallRatio > 0);
  const rejected = evaluateUnitSize({ width: 2, depth: 4, area: 8 }, settings);
  assert.equal(rejected.ok, false);
  assert.equal(evaluateUnitSize({ width: 2, depth: 4, area: 8 }, normalizeFlexibleDepthSettings()).ok, true);
});
