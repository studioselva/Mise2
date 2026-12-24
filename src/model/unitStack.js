import {
  evaluateDepthDeviation,
  evaluateEnvelopeDeviation,
  evaluateUnitSize,
  ENVELOPE_ROUND_OFF_TOLERANCE_M,
  flexDepthCandidates,
  measureEnvelopeDeviation,
  normalizeFlexibleDepthSettings,
} from "./flexibleDepths.js";

const US_EPSILON = 1e-9;
const US_MAX_STATES = 50000;

function usFinite(value, fallback = null) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function usRound(value) {
  return Number(Number(value).toFixed(6));
}

function usLevelNumber(level, index = 0) {
  return usFinite(level?.level, usFinite(level?.levelIndex, usFinite(level, index)));
}

export function createUnitStack({ id, freeSide = "front", reference = {}, levels = [], requiredLevels = null } = {}) {
  if (!id) throw new Error("A unit stack needs an id.");
  if (!Array.isArray(levels) || !levels.length) throw new Error(`Stack ${id} needs at least one level.`);
  const leftU = usFinite(reference.leftU);
  const rightU = usFinite(reference.rightU);
  const rearV = usFinite(reference.rearV);
  if (leftU === null || rightU === null || rearV === null || rightU <= leftU) {
    throw new Error(`Stack ${id} needs ordered leftU, rightU and a finite rearV reference.`);
  }
  const participatingLevels = Array.isArray(requiredLevels) && requiredLevels.length
    ? [...new Set(requiredLevels.map((level, index) => usLevelNumber(level, index)).filter((level) => level !== null))].sort((a, b) => a - b)
    : null;
  return {
    id: String(id),
    freeSide: String(freeSide),
    reference: { leftU, rightU, rearV, frontV: usFinite(reference.frontV) },
    levels: levels.map((level, index) => ({ ...level, level: usLevelNumber(level, index) })),
    requiredLevels: participatingLevels,
  };
}

function usSideValues(stack, level) {
  return {
    leftU: usFinite(level?.leftU, stack.reference.leftU),
    rightU: usFinite(level?.rightU, stack.reference.rightU),
    rearV: usFinite(level?.rearV, stack.reference.rearV),
  };
}

export function compareStackSides(stack, lowerLevel, upperLevel, toleranceM = 0.05) {
  const lower = usSideValues(stack, lowerLevel);
  const upper = usSideValues(stack, upperLevel);
  const tolerance = Math.max(0, usFinite(toleranceM, 0.05));
  const sides = ["leftU", "rightU", "rearV"].map((side) => ({
    side,
    lower: lower[side],
    upper: upper[side],
    deltaM: Math.abs(lower[side] - upper[side]),
    aligned: Math.abs(lower[side] - upper[side]) <= tolerance + US_EPSILON,
  }));
  return { sides, alignedSideCount: sides.filter((side) => side.aligned).length, ok: sides.every((side) => side.aligned) };
}

export function auditVerticalStacks(stacks, options = {}) {
  const toleranceM = Math.max(0, usFinite(options.alignmentToleranceM ?? options.toleranceM, 0.05));
  const requireEveryLevel = options.requireEveryLevel !== false;
  const reports = (Array.isArray(stacks) ? stacks : []).map((stack) => {
    const levels = [...(stack.levels || [])].sort((a, b) => usLevelNumber(a) - usLevelNumber(b));
    const comparisons = [];
    for (let index = 1; index < levels.length; index += 1) {
      const lower = levels[index - 1];
      const upper = levels[index];
      const comparison = compareStackSides(stack, lower, upper, toleranceM);
      comparisons.push({
        lowerLevel: usLevelNumber(lower, index - 1), upperLevel: usLevelNumber(upper, index),
        ...comparison,
        ok: comparison.alignedSideCount >= 3,
      });
    }
    const missingLevels = [];
    const requiredLevels = options.requiredLevels ?? stack.requiredLevels;
    const explicitLevels = Array.isArray(requiredLevels) && requiredLevels.length
      ? [...new Set(requiredLevels.map((level, index) => usLevelNumber(level, index)).filter((level) => level !== null))].sort((a, b) => a - b)
      : null;
    if (requireEveryLevel && (levels.length > 1 || explicitLevels)) {
      const first = usLevelNumber(levels[0], 0);
      const last = usLevelNumber(levels[levels.length - 1], levels.length - 1);
      const present = new Set(levels.map((level, index) => usLevelNumber(level, index)));
      if (explicitLevels) {
        for (const level of explicitLevels) if (!present.has(level)) missingLevels.push(level);
      } else {
        for (let level = first; level <= last; level += 1) if (!present.has(level)) missingLevels.push(level);
      }
    }
    const failedComparisons = comparisons.filter((comparison) => !comparison.ok);
    const ok = failedComparisons.length === 0 && missingLevels.length === 0;
    return {
      id: stack.id, ok, levels: levels.length, comparisons, missingLevels,
      alignedSideCount: comparisons.length ? Math.min(...comparisons.map((comparison) => comparison.alignedSideCount)) : 3,
      failureReasons: [
        ...failedComparisons.map((comparison) => `L${comparison.lowerLevel}/L${comparison.upperLevel}: only ${comparison.alignedSideCount} aligned sides`),
        ...missingLevels.map((level) => `L${level}: stack is missing on a participating level`),
      ],
    };
  });
  return {
    ok: reports.every((report) => report.ok),
    stackCount: reports.length,
    violationCount: reports.filter((report) => !report.ok).length,
    toleranceM,
    reports,
  };
}

