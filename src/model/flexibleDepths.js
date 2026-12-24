// Pure settings and limit checks for the opt-in vertical-stack study.
// These are provisional engineering defaults, not building regulations.

export const FLEXIBLE_DEPTH_DEFAULTS = Object.freeze({
  enabled: false,
  minDepth: 4.5,
  maxDepth: 8,
  depthStep: 0.25,
  allowedDepths: Object.freeze([]),
  minUnitWidth: 2.4,
  minUnitDepth: 4.5,
  minUnitArea: 18,
  maxSizeShortfallM: 0.5,
  maxAreaShortfallM2: 4,
  maxEnvelopeDeviationM: 0.5,
  maxDepthDeviationM: 0.75,
  alignmentToleranceM: 0.05,
  // Explicit signed-geometry choice. "contained" never accepts an exception.
  envelopeException: "contained",
  weights: Object.freeze({
    yield: 6,
    frontDeviation: 2,
    depthChange: 3,
    cantilever: 4,
    adherence: 2,
    envelopeDeviation: 1,
    sizeShortfall: 4,
    depthDeviation: 1,
  }),
});

export const ENVELOPE_EXCEPTION_MODES = Object.freeze(["contained", "interior", "outward", "both"]);
export const ENVELOPE_ROUND_OFF_TOLERANCE_M = 0.000001;
export const SUPPLIER_CORRIDOR_ENVELOPE_ROUND_OFF_TOLERANCE_M = 0.0001;
const FD_EPSILON = 1e-9;

function flexNumber(value, fallback, label, minimum = 0, maximum = Infinity) {
  const raw = value === undefined || value === null || value === "" ? fallback : Number(value);
  if (!Number.isFinite(raw) || raw < minimum || raw > maximum) {
    throw new Error(`${label} must be a finite number between ${minimum} and ${maximum}.`);
  }
  return raw;
}

function flexPositiveDimensions(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map(Number).filter((value) => Number.isFinite(value) && value > 0)
    .map((value) => Number(value.toFixed(6))))].sort((a, b) => a - b);
}

export function normalizeFlexibleDepthSettings(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const defaults = FLEXIBLE_DEPTH_DEFAULTS;
  const settings = {
    enabled: source.enabled === true,
    minDepth: flexNumber(source.minDepth, defaults.minDepth, "Minimum depth", 0.1, 100),
    maxDepth: flexNumber(source.maxDepth, defaults.maxDepth, "Maximum depth", 0.1, 100),
    depthStep: flexNumber(source.depthStep, defaults.depthStep, "Depth step", 0.01, 10),
    allowedDepths: flexPositiveDimensions(source.allowedDepths === undefined ? defaults.allowedDepths : source.allowedDepths),
    minUnitWidth: flexNumber(source.minUnitWidth, defaults.minUnitWidth, "Minimum unit width", 0.1, 100),
    minUnitDepth: flexNumber(source.minUnitDepth, defaults.minUnitDepth, "Minimum unit depth", 0.1, 100),
    minUnitArea: flexNumber(source.minUnitArea, defaults.minUnitArea, "Minimum unit area", 0.1, 10000),
    maxSizeShortfallM: flexNumber(source.maxSizeShortfallM, defaults.maxSizeShortfallM, "Maximum size shortfall", 0, 100),
    maxAreaShortfallM2: flexNumber(source.maxAreaShortfallM2, defaults.maxAreaShortfallM2, "Maximum area shortfall", 0, 10000),
    maxEnvelopeDeviationM: flexNumber(source.maxEnvelopeDeviationM, defaults.maxEnvelopeDeviationM, "Maximum envelope deviation", 0, 100),
    maxDepthDeviationM: flexNumber(source.maxDepthDeviationM, defaults.maxDepthDeviationM, "Maximum depth deviation", 0, 100),
    alignmentToleranceM: flexNumber(source.alignmentToleranceM, defaults.alignmentToleranceM, "Stack alignment tolerance", 0, 10),
    envelopeException: String(source.envelopeException || defaults.envelopeException),
    weights: {},
  };
  if (settings.minDepth > settings.maxDepth) throw new Error("Minimum depth cannot exceed maximum depth.");
  if (settings.minUnitDepth > settings.maxDepth) throw new Error("Minimum unit depth cannot exceed maximum depth.");
  if (!ENVELOPE_EXCEPTION_MODES.includes(settings.envelopeException)) {
    throw new Error(`Envelope exception must be one of ${ENVELOPE_EXCEPTION_MODES.join(", ")}.`);
  }
  const weightSource = source.weights && typeof source.weights === "object" ? source.weights : source;
  for (const [key, fallback] of Object.entries(defaults.weights)) {
    settings.weights[key] = flexNumber(weightSource[`${key}Weight`] ?? weightSource[key], fallback, `${key} weight`, 0, 100000);
  }
  return settings;
}

