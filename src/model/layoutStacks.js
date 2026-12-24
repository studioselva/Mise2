import { createUnitStack } from "./unitStack.js";

const LS_EPSILON = 1e-7;

function lsNumber(value, fallback = null) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function lsAngle(value) {
  const number = lsNumber(value, 0);
  return ((number % 360) + 360) % 360;
}

function lsClose(a, b, tolerance = 0.0001) {
  return Math.abs(a - b) <= tolerance;
}

function lsHorizontal(rect, bar) {
  const wu = lsNumber(rect.wu);
  const dv = lsNumber(rect.dv);
  const w = lsNumber(rect.w);
  const d = lsNumber(rect.d);
  if (wu !== null && dv !== null && w !== null && d !== null) {
    const horizontalScore = Math.abs(w - wu) + Math.abs(d - dv);
    const verticalScore = Math.abs(w - dv) + Math.abs(d - wu);
    if (Math.min(horizontalScore, verticalScore) <= 0.001 && Math.abs(horizontalScore - verticalScore) > 0.000001) {
      return horizontalScore < verticalScore;
    }
  }
  return lsNumber(bar?.w, 0) >= lsNumber(bar?.d, 0);
}

// Convert a world point into the generator's canonical bar-local (u,v)
// coordinates. Non-horizontal generators store (v,u) before transformation.
function lsWorldToCanonical(point, bar, horizontal) {
  const radians = lsAngle(bar?.angle) * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const dx = lsNumber(point.x, 0) - lsNumber(bar?.x, 0);
  const dz = lsNumber(point.z, 0) - lsNumber(bar?.z, 0);
  const a = dx * cos + dz * sin;
  const b = -dx * sin + dz * cos;
  return horizontal ? { u: a, v: b } : { u: b, v: a };
}

function lsRectCanonicalOrigin(rect, bar, horizontal) {
  if (Number.isFinite(Number(rect.localX)) && Number.isFinite(Number(rect.localZ))) {
    const a = Number(rect.localX), b = Number(rect.localZ);
    return horizontal ? { u: a, v: b } : { u: b, v: a };
  }
  return lsWorldToCanonical({ x: rect.x, z: rect.z }, bar, horizontal);
}

function lsBarForRect(floor, rect, barIndex) {
  const bars = Array.isArray(floor.bars) ? floor.bars : [];
  const wingIndex = lsNumber(rect.wingIndex, barIndex);
  return bars.find((bar) => lsNumber(bar.wingIndex, null) === wingIndex) || bars[wingIndex] || bars[barIndex] || bars[0] || { x: 0, z: 0, w: rect.w, d: rect.d, angle: rect.angle };
}

function lsFrame(rect, bar, horizontal) {
  const origin = lsRectCanonicalOrigin(rect, bar, horizontal);
  const fac = rect.fac === "v" ? "v" : "u";
  const wu = lsNumber(rect.wu, fac === "u" ? rect.w : rect.d);
  const dv = lsNumber(rect.dv, fac === "u" ? rect.d : rect.w);
  const u = lsNumber(rect.u, origin.u);
  const along0 = fac === "u" ? u : origin.v;
  const alongWidth = fac === "u" ? wu : dv;
  const perp0 = fac === "u" ? origin.v : u;
  const perpDepth = fac === "u" ? dv : wu;
  const side = rect.side === "max" ? "max" : "min";
  const outwardDirection = side === "max" ? 1 : -1;
  const rearV = side === "max" ? perp0 : perp0 + perpDepth;
  const frontV = side === "max" ? perp0 + perpDepth : perp0;
  return {
    fac, side, horizontal, origin, along0, alongWidth, perp0, perpDepth,
    leftU: along0, rightU: along0 + alongWidth, rearV, frontV,
    depth: perpDepth, width: alongWidth, outwardDirection,
  };
}

function lsPolygonFramePoints(outline, bar, horizontal, fac) {
  const points = outline?.points || outline || [];
  return points.map((point) => {
    const canonical = lsWorldToCanonical(point, bar, horizontal);
    return fac === "v" ? { along: canonical.v, perp: canonical.u } : { along: canonical.u, perp: canonical.v };
  });
}

function lsRectangleFramePoints(bar, horizontal, fac) {
  const uLen = horizontal ? lsNumber(bar.w, 0) : lsNumber(bar.d, 0);
  const vLen = horizontal ? lsNumber(bar.d, 0) : lsNumber(bar.w, 0);
  const corners = [{ u: 0, v: 0 }, { u: uLen, v: 0 }, { u: uLen, v: vLen }, { u: 0, v: vLen }];
  return corners.map((point) => fac === "v" ? { along: point.v, perp: point.u } : { along: point.u, perp: point.v });
}

// Return the nearest source-ring intersection in the outward direction from
// the rear wall. No intersection means the envelope is unknown, not a free pass.
function lsEnvelopeFront(frame, floor, bar) {
  const points = floor.outline
    ? lsPolygonFramePoints(floor.outline, bar, frame.horizontal, frame.fac)
    : lsRectangleFramePoints(bar, frame.horizontal, frame.fac);
  const along = frame.along0 + frame.alongWidth / 2;
  const intersections = [];
  for (let index = 0; index < points.length; index += 1) {
    const a = points[index], b = points[(index + 1) % points.length];
    const da = b.along - a.along;
    if (Math.abs(da) <= LS_EPSILON) {
      if (Math.abs(a.along - along) <= LS_EPSILON) intersections.push(a.perp, b.perp);
      continue;
    }
    const t = (along - a.along) / da;
    if (t >= -LS_EPSILON && t <= 1 + LS_EPSILON) intersections.push(a.perp + t * (b.perp - a.perp));
  }
  const direction = frame.outwardDirection;
  const outward = intersections.filter((perp) => (perp - frame.rearV) * direction >= -0.0001)
    .map((perp) => ({ perp, distance: (perp - frame.rearV) * direction }))
    .filter((entry) => entry.distance >= -0.0001)
    .sort((a, b) => a.distance - b.distance);
  if (!outward.length) return { envelopeFrontV: frame.frontV, envelopeKnown: false, intersectionCount: intersections.length };
  return { envelopeFrontV: outward[0].perp, envelopeKnown: true, intersectionCount: intersections.length };
}