export function measureStackDeviation(stack, selectedLevels = stack.levels, referenceFrontV = null) {
  const levels = [...(selectedLevels || [])].sort((a, b) => usLevelNumber(a) - usLevelNumber(b));
  const referenceFront = usFinite(referenceFrontV, usFinite(stack.reference?.frontV, usFinite(levels[0]?.frontV, 0)));
  let totalFrontDeviationM = 0;
  let acceptedEnvelopeDeviationM = 0;
  let flexibleDepthDeviationM = 0;
  let smallUnitShortfallRatio = 0;
  let cantileverTransitions = 0;
  const depths = [];
  for (let index = 0; index < levels.length; index += 1) {
    const level = levels[index];
    const frontV = usFinite(level.frontV, 0);
    const depth = usFinite(level.depth, 0);
    depths.push(depth);
    totalFrontDeviationM += Math.abs(frontV - referenceFront);
    acceptedEnvelopeDeviationM += usFinite(level.envelope?.costM, 0);
    flexibleDepthDeviationM += usFinite(level.depthAudit?.costM, 0);
    smallUnitShortfallRatio = Math.max(smallUnitShortfallRatio, usFinite(level.size?.smallUnitShortfallRatio, 0));
    if (index > 0) {
      const previous = levels[index - 1];
      const direction = usFinite(level.outwardDirection, -1) < 0 ? -1 : 1;
      const outwardMovement = (frontV - usFinite(previous.frontV, frontV)) * direction;
      if (outwardMovement > usFinite(level.alignmentToleranceM, 0.05) + US_EPSILON) cantileverTransitions += 1;
    }
  }
  const depthChanging = depths.some((depth) => Math.abs(depth - depths[0]) > 0.000001);
  return {
    totalFrontDeviationM,
    acceptedEnvelopeDeviationM,
    flexibleDepthDeviationM,
    smallUnitShortfallRatio,
    depthChangingStackCount: depthChanging ? 1 : 0,
    cantileveredStackCount: cantileverTransitions > 0 ? 1 : 0,
    cantileverTransitions,
    depths,
    referenceFrontV: referenceFront,
  };
}

function usCandidateComparator(a, b) {
  return a.metrics.acceptedEnvelopeDeviationM - b.metrics.acceptedEnvelopeDeviationM ||
    a.metrics.totalFrontDeviationM - b.metrics.totalFrontDeviationM ||
    a.metrics.flexibleDepthDeviationM - b.metrics.flexibleDepthDeviationM ||
    a.metrics.cantileverTransitions - b.metrics.cantileverTransitions ||
    a.metrics.smallUnitShortfallRatio - b.metrics.smallUnitShortfallRatio ||
    a.pathKey.localeCompare(b.pathKey);
}

function usPathMetrics(path, stack, referenceFrontV = null) {
  const referenceFront = usFinite(referenceFrontV, usFinite(stack.reference?.frontV, usFinite(path[0]?.frontV, 0)));
  return measureStackDeviation(stack, path, referenceFront);
}