export function flexDepthCandidates(input = {}, referenceDepth = null, envelopeDepth = null) {
  const settings = input && input.weights ? input : normalizeFlexibleDepthSettings(input);
  const reference = Number(referenceDepth);
  const envelope = Number(envelopeDepth);
  if (!settings.enabled) {
    if (settings.allowedDepths.length) return [...settings.allowedDepths];
    return Number.isFinite(reference) && reference > 0 ? [Number(reference.toFixed(6))] : [];
  }
  const values = [...settings.allowedDepths];
  const steps = Math.ceil((settings.maxDepth - settings.minDepth) / settings.depthStep);
  for (let index = 0; index <= steps; index += 1) {
    const value = Math.min(settings.maxDepth, settings.minDepth + index * settings.depthStep);
    if (value >= settings.minDepth - FD_EPSILON && value <= settings.maxDepth + FD_EPSILON) values.push(value);
  }
  // The exact envelope depth is included even when it is off-step. This makes
  // exact adherence preferable without allowing an unbounded continuous depth.
  if (Number.isFinite(reference) && reference > 0) values.push(reference);
  if (Number.isFinite(envelope) && envelope > 0) values.push(envelope);
  return [...new Set(values.filter((value) => Number.isFinite(value) && value >= settings.minDepth - FD_EPSILON && value <= settings.maxDepth + FD_EPSILON)
    .map((value) => Number(value.toFixed(6))))].sort((a, b) => a - b);
}

// Positive signed deviation means outward protrusion; negative means an
// interior shortfall. outwardDirection points from the rear wall to the front.
export function measureEnvelopeDeviation(frontV, envelopeFrontV, outwardDirection = -1, toleranceM = ENVELOPE_ROUND_OFF_TOLERANCE_M) {
  const front = Number(frontV);
  const envelope = Number(envelopeFrontV);
  const direction = Number(outwardDirection) < 0 ? -1 : 1;
  const tolerance = Number.isFinite(Number(toleranceM)) ? Math.max(0, Number(toleranceM)) : ENVELOPE_ROUND_OFF_TOLERANCE_M;
  if (!Number.isFinite(front) || !Number.isFinite(envelope)) {
    return { ok: false, signedM: NaN, absoluteM: NaN, kind: "unknown", reason: "Front and envelope positions must be finite." };
  }
  const signedM = (front - envelope) * direction;
  const absoluteM = Math.abs(signedM);
  // This is numerical round-off only, not permission for a real facade gap.
  const kind = absoluteM <= tolerance + FD_EPSILON ? "aligned" : signedM > 0 ? "outward" : "interior";
  return { ok: true, signedM, absoluteM, kind, reason: "" };
}

export function evaluateEnvelopeDeviation(deviation, input = {}, toleranceM = ENVELOPE_ROUND_OFF_TOLERANCE_M) {
  const settings = input && input.weights ? input : normalizeFlexibleDepthSettings(input);
  const measured = deviation && Number.isFinite(deviation.signedM)
    ? deviation
    : measureEnvelopeDeviation(deviation?.frontV, deviation?.envelopeFrontV, deviation?.outwardDirection, toleranceM);
  if (!measured.ok || !Number.isFinite(measured.absoluteM)) return { ...measured, accepted: false, costM: 0 };
  const tolerance = Number.isFinite(Number(toleranceM)) ? Math.max(0, Number(toleranceM)) : ENVELOPE_ROUND_OFF_TOLERANCE_M;
  const absoluteM = measured.absoluteM;
  const aligned = absoluteM <= tolerance + FD_EPSILON;
  const normalized = { ...measured, kind: aligned ? "aligned" : measured.signedM > 0 ? "outward" : "interior" };
  if (aligned) return { ...normalized, ok: true, accepted: false, costM: 0, reason: "Exact envelope adherence within numerical round-off tolerance." };
  if (!settings.enabled) return { ...normalized, ok: false, accepted: false, costM: 0, reason: "Flexible depths are off; envelope exceptions are disabled." };
  if (absoluteM > settings.maxEnvelopeDeviationM + FD_EPSILON) {
    return { ...normalized, ok: false, accepted: false, costM: 0, reason: `Deviation ${absoluteM.toFixed(3)} m exceeds the configured ${settings.maxEnvelopeDeviationM.toFixed(3)} m limit.` };
  }
  const mode = settings.envelopeException;
  const signedAllowed = mode === "both" || (mode === "interior" && normalized.signedM < 0) || (mode === "outward" && normalized.signedM > 0);
  if (!signedAllowed) {
    return { ...normalized, ok: false, accepted: false, costM: 0, reason: `${normalized.kind} deviation is not enabled; current mode is ${mode}.` };
  }
  return { ...normalized, ok: true, accepted: true, costM: absoluteM, reason: `Accepted ${normalized.kind} deviation within the configured limit.` };
}