function lsKeyPart(value) {
  return Number(lsNumber(value, 0).toFixed(3));
}

function lsParticipatingLevels(layout) {
  const byWing = new Map();
  const allLevels = [];
  for (const [floorIndex, floor] of (layout?.floors || []).entries()) {
    const level = lsNumber(floor.level, floorIndex);
    allLevels.push(level);
    const wingIndices = new Set();
    const bars = Array.isArray(floor.bars) ? floor.bars : (Array.isArray(layout?.bars) ? layout.bars : []);
    bars.forEach((bar, barIndex) => wingIndices.add(Math.max(0, lsNumber(bar.wingIndex, barIndex))));
    for (const rect of floor.rects || []) {
      if (rect.kind === "apt" && !rect.overlay) wingIndices.add(Math.max(0, lsNumber(rect.wingIndex, 0)));
    }
    if (!wingIndices.size) wingIndices.add(0);
    for (const wingIndex of wingIndices) {
      if (!byWing.has(wingIndex)) byWing.set(wingIndex, []);
      byWing.get(wingIndex).push(level);
    }
  }
  for (const [wingIndex, levels] of byWing) byWing.set(wingIndex, [...new Set(levels)].sort((a, b) => a - b));
  return { byWing, allLevels: [...new Set(allLevels)].sort((a, b) => a - b) };
}

// Derive candidate stacks from drawn apartments. This is an analysis adapter,
// not a claim that the existing generator already creates vertical stacks.
export function deriveLayoutUnitStacks(layout, options = {}) {
  const groups = [];
  const alignmentToleranceM = Math.max(0, lsNumber(options.alignmentToleranceM, 0.05));
  const participation = lsParticipatingLevels(layout);
  const unsupported = [];
  let apartmentCount = 0;
  for (const floor of layout?.floors || []) {
    const rects = Array.isArray(floor.rects) ? floor.rects : [];
    rects.forEach((rect, rectIndex) => {
      if (rect.kind !== "apt" || rect.overlay) return;
      apartmentCount += 1;
      const barIndex = Math.max(0, lsNumber(rect.wingIndex, 0));
      const bar = lsBarForRect(floor, rect, barIndex);
      const horizontal = lsHorizontal(rect, bar);
      const frame = lsFrame(rect, bar, horizontal);
      if (![frame.leftU, frame.rightU, frame.rearV, frame.frontV, frame.depth, frame.width].every(Number.isFinite) || frame.rightU <= frame.leftU || frame.depth <= 0) {
        unsupported.push(`L${floor.level} rect ${rectIndex + 1}: incomplete bar-local apartment metadata`);
        return;
      }
      const envelope = lsEnvelopeFront(frame, floor, bar);
      const wingIndex = lsNumber(rect.wingIndex, barIndex);
      const key = [wingIndex, frame.fac, frame.side, lsKeyPart(frame.leftU), lsKeyPart(frame.rightU), lsKeyPart(frame.rearV)].join(":");
      const level = {
        level: lsNumber(floor.level, 0), rectId: rect.id || `L${floor.level}-R${rectIndex + 1}`, rectIndex,
        wingIndex, leftU: frame.leftU, rightU: frame.rightU, rearV: frame.rearV, frontV: frame.frontV,
        depth: frame.depth, width: frame.width, area: frame.width * frame.depth,
        outwardDirection: frame.outwardDirection, envelopeFrontV: envelope.envelopeFrontV,
        envelopeKnown: envelope.envelopeKnown, intersectionCount: envelope.intersectionCount,
      };
      const existing = groups.find((group) => group.wingIndex === wingIndex && group.fac === frame.fac && group.side === frame.side &&
        !group.levels.some((entry) => entry.level === level.level) &&
        ["leftU", "rightU", "rearV"].every((side) => lsClose(group.reference[side], frame[side], alignmentToleranceM)));
      if (existing) {
        existing.levels.push(level);
      } else {
        groups.push({
          key, wingIndex, fac: frame.fac, side: frame.side, levels: [level],
          reference: { leftU: frame.leftU, rightU: frame.rightU, rearV: frame.rearV },
          requiredLevels: participation.byWing.get(wingIndex) || participation.allLevels,
        });
      }
    });
  }
  const stacks = [];
  for (const group of groups) {
    const first = group.levels[0];
    try {
      stacks.push(createUnitStack({
        id: `W${group.wingIndex + 1}-${group.fac}-${group.side}-${lsKeyPart(first.leftU)}-${lsKeyPart(first.rightU)}`,
        freeSide: "front",
        reference: { ...group.reference, frontV: first.frontV },
        levels: group.levels,
        requiredLevels: group.requiredLevels,
      }));
    } catch (error) {
      unsupported.push(`${group.key}: ${error.message}`);
    }
  }
  return { stacks, unsupported, apartmentCount, alignmentToleranceM };
}
