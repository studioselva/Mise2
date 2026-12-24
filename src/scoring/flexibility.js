import { normalizeFlexibleDepthSettings } from "../model/flexibleDepths.js";

const FS_EPSILON = 1e-9;

export function flexScoreClamp01(value) {
  return Math.max(0, Math.min(1, Number.isFinite(Number(value)) ? Number(value) : 0));
}

export function aggregateFlexibilityMetrics(stackFits = []) {
  const fits = Array.isArray(stackFits) ? stackFits : [];
  const metrics = fits.map((fit) => fit?.metrics || fit || {});
  const sum = (key) => metrics.reduce((total, metric) => total + (Number.isFinite(Number(metric[key])) ? Number(metric[key]) : 0), 0);
  return {
    stackCount: fits.length,
    invalidStackCount: fits.filter((fit) => fit?.ok === false).length,
    totalFrontDeviationM: sum("totalFrontDeviationM"),
    acceptedEnvelopeDeviationM: sum("acceptedEnvelopeDeviationM"),
    flexibleDepthDeviationM: sum("flexibleDepthDeviationM"),
    depthChangingStackCount: sum("depthChangingStackCount"),
    cantileveredStackCount: sum("cantileveredStackCount"),
    cantileverTransitions: sum("cantileverTransitions"),
    smallUnitShortfallRatio: metrics.reduce((maximum, metric) => Math.max(maximum, Number.isFinite(Number(metric.smallUnitShortfallRatio)) ? Number(metric.smallUnitShortfallRatio) : 0), 0),
  };
}

export function scoreFlexibility({
  baseWeightedScore = 0,
  apartmentCount = 0,
  referenceApartmentCount = null,
  stackFits = [],
  settings: inputSettings = {},
  escapePenalty = 0,
  stairLoadPenalty = 0,
  hardFailures = 0,
} = {}) {
  const settings = inputSettings && inputSettings.weights ? inputSettings : normalizeFlexibleDepthSettings(inputSettings);
  const metrics = aggregateFlexibilityMetrics(stackFits);
  const base = Number.isFinite(Number(baseWeightedScore)) ? Number(baseWeightedScore) : 0;
  const escape = Math.max(0, Number(escapePenalty) || 0);
  const stair = Math.max(0, Number(stairLoadPenalty) || 0);
  const failures = Math.max(0, Number(hardFailures) || 0) + (settings.enabled ? metrics.invalidStackCount : 0);
  const apartments = Math.max(0, Number(apartmentCount) || 0);
  const reference = Number(referenceApartmentCount);
  const hasReference = referenceApartmentCount !== null && referenceApartmentCount !== undefined && String(referenceApartmentCount).trim() !== "" && Number.isFinite(reference) && reference >= 0;
  const baseAfterExistingPenalties = Math.max(0, base - escape - stair);
  if (!settings.enabled) {
    return {
      enabled: false, totalScore: baseAfterExistingPenalties, baseWeightedScore: base,
      baseAfterExistingPenalties, adjustment: 0, hardFailures: failures, rankingEligible: failures === 0,
      yieldBonus: 0, yieldBonusEnabled: false, structuralPenalty: 0, envelopeAdherenceScore: 1,
      adherenceBonus: 0, flexibilityCost: 0, escapePenalty: escape, stairLoadPenalty: stair,
      metrics, weights: { ...settings.weights },
      terms: {
        yieldBonus: 0,
        adherenceBonus: 0,
        frontDeviationPenalty: 0,
        depthVariationPenalty: 0,
        cantileverPenalty: 0,
        envelopeDeviationCost: 0,
        smallUnitCost: 0,
        depthDeviationCost: 0,
        escapePenalty: escape,
        stairLoadPenalty: stair,
      },
    };
  }

  const weights = settings.weights;
  const yieldBonusEnabled = hasReference && failures === 0;
  const yieldBonus = yieldBonusEnabled ? weights.yield * Math.max(0, apartments - reference) : 0;
  const structuralPenalty = weights.frontDeviation * metrics.totalFrontDeviationM +
    weights.depthChange * metrics.depthChangingStackCount +
    weights.cantilever * metrics.cantileveredStackCount;
  const envelopeAdherenceScore = settings.maxEnvelopeDeviationM > 0
    ? flexScoreClamp01(1 - metrics.acceptedEnvelopeDeviationM / settings.maxEnvelopeDeviationM)
    : metrics.acceptedEnvelopeDeviationM <= FS_EPSILON ? 1 : 0;
  const adherenceBonus = weights.adherence * envelopeAdherenceScore;
  const flexibilityCost = weights.envelopeDeviation * metrics.acceptedEnvelopeDeviationM +
    weights.sizeShortfall * metrics.smallUnitShortfallRatio +
    weights.depthDeviation * metrics.flexibleDepthDeviationM;
  const adjustment = yieldBonus + adherenceBonus - structuralPenalty - flexibilityCost;
  const totalScore = Math.max(0, baseAfterExistingPenalties + adjustment);
  return {
    enabled: true, totalScore, baseWeightedScore: base, baseAfterExistingPenalties, adjustment,
    hardFailures: failures, rankingEligible: failures === 0,
    apartmentCount: apartments, referenceApartmentCount: hasReference ? reference : null,
    yieldBonus, yieldBonusEnabled, structuralPenalty, envelopeAdherenceScore, adherenceBonus, flexibilityCost,
    escapePenalty: escape, stairLoadPenalty: stair, metrics, weights: { ...weights },
    terms: {
      yieldBonus,
      adherenceBonus,
      frontDeviationPenalty: weights.frontDeviation * metrics.totalFrontDeviationM,
      depthVariationPenalty: weights.depthChange * metrics.depthChangingStackCount,
      cantileverPenalty: weights.cantilever * metrics.cantileveredStackCount,
      envelopeDeviationCost: weights.envelopeDeviation * metrics.acceptedEnvelopeDeviationM,
      smallUnitCost: weights.sizeShortfall * metrics.smallUnitShortfallRatio,
      depthDeviationCost: weights.depthDeviation * metrics.flexibleDepthDeviationM,
      escapePenalty: escape,
      stairLoadPenalty: stair,
    },
  };
}

