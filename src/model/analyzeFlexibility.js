import {
  ENVELOPE_ROUND_OFF_TOLERANCE_M,
  SUPPLIER_CORRIDOR_ENVELOPE_ROUND_OFF_TOLERANCE_M,
  normalizeFlexibleDepthSettings,
} from "./flexibleDepths.js";
import { deriveLayoutUnitStacks } from "./layoutStacks.js";
import { auditVerticalStacks, fitStackDepths } from "./unitStack.js";
import { scoreFlexibility } from "../scoring/flexibility.js";

function existingHardFailures(layout, input) {
  if (input.hardFailures !== null && input.hardFailures !== undefined && String(input.hardFailures).trim() !== "" && Number.isFinite(Number(input.hardFailures))) return Math.max(0, Number(input.hardFailures));
  const failedChecks = (layout?.checks || []).filter((check) => !check.info && !check.ok).length;
  return failedChecks + (layout?.feasible === false && failedChecks === 0 ? 1 : 0);
}

// Read-only vertical-stack study of an already drawn layout. This does not
// generate apartments, mutate the layout, or replace the production ranking.
export function analyzeLayoutFlexibility(layout, input = {}) {
  const normalizedSettings = normalizeFlexibleDepthSettings(input);
  const supplierCorridorPostTransform = layout?.typology === "corridor" && !!layout?.modular && layout?.layoutSystem === "supplier";
  const envelopeToleranceM = supplierCorridorPostTransform
    ? SUPPLIER_CORRIDOR_ENVELOPE_ROUND_OFF_TOLERANCE_M
    : ENVELOPE_ROUND_OFF_TOLERANCE_M;
  const settings = { ...normalizedSettings, envelopeToleranceM };
  const derived = deriveLayoutUnitStacks(layout, { alignmentToleranceM: settings.alignmentToleranceM });
  const stackFits = derived.stacks.map((stack) => {
    const fit = fitStackDepths(stack, stack.levels, settings);
    const coverage = auditVerticalStacks([stack], settings);
    const failures = [...new Set([
      ...(fit.failures || []),
      ...coverage.reports.flatMap((report) => report.failureReasons),
    ])];
    return { ...fit, ok: fit.ok && coverage.ok, failures, vertical: coverage };
  });
  const vertical = auditVerticalStacks(derived.stacks, settings);
  const noStackFailure = derived.stacks.length ? [] : ["No drawable apartment stacks were found; the study cannot approve an empty analysis."];
  const studyFailures = [
    ...derived.unsupported.map((reason) => `Unsupported apartment: ${reason}`),
    ...stackFits.flatMap((fit) => (fit.failures || []).map((reason) => `${fit.stackId}: ${reason}`)),
    ...noStackFailure,
  ];
  const studyOk = studyFailures.length === 0;
  const apartmentCount = Math.max(0, Number(input.apartmentCount ?? layout?.aptCount ?? derived.apartmentCount) || 0);
  const referenceApartmentCount = input.referenceApartmentCount === undefined || input.referenceApartmentCount === null || String(input.referenceApartmentCount).trim() === ""
    ? apartmentCount
    : Number(input.referenceApartmentCount);
  const baseWeightedScore = Number(input.baseWeightedScore ?? layout?.evaluation?.weightedScore ?? layout?.design?.totalScore ?? 0);
  const hardFailures = existingHardFailures(layout, input) + (settings.enabled ? derived.unsupported.length + noStackFailure.length : 0);
  const score = scoreFlexibility({
    baseWeightedScore,
    apartmentCount,
    referenceApartmentCount,
    stackFits,
    settings,
    escapePenalty: input.escapePenalty ?? layout?.evaluation?.escapePenalty ?? 0,
    stairLoadPenalty: input.stairLoadPenalty ?? layout?.evaluation?.stairLoadPenalty ?? 0,
    hardFailures,
  });
  return {
    studyOnly: true,
    envelopeToleranceM,
    envelopeToleranceScope: supplierCorridorPostTransform
      ? "Explicit Supplier corridor post-transform round-off only"
      : "Standard geometry round-off; Supplier exception not applicable",
    settings,
    derived,
    stackFits,
    vertical,
    studyOk,
    studyFailures,
    apartmentCount,
    referenceApartmentCount: Number.isFinite(referenceApartmentCount) ? referenceApartmentCount : null,
    existingHardFailures: existingHardFailures(layout, input),
    score,
  };
}