export function evaluateDepthDeviation(depth, input = {}, referenceDepth = null) {
  const settings = input && input.weights ? input : normalizeFlexibleDepthSettings(input);
  const value = Number(depth);
  if (!Number.isFinite(value) || value <= 0) return { ok: false, deviationM: Infinity, costM: 0, reason: "Depth must be positive." };
  const hasReference = referenceDepth !== null && referenceDepth !== undefined && String(referenceDepth).trim() !== "" && Number.isFinite(Number(referenceDepth)) && Number(referenceDepth) > 0;
  const references = settings.allowedDepths.length ? settings.allowedDepths : hasReference ? [Number(referenceDepth)] : [];
  if (!settings.enabled) {
    const ok = references.length ? references.some((reference) => Math.abs(value - reference) <= FD_EPSILON) : !hasReference || Math.abs(value - Number(referenceDepth)) <= FD_EPSILON;
    return { ok, deviationM: ok ? 0 : Infinity, costM: 0, reason: ok ? "Allowed fixed depth." : "Depth is not in the fixed allowed set." };
  }
  if (!references.length) return { ok: true, deviationM: 0, costM: 0, reason: "Flexible range has no fixed reference depth." };
  const deviationM = Math.min(...references.map((reference) => Math.abs(value - reference)));
  const ok = deviationM <= settings.maxDepthDeviationM + FD_EPSILON;
  return { ok, deviationM, costM: ok ? deviationM : 0, reason: ok ? "Depth deviation is within the configured limit." : `Depth deviation ${deviationM.toFixed(3)} m exceeds ${settings.maxDepthDeviationM.toFixed(3)} m.` };
}

export function evaluateUnitSize(unit, input = {}) {
  const settings = input && input.weights ? input : normalizeFlexibleDepthSettings(input);
  const width = Number(unit?.width);
  const depth = Number(unit?.depth);
  const area = Number.isFinite(Number(unit?.area)) ? Number(unit.area) : width * depth;
  if (!settings.enabled) return { ok: true, enabled: false, acceptedDeviation: false, smallUnitShortfallRatio: 0, widthShortfallM: 0, depthShortfallM: 0, areaShortfallM2: 0, reason: "Feature off; legacy size rules remain authoritative." };
  if (![width, depth, area].every(Number.isFinite) || width <= 0 || depth <= 0 || area <= 0) {
    return { ok: false, enabled: true, acceptedDeviation: false, smallUnitShortfallRatio: Infinity, reason: "Unit dimensions and area must be positive." };
  }
  const widthShortfallM = Math.max(0, settings.minUnitWidth - width);
  const depthShortfallM = Math.max(0, settings.minUnitDepth - depth);
  const areaShortfallM2 = Math.max(0, settings.minUnitArea - area);
  const smallUnitShortfallRatio = Math.max(
    widthShortfallM / settings.minUnitWidth,
    depthShortfallM / settings.minUnitDepth,
    areaShortfallM2 / settings.minUnitArea,
  );
  const ok = widthShortfallM <= settings.maxSizeShortfallM + FD_EPSILON &&
    depthShortfallM <= settings.maxSizeShortfallM + FD_EPSILON &&
    areaShortfallM2 <= settings.maxAreaShortfallM2 + FD_EPSILON;
  const acceptedDeviation = smallUnitShortfallRatio > FD_EPSILON;
  return {
    ok, enabled: true, acceptedDeviation, smallUnitShortfallRatio,
    widthShortfallM, depthShortfallM, areaShortfallM2,
    reason: ok ? acceptedDeviation ? "Undersized unit accepted within configured limits." : "Unit meets configured minimums." : "Unit shortfall exceeds the configured size or area limit.",
  };
}
