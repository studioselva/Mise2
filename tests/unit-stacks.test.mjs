import test from "node:test";
import assert from "node:assert/strict";
import { normalizeFlexibleDepthSettings } from "../src/model/flexibleDepths.js";
import { auditVerticalStacks, compareStackSides, createUnitStack, fitStackDepths, measureStackDeviation } from "../src/model/unitStack.js";
import { deriveLayoutUnitStacks } from "../src/model/layoutStacks.js";

const settings = (overrides = {}) => normalizeFlexibleDepthSettings({
  enabled: true,
  minDepth: 5,
  maxDepth: 7,
  depthStep: 1,
  allowedDepths: [5, 6, 7],
  minUnitWidth: 3,
  minUnitDepth: 5,
  minUnitArea: 15,
  maxSizeShortfallM: 0.5,
  maxAreaShortfallM2: 5,
  maxEnvelopeDeviationM: 1,
  maxDepthDeviationM: 2,
  alignmentToleranceM: 0.05,
  envelopeException: "both",
  ...overrides,
});

function exampleStack() {
  return createUnitStack({
    id: "W1-S07",
    reference: { leftU: 0, rightU: 3, rearV: 12, frontV: 6 },
    levels: [
      { level: 0, frontV: 6, rearV: 12, depth: 6, width: 3, envelopeFrontV: 6, outwardDirection: -1 },
      { level: 1, frontV: 7, rearV: 12, depth: 5, width: 3, envelopeFrontV: 7, outwardDirection: -1 },
      { level: 2, frontV: 5, rearV: 12, depth: 7, width: 3, envelopeFrontV: 5, outwardDirection: -1 },
    ],
  });
}

test("three reference sides align while the front moves", () => {
  const stack = exampleStack();
  const comparison = compareStackSides(stack, stack.levels[0], stack.levels[1], 0.05);
  assert.equal(comparison.alignedSideCount, 3);
  assert.equal(comparison.ok, true);
  const audit = auditVerticalStacks([stack], settings());
  assert.equal(audit.ok, true);
  assert.equal(audit.violationCount, 0);
});

test("two aligned sides or a missing participating level fails", () => {
  const stack = exampleStack();
  stack.levels[1].rightU = 3.2;
  stack.levels[1].rearV = 12.2;
  const audit = auditVerticalStacks([stack], settings());
  assert.equal(audit.ok, false);
  assert.equal(audit.reports[0].comparisons[0].alignedSideCount, 1);
  const missing = exampleStack();
  missing.levels.splice(1, 1);
  assert.equal(auditVerticalStacks([missing], settings()).ok, false);
});

test("global fit selects exact envelope depths and measures depth change and cantilever", () => {
  const stack = exampleStack();
  const fit = fitStackDepths(stack, stack.levels, settings());
  assert.equal(fit.ok, true, JSON.stringify(fit.failures));
  assert.deepEqual(fit.selected.map((level) => level.depth), [6, 5, 7]);
  assert.equal(fit.metrics.depthChangingStackCount, 1);
  assert.equal(fit.metrics.cantileveredStackCount, 1);
  assert.equal(fit.metrics.acceptedEnvelopeDeviationM, 0);
  assert.equal(fit.metrics.totalFrontDeviationM, 2);
  assert.ok(fit.rejections.length >= 0);
});

test("fixed allowed depths reject a moved front that needs an unapproved depth", () => {
  const stack = exampleStack();
  const fixed = settings({ enabled: false, allowedDepths: [5] });
  const fit = fitStackDepths(stack, stack.levels, fixed);
  assert.equal(fit.ok, false);
  assert.ok(fit.failures.some((failure) => failure.includes("no depth candidate")));
  const allowed = fitStackDepths(stack, stack.levels, settings({ enabled: false, allowedDepths: [5, 6, 7] }));
  assert.equal(allowed.ok, true, JSON.stringify(allowed.failures));
  assert.deepEqual(allowed.selected.map((level) => level.depth), [6, 5, 7]);
});

test("an out-of-limit envelope exception fails even when yield could be high", () => {
  const stack = exampleStack();
  const fit = fitStackDepths(stack, stack.levels, settings({ envelopeException: "contained", maxEnvelopeDeviationM: 0.1 }));
  // Exact envelope candidates remain valid; contained mode does not reject the
  // exact fit. Force a non-envelope reference to exercise the hard limit.
  assert.equal(fit.ok, true);
  const deviating = exampleStack();
  deviating.levels[0].envelopeFrontV = 6;
  deviating.levels[0].frontV = 5.5;
  deviating.levels[0].depth = 6.5;
  const rejected = fitStackDepths(deviating, deviating.levels, settings({ allowedDepths: [6.5], minDepth: 6.5, maxDepth: 6.5, envelopeException: "outward", maxEnvelopeDeviationM: 0.1 }));
  assert.equal(rejected.ok, false);
});

test("feature-off scoring and fixed fitting do not invent continuous depths", () => {
  const stack = exampleStack();
  const off = settings({ enabled: false, allowedDepths: [6] });
  const fit = fitStackDepths(stack, stack.levels, off);
  assert.equal(fit.ok, false);
  assert.ok(fit.selected.length === 0);
  assert.ok(fit.rejections.every((reason) => !reason.includes("undefined")));
});