// A small adapter for candidate pools. Hard feasibility and failed-check count
// remain the first two sort keys; flexibility can only order candidates within
// the same hard-validity class.
export function rankFlexibleLayouts(candidates, context = {}) {
  return (Array.isArray(candidates) ? candidates : []).map((candidate, index) => {
    const layout = candidate.layout || candidate;
    const failedChecks = Math.max(0, Number(candidate.failedChecks ?? context.failedChecks ?? 0) || 0);
    const flexibility = scoreFlexibility({
      ...context,
      ...candidate,
      baseWeightedScore: candidate.baseWeightedScore ?? layout.evaluation?.weightedScore ?? context.baseWeightedScore ?? 0,
      apartmentCount: candidate.apartmentCount ?? layout.aptCount ?? context.apartmentCount ?? 0,
      escapePenalty: candidate.escapePenalty ?? layout.evaluation?.escapePenalty ?? context.escapePenalty ?? 0,
      stairLoadPenalty: candidate.stairLoadPenalty ?? layout.evaluation?.stairLoadPenalty ?? context.stairLoadPenalty ?? 0,
      hardFailures: failedChecks,
      stackFits: candidate.stackFits ?? layout.flexibilityStackFits ?? context.stackFits ?? [],
      settings: candidate.settings ?? context.settings ?? {},
    });
    return { ...candidate, layout, failedChecks, flexibility, flexibleScore: flexibility.totalScore, index };
  }).sort((a, b) =>
    Number(!!b.layout.feasible) - Number(!!a.layout.feasible) ||
    a.failedChecks - b.failedChecks ||
    b.flexibleScore - a.flexibleScore ||
    Number(a.layout.seed ?? 0) - Number(b.layout.seed ?? 0) ||
    a.index - b.index
  );
}