// Fit every level together. The DP state retains the first depth, previous
// depth and whether depth has changed, so future transitions cannot invalidate
// the global choice. All candidates have already passed their hard limits.
export function fitStackDepths(stack, envelopeLevels = stack.levels, input = {}) {
  const settings = input && input.weights ? input : normalizeFlexibleDepthSettings(input);
  const envelopeToleranceM = Math.max(0, usFinite(input.envelopeToleranceM, ENVELOPE_ROUND_OFF_TOLERANCE_M));
  const sourceLevels = [...(stack.levels || [])].sort((a, b) => usLevelNumber(a) - usLevelNumber(b));
  if (!sourceLevels.length) {
    return { ok: false, mode: settings.enabled ? "flexible" : "fixed", stackId: stack.id, failures: [`Stack ${stack.id} has no levels to fit.`], rejections: [], selected: [], metrics: null };
  }
  const envelopes = new Map((Array.isArray(envelopeLevels) ? envelopeLevels : []).map((level, index) => [usLevelNumber(level, index), level]));
  const levels = sourceLevels.map((level, index) => ({ ...level, ...(envelopes.get(usLevelNumber(level, index)) || {}) }));
  const referenceFront = usFinite(stack.reference?.frontV, usFinite(levels[0]?.frontV, 0));
  const candidateLevels = [];
  const failures = [];
  const rejections = [];

  for (let index = 0; index < levels.length; index += 1) {
    const level = levels[index];
    const levelNumber = usLevelNumber(level, index);
    if (level.envelopeKnown === false) {
      failures.push(`L${levelNumber}: the own-level source envelope is unknown; no exact or excepted front can be approved.`);
      candidateLevels.push([]);
      continue;
    }
    const rearV = usFinite(level.rearV, stack.reference.rearV);
    const outwardDirection = usFinite(level.outwardDirection, -1) < 0 ? -1 : 1;
    const envelopeFrontV = usFinite(level.envelopeFrontV, usFinite(level.frontV, rearV));
    const currentDepth = usFinite(level.depth, Math.abs(usFinite(level.frontV, rearV) - rearV));
    const envelopeDepth = (envelopeFrontV - rearV) * outwardDirection;
    const depths = flexDepthCandidates(settings, currentDepth, envelopeDepth);
    const candidates = [];
    for (const depth of depths) {
      const frontV = rearV + outwardDirection * depth;
      const width = usFinite(level.width, usFinite(level.wu, stack.reference.rightU - stack.reference.leftU));
      const area = width * depth;
      const measured = measureEnvelopeDeviation(frontV, envelopeFrontV, outwardDirection, envelopeToleranceM);
      const envelope = evaluateEnvelopeDeviation(measured, settings, envelopeToleranceM);
      const depthAudit = evaluateDepthDeviation(depth, settings, currentDepth);
      const size = evaluateUnitSize({ width, depth, area }, settings);
      if (!envelope.ok || !depthAudit.ok || !size.ok) {
        rejections.push(`L${levelNumber} depth ${depth.toFixed(3)} m: ${[envelope.reason, depthAudit.reason, size.reason].filter((reason) => reason && !/Exact envelope|Allowed fixed|within the configured|meets configured|legacy size/.test(reason)).join(" ")}`);
        continue;
      }
      candidates.push({
        ...level, level: levelNumber, rearV, frontV, depth, width, area, outwardDirection,
        envelopeFrontV, envelope, depthAudit, size, alignmentToleranceM: settings.alignmentToleranceM,
      });
    }
    if (!candidates.length) failures.push(`L${levelNumber}: no depth candidate passes the active hard limits.`);
    candidateLevels.push(candidates);
  }

  if (failures.length && candidateLevels.some((candidates) => !candidates.length)) {
    return { ok: false, mode: settings.enabled ? "flexible" : "fixed", stackId: stack.id, failures: [...new Set(failures)], rejections: [...new Set(rejections)], selected: [], metrics: null };
  }

  let states = new Map();
  candidateLevels[0].forEach((candidate, index) => {
    const path = [candidate];
    const metrics = usPathMetrics(path, stack, referenceFront);
    const key = `${candidate.depth}|${candidate.depth}|0`;
    states.set(key, { path, pathKey: String(index).padStart(4, "0"), metrics, firstDepth: candidate.depth, previousDepth: candidate.depth, changed: false });
  });

  for (let levelIndex = 1; levelIndex < candidateLevels.length; levelIndex += 1) {
    const next = new Map();
    for (const state of states.values()) {
      for (let candidateIndex = 0; candidateIndex < candidateLevels[levelIndex].length; candidateIndex += 1) {
        const candidate = candidateLevels[levelIndex][candidateIndex];
        const path = [...state.path, candidate];
        const changed = state.changed || Math.abs(candidate.depth - state.firstDepth) > 0.000001;
        const key = `${state.firstDepth}|${candidate.depth}|${changed ? 1 : 0}`;
        const metrics = usPathMetrics(path, stack, referenceFront);
        const proposal = {
          path, metrics, firstDepth: state.firstDepth, previousDepth: candidate.depth, changed,
          pathKey: `${state.pathKey}/${String(candidateIndex).padStart(4, "0")}`,
        };
        const incumbent = next.get(key);
        if (!incumbent || usCandidateComparator(proposal, incumbent) < 0) next.set(key, proposal);
        if (next.size > US_MAX_STATES) {
          return { ok: false, mode: settings.enabled ? "flexible" : "fixed", stackId: stack.id, failures: [`Global stack-fit state cap ${US_MAX_STATES} exceeded; narrow the UI depth range or step.`], selected: [], metrics: null };
        }
      }
    }
    states = next;
    if (!states.size) break;
  }

  const winning = [...states.values()].sort(usCandidateComparator)[0];
  if (!winning) return { ok: false, mode: settings.enabled ? "flexible" : "fixed", stackId: stack.id, failures: [...new Set(failures)], selected: [], metrics: null };
  const vertical = auditVerticalStacks([{ ...stack, levels: winning.path }], settings);
  const metrics = measureStackDeviation(stack, winning.path, referenceFront);
  const ok = vertical.ok && winning.path.length === levels.length;
  return {
    ok,
    mode: settings.enabled ? "flexible" : "fixed",
    stackId: stack.id,
    selected: winning.path,
    metrics,
    vertical,
    failures: [...new Set(vertical.reports.flatMap((report) => report.failureReasons))],
    rejections: [...new Set(rejections)],
    candidateCounts: candidateLevels.map((candidates) => candidates.length),
    stateCount: states.size,
  };
}