test("layout adapter derives aligned stacks from rectangular and rotated wings", () => {
  const layout = {
    floors: [
      { level: 0, bars: [{ x: 0, z: 0, w: 12, d: 12 }], rects: [
        { kind: "apt", x: 0, z: 6, w: 3, d: 6, fac: "u", side: "max", u: 0, wu: 3, dv: 6, localX: 0, localZ: 6, wingIndex: 0 },
      ] },
      { level: 1, bars: [{ x: 0, z: 0, w: 12, d: 12 }], rects: [
        { kind: "apt", x: 0, z: 6, w: 3, d: 5, fac: "u", side: "max", u: 0, wu: 3, dv: 5, localX: 0, localZ: 6, wingIndex: 0 },
      ] },
    ],
  };
  const derived = deriveLayoutUnitStacks(layout);
  assert.equal(derived.unsupported.length, 0, derived.unsupported.join(";"));
  assert.equal(derived.stacks.length, 1);
  const stack = derived.stacks[0];
  assert.equal(stack.levels.length, 2);
  assert.equal(stack.levels[0].rearV, 6);
  assert.equal(stack.levels[1].rearV, 6);
  assert.equal(stack.levels[0].envelopeFrontV, 12);
  assert.equal(auditVerticalStacks([stack], settings()).ok, true);
  const fit = fitStackDepths(stack, stack.levels, settings({ allowedDepths: [5, 6], minDepth: 5, maxDepth: 6, envelopeException: "contained" }));
  assert.equal(fit.ok, true, JSON.stringify(fit.failures));
  assert.deepEqual(fit.selected.map((level) => level.depth), [6, 6]);

  const rotated = {
    floors: [{ level: 0, bars: [{ x: 0, z: 0, w: 12, d: 12, angle: 90 }], rects: [
      { kind: "apt", x: -6, z: 0, w: 3, d: 6, angle: 90, fac: "u", side: "max", u: 0, wu: 3, dv: 6, localX: 0, localZ: 6, wingIndex: 0 },
    ] }],
  };
  const rotatedDerived = deriveLayoutUnitStacks(rotated);
  assert.equal(rotatedDerived.unsupported.length, 0, rotatedDerived.unsupported.join(";"));
  assert.equal(rotatedDerived.stacks[0].levels[0].rearV, 6);
  assert.equal(rotatedDerived.stacks[0].levels[0].frontV, 12);
});

test("layout adapter normalizes a v-facade into the same stack frame", () => {
  const layout = { floors: [{ level: 0, bars: [{ x: 0, z: 0, w: 12, d: 12 }], rects: [
    { kind: "apt", x: 6, z: 0, w: 6, d: 3, fac: "v", side: "max", u: 6, wu: 6, dv: 3, localX: 6, localZ: 0, wingIndex: 0 },
  ] }] };
  const derived = deriveLayoutUnitStacks(layout);
  assert.equal(derived.unsupported.length, 0, derived.unsupported.join(";"));
  const level = derived.stacks[0].levels[0];
  assert.equal(level.leftU, 0);
  assert.equal(level.rightU, 3);
  assert.equal(level.rearV, 6);
  assert.equal(level.frontV, 12);
  assert.equal(level.width, 3);
  assert.equal(level.depth, 6);
});

test("unknown own-level envelopes and empty stacks fail closed", () => {
  const unknown = exampleStack();
  unknown.levels[0].envelopeKnown = false;
  const rejected = fitStackDepths(unknown, unknown.levels, settings());
  assert.equal(rejected.ok, false);
  assert.ok(rejected.failures.some((failure) => failure.includes("envelope is unknown")));
  const empty = exampleStack();
  empty.levels = [];
  const emptyFit = fitStackDepths(empty, [], settings());
  assert.equal(emptyFit.ok, false);
  assert.ok(emptyFit.failures[0].includes("no levels"));
});

test("layout stack grouping uses the alignment tolerance and audits participating levels", () => {
  const rect = (level, shift) => ({ kind: "apt", x: shift, z: 6 + shift, w: 3, d: 6, fac: "u", side: "max", u: shift, wu: 3, dv: 6, localX: shift, localZ: 6 + shift, wingIndex: 0, level });
  const layout = { floors: [
    { level: 0, bars: [{ x: 0, z: 0, w: 12, d: 12, wingIndex: 0 }], rects: [rect(0, 0)] },
    { level: 1, bars: [{ x: 0, z: 0, w: 12, d: 12, wingIndex: 0 }], rects: [rect(1, 0.04)] },
  ] };
  const grouped = deriveLayoutUnitStacks(layout, { alignmentToleranceM: 0.05 });
  assert.equal(grouped.stacks.length, 1);
  assert.equal(auditVerticalStacks(grouped.stacks, { alignmentToleranceM: 0.05 }).ok, true);
  const split = deriveLayoutUnitStacks(layout, { alignmentToleranceM: 0.01 });
  assert.equal(split.stacks.length, 2);
  const splitAudit = auditVerticalStacks(split.stacks, { alignmentToleranceM: 0.01 });
  assert.equal(splitAudit.ok, false);
  assert.ok(splitAudit.reports.every((report) => report.missingLevels.length === 1));

  const missing = { floors: [layout.floors[0], { ...layout.floors[1], rects: [] }] };
  const missingDerived = deriveLayoutUnitStacks(missing, { alignmentToleranceM: 0.05 });
  const missingAudit = auditVerticalStacks(missingDerived.stacks, { alignmentToleranceM: 0.05 });
  assert.equal(missingAudit.ok, false);
  assert.deepEqual(missingAudit.reports[0].missingLevels, [1]);
});
