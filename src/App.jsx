import React, { useEffect, useState } from "react";

// ---------------------------------------------------------------------------
// Constants: indicative Dutch Bbl rules of thumb (not a certified assessment)
// ---------------------------------------------------------------------------
const FLOOR_H = 3.0;   // storey height (m)
const CORR_W = 1.4;    // corridor width (norm min 1.2 m)
const GAL_W = 1.8;     // gallery width (norm min 1.5 m)
const STAIR_W = 3.0;   // stair: 3 x 3 m block incl. landing, behind an entrance portal
const LIFT_W = 3.0;    // lift: separate 3 x 3 m block behind an entrance portal
const LOBBY_W = 3.0;   // lift entrance portal width along the circulation
const PORTAL_D = 3.0;  // max portal depth; shallower where the apartment band is tight
const PORTAL_SLIVER_GROWTH = 1.5; // max frontage recovered on each side of a portal
const MAX_RECOVERED_PORTAL_W = 6.0; // keep recovered entrance portals reasonably sized
const BLOCK_D = 3.0;   // depth of stair / lift shafts and residual access strips
const MAX_TRAVEL = 30; // Bbl §4.7.6: max travel to a stair with two escape directions (m)
const DEAD_END = 15;   // max dead-end corridor length from a dwelling door (m)
const MIN_STAIR_GAP = 15; // minimum drawn stair separation in non-core connected systems (m)
const END_APT_CHANCE = 0.5; // seeded chance per exposed short end; the feature is always enabled
const MIN_CENTRAL_U = 9;  // keep enough length for the original long-side layout
const MIN_CORR = 1.2;
const MIN_GAL = 1.5;
const MOD_W = 3;       // legacy modular fallback: short side along the facade
const MOD_D = 6;       // legacy modular fallback: depth perpendicular to the facade
const DEFAULT_GRID = 0.6; // metres; NL planning increment
const DEFAULT_PREFERRED_WIDTHS = [3.0, 5.4, 7.2];
const DEFAULT_SUPPLIER_DEPTHS = [6.0];
const LAYOUT_SYSTEMS = [
  { id: "free", label: "Free-form" },
  { id: "nl600", label: "NL 600 mm + preferred widths" },
  { id: "supplier", label: "Supplier / custom exact modules" },
];
const GROUND_ENTRY_D = 3; // maximum entrance width; depth spans the facade-to-circulation strip
const ENTRANCE_STAIR_WEIGHT = 0.5; // centrality counts twice as much as nearest-stair proximity
const MAX_ENTRANCE_STAIR = 15; // hard straight-line limit from entrance to nearest associated stair
const CORE_SIZE = 7.6; // centered service core with two stairs, a lift and connected lobby space
const CORE_PORTAL_D = 1.0; // design heuristic for portal depth inside the core circulation zone
const CORE_WALL = 0.2;   // drawn separation so shafts only open onto their portal or lobby
const WALL_ALIGN_TOLERANCE = 0.20; // metres; soft structural-alignment metric
const FRONTAGE_CLUSTER_TOLERANCE = 0.25; // metres; soft repetition metric
const STRUCTURAL_GRID = DEFAULT_GRID; // metres; default party-wall grid in active wing coordinates
const GRID_OFF_PENALTY = 2.0; // cost advantage for a grid cut over an off-grid cut
const SPLIT_LEVEL_CANDIDATES = 6; // upper-band variants ranked against the floor below
const DESIGN_WEIGHTS = { program: 0.50, alignment: 0.25, repetition: 0.25 };
const DEFAULT_PROGRAM = [
  { id: "studio", name: "Studio", idealArea: 20, share: 20 },
  { id: "one-bed", name: "One-bedroom", idealArea: 36, share: 60 },
  { id: "two-bed", name: "Two-bedroom", idealArea: 50, share: 20 },
];

// A volume is a list of rectangular wings (bars), in metres, plus a height.
const PRESETS = [
  { id: "slab",   name: "Slab 60 × 15 m",       h: 12,  note: "4 floors",            bars: [{ x: 0, z: 0, w: 60, d: 15 }] },
  { id: "gal",    name: "Gallery slab 45 × 14", h: 15,  note: "5 floors",            bars: [{ x: 0, z: 0, w: 45, d: 14 }] },
  { id: "point",  name: "Point block 20 × 20",  h: 21,  note: "7 floors",            bars: [{ x: 0, z: 0, w: 20, d: 20 }] },
  { id: "row",    name: "Rowhouse plot 30 × 10",h: 6.5, note: "2 floors",            bars: [{ x: 0, z: 0, w: 30, d: 10 }] },
  { id: "lshape", name: "L-shape 45 × 33 m",    h: 12,  note: "4 floors · 15 m wings", bars: [{ x: 0, z: 0, w: 45, d: 15 }, { x: 0, z: 15, w: 15, d: 18 }] },
  { id: "lsplit", name: "L-shape split-level",  h: 18,  note: "6 + 3 floors · 15 m wings", bars: [{ x: 0, z: 0, w: 45, d: 15, floors: 6 }, { x: 0, z: 15, w: 15, d: 18, floors: 3 }] },
  { id: "ushape", name: "U-shape 51 × 36 m",    h: 15,  note: "5 floors · 15 m wings", bars: [{ x: 0, z: 0, w: 15, d: 36 }, { x: 36, z: 0, w: 15, d: 36 }, { x: 15, z: 21, w: 21, d: 15 }] },
];

const TYPOLOGIES = [
  { id: "auto",      label: "Auto: pick best design" },
  { id: "rowhouses", label: "Individual rowhouses" },
  { id: "corridor",  label: "Corridor access (gang)" },
  { id: "portiek",   label: "Portico access (portiek)" },
  { id: "gallery",   label: "Gallery access (galerij)" },
  { id: "core",      label: "Central access core" },
];

const KIND_STYLE = {
  apt:      { fill: "#fde68a", stroke: "#d97706" },
  corridor: { fill: "#bfdbfe", stroke: "#3b82f6" },
  gallery:  { fill: "#99f6e4", stroke: "#0d9488" },
  stair:    { fill: "#fecaca", stroke: "#dc2626" },
  portal:   { fill: "#ffedd5", stroke: "#ea580c" },
  lift:     { fill: "#e9d5ff", stroke: "#9333ea" },
  lobby:    { fill: "#cffafe", stroke: "#0891b2" },
  core:     { fill: "#e2e8f0", stroke: "#64748b" },
  entrance: { fill: "#dcfce7", stroke: "#16a34a" },
  residual: { fill: "#f1f5f9", stroke: "#94a3b8" },
};
const KIND_LABEL = {
  apt: "Apartments", corridor: "Corridor", gallery: "Gallery",
  stair: "Stair 3×3", portal: "Stair entrance portal", lift: "Lift 3×3", lobby: "Lift entrance portal / lobby", core: "Access core",
  entrance: "Ground-floor exterior entrance", residual: "Structure / garden",
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const round1 = (v) => Math.round(v * 10) / 10;
const area = (r) => r.w * r.d;

// Dimension sets are expressed in metres. Explicit supplier widths are exact;
// preferred widths only influence generation and the soft repetition score.
function normalizedDimensions(values) {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.map(Number).filter((value) => Number.isFinite(value) && value > 0).map((value) => Number(value.toFixed(3))))].sort((a, b) => a - b);
}
function formatDimensions(values) {
  return normalizedDimensions(values).map((value) => Number(value.toFixed(3))).join(", ");
}
function exactWidthsFor(settings, modular) {
  return modular ? normalizedDimensions(settings.allowedWidths) : [];
}
function exactModuleMode(settings, modular) {
  return modular && settings.layoutSystem === "supplier";
}
function depthOptionsFor(settings, modular) {
  const explicit = normalizedDimensions(settings.allowedDepths);
  return explicit.length ? explicit : modular ? [MOD_D] : [];
}
function depthNormFor(settings, modular, fallback) {
  const depths = depthOptionsFor(settings, modular);
  return modular && depths.length ? Math.min(...depths) : fallback;
}
function minimumWidthFor(settings, modular, fallback) {
  const widths = exactWidthsFor(settings, modular);
  return widths.length ? Math.min(...widths) : fallback;
}
function gridSizeFor(settings) {
  const value = Number(settings.gridSize);
  return Number.isFinite(value) && value > 0 ? value : STRUCTURAL_GRID;
}
function layoutSystemMetadata(settings = {}) {
  return {
    layoutSystem: settings.layoutSystem || "free",
    gridSize: gridSizeFor(settings),
    allowedWidths: normalizedDimensions(settings.allowedWidths),
    allowedDepths: normalizedDimensions(settings.allowedDepths),
    preferredWidths: normalizedDimensions(settings.preferredWidths),
  };
}
function fixedModuleDepth(access, barIndex) {
  if (!access) return null;
  const direct = access.moduleDepths?.find((entry) => entry.bar === barIndex);
  const wing = access.wings?.find((entry) => entry.bar === barIndex);
  const value = direct?.depth ?? wing?.depth ?? wing?.aptDepth;
  return Number.isFinite(value) && value > 0 ? value : null;
}
function chooseModuleDepth(settings, rand, fixedDepth = null) {
  const depths = depthOptionsFor(settings, true);
  if (!depths.length) return MOD_D;
  if (Number.isFinite(fixedDepth) && fixedDepth > 0) {
    return depths.find((depth) => Math.abs(depth - fixedDepth) <= 1e-6) ?? fixedDepth;
  }
  if (depths.length === 1) return depths[0];
  return depths[Math.floor(rand() * depths.length)] ?? MOD_D;
}

// Split a facade length into apartment widths. Exact supplier sequences leave
// any unused length as residual space. Free-form plans fill the full band.
function programWidthOptions(depth, modular, minWidth, program, settings = {}) {
  if (!Array.isArray(program) || !program.length || !(depth > 0)) return [];
  const exact = exactWidthsFor(settings, modular);
  const increment = modular ? MOD_W : gridSizeFor(settings);
  const minimum = modular
    ? exact.length ? Math.max(3, minWidth) : Math.max(MOD_W, Math.ceil(minWidth / MOD_W) * MOD_W)
    : Math.max(3, Math.ceil(minWidth / increment - 1e-9) * increment);
  const clean = (value) => Number(value.toFixed(3));
  const byWidth = new Map();
  if (exact.length) {
    exact.filter((width) => width >= minimum - 1e-9).forEach((width) => {
      let weight = 0;
      program.forEach((category) => {
        const ideal = Number(category.idealArea);
        const share = Math.max(0, Number(category.share) || 0);
        if (ideal > 0 && share > 0) weight += share / (1 + Math.abs(width * depth - ideal) / ideal);
      });
      byWidth.set(width, weight);
    });
  } else {
    program.forEach((category) => {
      const ideal = Number(category.idealArea);
      const share = Math.max(0, Number(category.share) || 0);
      if (!(ideal > 0) || share <= 0) return;
      const rawWidth = ideal / depth;
      const width = clean(Math.max(minimum, Math.round(rawWidth / increment) * increment));
      if (!Number.isFinite(width) || width <= 0) return;
      byWidth.set(width, (byWidth.get(width) || 0) + share);
    });
  }
  const preferred = normalizedDimensions(settings.preferredWidths).filter((width) => width >= minimum - 1e-9);
  if (!modular && preferred.length) {
    preferred.forEach((width) => {
      const rounded = clean(Math.round(width / increment) * increment);
      byWidth.set(rounded, (byWidth.get(rounded) || 0) + 25 / preferred.length);
    });
  }
  return [...byWidth.entries()].filter(([, weight]) => weight > 0).map(([width, weight]) => ({ width, weight })).sort((a, b) => a.width - b.width);
}

function weightedWidthOption(options, rand) {
  const total = options.reduce((sum, option) => sum + option.weight, 0);
  if (!(total > 0)) return options[Math.floor(rand() * options.length)] || null;
  let ticket = rand() * total;
  for (const option of options) {
    ticket -= option.weight;
    if (ticket <= 0) return option;
  }
  return options[options.length - 1];
}

const sumDimensions = (values) => values.reduce((sum, value) => sum + value, 0);

// Join consecutive whole modules into apartments. Group weights favour the
// entered program's ideal areas and target shares; candidate ranking still
// makes the final soft program-fit comparison across complete layouts.
function groupModulesForProgram(modules, depth, program, rand, minWidth = 3) {
  if (!modules.length) return { widths: [], moduleGroups: [], used: 0 };
  const minimumFrontage = Math.max(3, minWidth);
  const result = (moduleGroups) => {
    const widths = moduleGroups.map((group) => Number(sumDimensions(group).toFixed(3)));
    return { widths, moduleGroups, used: sumDimensions(widths) };
  };
  const categories = Array.isArray(program) ? program.filter((category) => Number(category.idealArea) > 0 && Number(category.share) > 0) : [];
  if (!categories.length || !(depth > 0)) {
    const moduleGroups = [];
    let group = [], width = 0;
    modules.forEach((module) => {
      group.push(module);
      width += module;
      if (width >= minimumFrontage - 1e-9) {
        moduleGroups.push(group);
        group = [];
        width = 0;
      }
    });
    // A trailing sliver joins the previous apartment when one exists. With no
    // previous group it remains residual rather than becoming an undersized flat.
    if (group.length && moduleGroups.length) moduleGroups[moduleGroups.length - 1].push(...group);
    return result(moduleGroups);
  }
  const smallestModule = Math.min(...modules);
  const largestIdeal = Math.max(...categories.map((category) => Number(category.idealArea)));
  const minimumGroupSize = Math.max(1, Math.ceil(minimumFrontage / smallestModule - 1e-9));
  const idealGroupSize = Math.max(1, Math.min(100, Math.ceil(largestIdeal / Math.max(0.001, smallestModule * depth)) + 2));
  const maxGroupSize = Math.max(minimumGroupSize, idealGroupSize);
  const moduleGroups = [];
  let index = 0;
  while (index < modules.length) {
    const options = [];
    let width = 0;
    const available = Math.min(maxGroupSize, modules.length - index);
    for (let count = 1; count <= available; count++) {
      width += modules[index + count - 1];
      if (width < minimumFrontage - 1e-9) continue;
      const apartmentArea = width * depth;
      let weight = 0;
      categories.forEach((category) => {
        const ideal = Number(category.idealArea);
        const fit = 1 / (1 + Math.abs(apartmentArea - ideal) / ideal);
        weight += Number(category.share) * Math.pow(fit, 4);
      });
      options.push({ width, count, weight: weight / (1 + 0.02 * (count - 1)) });
    }
    const choice = weightedWidthOption(options, rand);
    if (!choice) break;
    moduleGroups.push(modules.slice(index, index + choice.count));
    index += choice.count;
  }
  // Join an unfinished trailing sliver to the previous apartment where possible.
  // A trailing group with no previous apartment remains residual space.
  const trailing = modules.slice(index);
  if (trailing.length && moduleGroups.length && sumDimensions(trailing) < minimumFrontage - 1e-9) {
    moduleGroups[moduleGroups.length - 1].push(...trailing);
  }
  return result(moduleGroups);
}

// Find a seeded maximum-coverage combination of exact modules. Unlike greedy
// filling, this finds a whole-module combination whenever one exists. The
// dynamic program minimizes leftover length; random choice only breaks ties.
function splitSupplierModules(rand, total, settings) {
  if (total <= 0.05) return { widths: [], used: 0 };
  const options = normalizedDimensions(settings.allowedWidths).map((width) => ({ width, weight: 1 }));
  if (!options.length) return { widths: [], used: 0 };
  const greedy = () => {
    const widths = [];
    let rem = total, guard = 0;
    while (rem > 0.05 && guard++ < 1000) {
      const fitting = options.filter((option) => option.width <= rem + 1e-9);
      if (!fitting.length) break;
      const choice = weightedWidthOption(fitting, rand);
      widths.push(choice.width);
      rem -= choice.width;
    }
    return { widths, used: sumDimensions(widths) };
  };
  const scale = 1000;
  const target = Math.round(total * scale);
  const units = options.map((option) => Math.max(1, Math.round(option.width * scale)));
  const minUnit = Math.min(...units);
  if (!Number.isFinite(target) || target <= 0 || target / minUnit > 1600) return greedy();
  const memo = new Map([[0, 0]]);
  const solve = (rem) => {
    if (memo.has(rem)) return memo.get(rem);
    let best = rem;
    for (const unit of units) if (unit <= rem) best = Math.min(best, solve(rem - unit));
    memo.set(rem, best);
    return best;
  };
  solve(target);
  const widths = [];
  let rem = target, guard = 0;
  while (rem > 0 && guard++ < 1600) {
    const best = solve(rem);
    const fitting = options.map((option, index) => ({ ...option, unit: units[index] }))
      .filter((option) => option.unit <= rem && solve(rem - option.unit) === best);
    if (!fitting.length) break;
    const choice = weightedWidthOption(fitting, rand);
    widths.push(choice.width);
    rem -= choice.unit;
  }
  return { widths, used: sumDimensions(widths) };
}

// Build one shared module sequence around the union of access interruptions on
// both corridor sides. Modules therefore stop at shaft edges instead of being
// arbitrarily cut by them. Each unobstructed segment gets an exact-fit tiling.
function moduleGridForSegments(total, blocks, rand, settings) {
  const sorted = blocks.map((block) => ({
    x: Math.max(0, Math.min(total, block.x)),
    w: Math.max(0, Math.min(total, block.x + block.w) - Math.max(0, Math.min(total, block.x))),
  })).filter((block) => block.w > 0.001).sort((a, b) => a.x - b.x);
  const merged = [];
  for (const block of sorted) {
    const last = merged[merged.length - 1];
    if (last && block.x <= last.x + last.w + 1e-6) last.w = Math.max(last.w, block.x + block.w - last.x);
    else merged.push({ ...block });
  }
  const grid = [];
  const addSegment = (a, b) => {
    if (b - a <= 0.05) return;
    const split = splitSupplierModules(rand, b - a, settings);
    let u = a;
    split.widths.forEach((width) => {
      grid.push({ u, width });
      u += width;
    });
  };
  let cursor = 0;
  for (const block of merged) {
    if (block.x > cursor + 0.05) addSegment(cursor, block.x);
    cursor = Math.max(cursor, block.x + block.w);
  }
  if (cursor < total - 0.05) addSegment(cursor, total);
  return grid;
}

// Corridor and portiek wings deliberately use one uninterrupted sequence on
// both sides. Access interruptions exclude partial modules later rather than
// restarting the grid, which keeps opposite module walls aligned.
function moduleGridForLength(total, rand, settings) {
  return moduleGridForSegments(total, [], rand, settings);
}

function splitModulesOnGrid(a0, aLen, depth, program, rand, minWidth, moduleGrid) {
  const selected = moduleGrid.filter((module) => module.u >= a0 - 1e-6 && module.u + module.width <= a0 + aLen + 1e-6);
  if (!selected.length) return { widths: [], moduleGroups: [], used: 0, start: a0 };
  const grouped = groupModulesForProgram(selected.map((module) => module.width), depth, program, rand, minWidth);
  return { ...grouped, start: selected[0].u };
}

// Directly compare individual module intervals on opposite corridor bands.
// Facing modules must have the same start and end, not merely belong to a
// shared abstract grid. If both bands contain modules, at least one facing
// pair is required; disjoint or staggered module walls fail the hard check.
function auditOppositeModuleAlignment(rects) {
  const sides = { min: [], max: [] };
  rects.forEach((rect) => {
    if (rect.kind !== "apt" || rect.fac !== "u" || !["min", "max"].includes(rect.side)) return;
    let u = rect.u;
    const widths = rect.moduleWidths?.length ? rect.moduleWidths : [rect.wu];
    widths.forEach((width) => {
      sides[rect.side].push({ start: u, end: u + width });
      u += width;
    });
  });
  let comparisons = 0, ok = true;
  for (const a of sides.min) {
    for (const b of sides.max) {
      const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
      if (overlap <= 0.051) continue;
      comparisons++;
      if (Math.abs(a.start - b.start) > 0.051 || Math.abs(a.end - b.end) > 0.051) ok = false;
    }
  }
  if (sides.min.length && sides.max.length && comparisons === 0) ok = false;
  return { ok, comparisons };
}

function splitLegacyWidths(rand, total, modular, minWidth = 0, settings = {}) {
  if (total <= 0.05) return { widths: [], used: 0 };
  const exact = exactWidthsFor(settings, modular);
  if (exact.length) {
    const options = exact.filter((width) => width >= Math.max(3, minWidth) - 1e-9 && width <= total + 1e-9).map((width) => ({ width, weight: 1 }));
    const widths = [];
    let rem = total;
    let guard = 0;
    while (rem > 0.05 && guard++ < 1000) {
      const fitting = options.filter((option) => option.width <= rem + 1e-9);
      if (!fitting.length) break;
      const choice = weightedWidthOption(fitting, rand);
      widths.push(choice.width);
      rem -= choice.width;
    }
    return { widths, used: widths.reduce((sum, width) => sum + width, 0) };
  }
  if (modular) {
    let units = Math.floor(total / MOD_W + 1e-9);
    if (units < 1) return { widths: [], used: 0 };
    const widths = [];
    while (units > 0) {
      const take = Math.min(units, 1 + Math.floor(rand() * 3));
      widths.push(take * MOD_W);
      units -= take;
    }
    return { widths, used: widths.reduce((a, b) => a + b, 0) };
  }
  const widths = [];
  let rem = total;
  while (rem > 7.5) {
    const w = round1(4.2 + rand() * 2.8);
    widths.push(w);
    rem -= w;
  }
  if (rem > 0.05) {
    if (rem < 3 && widths.length) widths[widths.length - 1] = round1(widths[widths.length - 1] + rem);
    else if (rem >= minWidth - 1e-9) widths.push(round1(rem));
    else if (widths.length) widths[widths.length - 1] = round1(widths[widths.length - 1] + rem);
    else return { widths: [], used: 0 };
  }
  return { widths, used: total };
}

function splitProgramWidths(rand, total, modular, minWidth, depth, program, settings = {}) {
  if (total <= 0.05) return { widths: [], used: 0 };
  if (exactModuleMode(settings, modular)) {
    const modules = splitSupplierModules(rand, total, settings).widths;
    return groupModulesForProgram(modules, depth, program, rand, minWidth);
  }
  const options = programWidthOptions(depth, modular, minWidth, program, settings)
    .filter((option) => option.width <= total + 1e-9 && option.width >= minWidth - 1e-9);
  if (!options.length) return { widths: [], used: 0 };
  const widths = [];
  let rem = total;
  let guard = 0;
  while (rem > 0.05 && guard++ < 1000) {
    const fitting = options.filter((option) => option.width <= rem + 1e-9);
    if (!fitting.length) break;
    const choice = weightedWidthOption(fitting, rand);
    if (!choice) break;
    widths.push(choice.width);
    rem -= choice.width;
  }
  // Free-form plans keep their original full-coverage contract. The final
  // remainder joins the last unit; modular plans leave it as residual space.
  if (!modular && rem > 0.05 && widths.length) {
    widths[widths.length - 1] = Number((widths[widths.length - 1] + rem).toFixed(3));
    rem = 0;
  }
  return { widths, used: widths.reduce((sum, width) => sum + width, 0) };
}

function splitWidths(rand, total, modular, minWidth = 0, depth = 0, program = null, settings = {}) {
  return program && depth > 0
    ? splitProgramWidths(rand, total, modular, minWidth, depth, program, settings)
    : splitLegacyWidths(rand, total, modular, minWidth, settings);
}

function gridContext(settings, bar, horizontal) {
  return { bar, horizontal, snapGrid: settings.snapGrid !== false, gridSize: gridSizeFor(settings), settings };
}

// Snap only internal apartment cuts. The first and last edges stay fixed, so
// stair and lift shafts never move. Flexible coverage and total width are
// preserved; legacy and exact-supplier modular widths remain unchanged.
function snapWidthsToStructuralGrid(widths, start, bar, horizontal, axis, minWidth = 3, gridSize = STRUCTURAL_GRID) {
  if (widths.length < 2) return [...widths];
  const minimum = Math.max(3, minWidth);
  const total = widths.reduce((sum, width) => sum + width, 0);
  const end = start + total;
  const count = widths.length;
  if (total < count * minimum - 1e-9) return [...widths];
  const origin = horizontal
    ? (axis === "u" ? bar.x : bar.z)
    : (axis === "u" ? bar.z : bar.x);
  const originalCuts = [start];
  widths.forEach((width) => originalCuts.push(originalCuts[originalCuts.length - 1] + width));

  // Candidate cuts are active-grid lines plus each original cut. Oriented
  // wings are snapped in local coordinates before rigid rotation. A dynamic
  // program chooses exactly count - 1 ordered cuts, enforcing every minimum
  // width while trading movement against an off-grid penalty.
  const gridCuts = [];
  const firstK = Math.floor((origin + start) / gridSize) - 1;
  const lastK = Math.ceil((origin + end) / gridSize) + 1;
  for (let k = firstK; k <= lastK; k++) {
    const cut = k * gridSize - origin;
    if (cut > start + 1e-7 && cut < end - 1e-7) gridCuts.push(cut);
  }
  const stages = [];
  for (let i = 1; i < count; i++) {
    const lowerBound = start + i * minimum - 1e-7;
    const upperBound = end - (count - i) * minimum + 1e-7;
    const candidates = [...gridCuts, originalCuts[i]]
      .filter((cut) => cut >= lowerBound && cut <= upperBound)
      .sort((a, b) => a - b)
      .filter((cut, index, array) => index === 0 || Math.abs(cut - array[index - 1]) > 1e-7)
      .map((cut) => {
        const gridPosition = (origin + cut) / gridSize;
        const onGrid = Math.abs(gridPosition - Math.round(gridPosition)) < 1e-7;
        return { cut, cost: Math.abs(cut - originalCuts[i]) + (onGrid ? 0 : GRID_OFF_PENALTY) };
      });
    if (!candidates.length) return [...widths];
    const costs = candidates.map(() => ({ cost: Infinity, parent: -1 }));
    if (i === 1) {
      candidates.forEach((candidate, j) => { costs[j].cost = candidate.cost; });
    } else {
      const prior = stages[i - 2];
      let bestCost = Infinity;
      let bestParent = -1;
      let k = 0;
      for (let j = 0; j < candidates.length; j++) {
        const reachable = candidates[j].cut - minimum + 1e-7;
        while (k < prior.candidates.length && prior.candidates[k].cut <= reachable) {
          if (prior.costs[k].cost < bestCost) {
            bestCost = prior.costs[k].cost;
            bestParent = k;
          }
          k++;
        }
        if (bestParent >= 0) {
          costs[j].cost = bestCost + candidates[j].cost;
          costs[j].parent = bestParent;
        }
      }
    }
    stages.push({ candidates, costs });
  }
  const last = stages[stages.length - 1];
  let bestIndex = -1;
  let bestCost = Infinity;
  last.costs.forEach((entry, index) => {
    if (entry.cost < bestCost) { bestCost = entry.cost; bestIndex = index; }
  });
  if (bestIndex < 0 || !Number.isFinite(bestCost)) return [...widths];
  const selected = new Array(count - 1);
  for (let i = count - 2; i >= 0; i--) {
    selected[i] = stages[i].candidates[bestIndex].cut;
    bestIndex = stages[i].costs[bestIndex].parent;
  }
  const cuts = [start, ...selected, end];
  return cuts.slice(1).map((cut, index) => Number((cut - cuts[index]).toFixed(6)));
}

function widthsForGrid(split, start, axis, minWidth, modular, grid) {
  if (!grid?.bar || !grid.snapGrid || modular) return split.widths;
  return snapWidthsToStructuralGrid(split.widths, start, grid.bar, grid.horizontal, axis, minWidth, grid.gridSize);
}

// Fill one band with apartments along `axis` ("u" or "v" in bar-local space).
// a0/aLen: interval along the facade; b0/bDepth: position and depth perpendicular.
// Modular leftovers become "residual" strips (structure/garden).
function fillBand(rand, rects, axis, a0, aLen, b0, bDepth, modular, side, minWidth = MIN_CORR, program = null, grid = null) {
  const settings = grid?.settings || {};
  const split = grid?.moduleGrid
    ? splitModulesOnGrid(a0, aLen, bDepth, program, rand, minWidth, grid.moduleGrid)
    : splitWidths(rand, aLen, modular, minWidth, bDepth, program, settings);
  const start = Number.isFinite(split.start) ? split.start : program ? a0 : a0 + (aLen - split.used) / 2;
  const widths = widthsForGrid(split, start, axis, minWidth, modular, grid);
  const used = sumDimensions(widths);
  const exactModules = exactModuleMode(settings, modular);
  const push = (a, w, kind, moduleWidths = null) => {
    const extra = kind === "apt" ? { fac: axis, side } : {};
    if (exactModules && kind === "apt") {
      const modules = moduleWidths?.length ? moduleWidths : [w];
      extra.moduleWidths = [...modules];
      extra.moduleCount = modules.length;
    }
    if (axis === "u") rects.push({ u: a, v: b0, wu: w, dv: bDepth, kind, ...extra });
    else rects.push({ u: b0, v: a, wu: bDepth, dv: w, kind, ...extra });
  };
  if (!widths.length) {
    if (exactModules && aLen > 0.05) push(a0, aLen, "residual");
    return 0;
  }
  const moduleGroups = split.moduleGroups || widths.map((width) => [width]);
  if (modular && used < aLen - 0.05) {
    if (start - a0 > 0.05) push(a0, start - a0, "residual");
    if (a0 + aLen - start - used > 0.05) push(start + used, a0 + aLen - start - used, "residual");
  }
  let a = start;
  widths.forEach((width, index) => {
    push(a, width, "apt", moduleGroups[index] || [width]);
    a += width;
  });
  return used;
}

// Fill a perimeter band while preserving at least MIN_CORR of shared edge
// between every unit and its circulation segment. Edge units are merged until
// their door width reaches the ring minimum, without adding corridor arms.
function fillPerimeterBand(rand, rects, axis, a0, aLen, b0, bDepth, modular, side, accessStart, accessEnd, program = null, grid = null) {
  const settings = grid?.settings || {};
  const split = splitWidths(rand, aLen, modular, MIN_CORR, bDepth, program, settings);
  const start = program ? a0 : a0 + (aLen - split.used) / 2;
  const widths = widthsForGrid(split, start, axis, MIN_CORR, modular, grid);
  const used = sumDimensions(widths);
  const exactModules = exactModuleMode(settings, modular);
  const push = (a, w, kind, moduleWidths = null) => {
    const extra = kind === "apt" ? { fac: axis, side } : {};
    if (exactModules && kind === "apt") {
      const modules = moduleWidths?.length ? moduleWidths : [w];
      extra.moduleWidths = [...modules];
      extra.moduleCount = modules.length;
    }
    if (axis === "u") rects.push({ u: a, v: b0, wu: w, dv: bDepth, kind, ...extra });
    else rects.push({ u: b0, v: a, wu: bDepth, dv: w, kind, ...extra });
  };
  if (!widths.length) {
    if (exactModules && aLen > 0.05) push(a0, aLen, "residual");
    return false;
  }
  const groups = [...widths];
  const moduleGroups = split.moduleGroups || widths.map((width) => [width]);
  const exactWidths = exactWidthsFor(settings, modular);
  const merge = (i) => {
    groups.splice(i, 2, Number((groups[i] + groups[i + 1]).toFixed(3)));
    moduleGroups.splice(i, 2, [...moduleGroups[i], ...moduleGroups[i + 1]]);
  };
  const groupStart = (i) => start + groups.slice(0, i).reduce((sum, w) => sum + w, 0);
  const groupOverlap = (i) => Math.min(groupStart(i) + groups[i], accessEnd) - Math.max(groupStart(i), accessStart);
  while ((!exactWidths.length || exactModules) && groups.length > 1 && groupOverlap(0) < MIN_CORR - 1e-9) merge(0);
  while ((!exactWidths.length || exactModules) && groups.length > 1 && groupOverlap(groups.length - 1) < MIN_CORR - 1e-9) merge(groups.length - 2);
  if (modular && used < aLen - 0.05) {
    if (start - a0 > 0.05) push(a0, start - a0, "residual");
    if (a0 + aLen - start - used > 0.05) push(start + used, a0 + aLen - start - used, "residual");
  }
  let a = start, ok = true;
  groups.forEach((width, index) => {
    const overlap = Math.min(a + width, accessEnd) - Math.max(a, accessStart);
    if (overlap < MIN_CORR - 1e-9) ok = false;
    push(a, width, "apt", moduleGroups[index] || [width]);
    a += width;
  });
  return ok;
}

function localOverlapArea(a, b) {
  const ou = Math.min(a.u + a.wu, b.u + b.wu) - Math.max(a.u, b.u);
  const ov = Math.min(a.v + a.dv, b.v + b.dv) - Math.max(a.v, b.v);
  return Math.max(0, ou) * Math.max(0, ov);
}

function subtractLocalRect(r, p) {
  const iu0 = Math.max(r.u, p.u), iv0 = Math.max(r.v, p.v);
  const iu1 = Math.min(r.u + r.wu, p.u + p.wu), iv1 = Math.min(r.v + r.dv, p.v + p.dv);
  if (iu1 - iu0 <= 1e-9 || iv1 - iv0 <= 1e-9) return [r];
  const out = [];
  if (iu0 > r.u + 1e-9) out.push({ ...r, wu: iu0 - r.u });
  if (iu1 < r.u + r.wu - 1e-9) out.push({ ...r, u: iu1, wu: r.u + r.wu - iu1 });
  if (iv0 > r.v + 1e-9) out.push({ ...r, u: iu0, wu: iu1 - iu0, dv: iv0 - r.v });
  if (iv1 < r.v + r.dv - 1e-9) out.push({ ...r, u: iu0, v: iv1, wu: iu1 - iu0, dv: r.v + r.dv - iv1 });
  return out.filter((piece) => piece.wu > 0.01 && piece.dv > 0.01);
}

function uncoveredLocalArea(p, residuals) {
  let pieces = [p];
  for (const residual of residuals) pieces = pieces.flatMap((piece) => subtractLocalRect(piece, residual));
  return pieces.reduce((sum, piece) => sum + piece.wu * piece.dv, 0);
}

// Best-effort recovery of residual frontage beside stair and lift entrance
// portals. Only residual area is consumed; apartments, shafts and circulation
// are never moved. The drawn-access audit still has to approve the result.
function recoverPortalSlivers(rects, uLen, blockedIntervals = []) {
  const portals = rects.filter((rect) => ["portal", "lobby"].includes(rect.kind));
  const extended = new Set();
  let recoveredArea = 0;
  for (const portal of portals) {
    for (const direction of [-1, 1]) {
      const growth = Math.min(PORTAL_SLIVER_GROWTH, MAX_RECOVERED_PORTAL_W - portal.wu);
      const maxSteps = Math.max(0, Math.floor(growth / 0.05 + 1e-9));
      for (let step = maxSteps; step >= 1; step--) {
        const width = step * 0.05;
        const candidate = direction < 0
          ? { u: portal.u - width, v: portal.v, wu: width, dv: portal.dv }
          : { u: portal.u + portal.wu, v: portal.v, wu: width, dv: portal.dv };
        if (candidate.u < -1e-6 || candidate.u + candidate.wu > uLen + 1e-6) continue;
        if (blockedIntervals.some(([a, b]) => candidate.u < b && candidate.u + candidate.wu > a)) continue;
        const conflict = rects.some((rect) => rect !== portal && rect.kind !== "residual" && localOverlapArea(candidate, rect) > 1e-7);
        if (conflict) continue;
        const residuals = rects.filter((rect) => rect.kind === "residual");
        if (uncoveredLocalArea(candidate, residuals) > 1e-7) continue;
        for (let index = rects.length - 1; index >= 0; index--) {
          if (rects[index].kind !== "residual" || localOverlapArea(rects[index], candidate) <= 1e-9) continue;
          const pieces = subtractLocalRect(rects[index], candidate);
          rects.splice(index, 1, ...pieces);
        }
        if (direction < 0) portal.u = Number((portal.u - width).toFixed(3));
        portal.wu = Number((portal.wu + width).toFixed(3));
        recoveredArea += width * portal.dv;
        extended.add(portal);
        break;
      }
    }
  }
  return { recoveredArea, extendedPortals: extended.size };
}

// Evenly spaced stair blocks along a wing of length uLen (3 m blocks).
function accessBlocks(uLen, spacing = 26) {
  const nGaps = Math.max(1, Math.round(uLen / spacing));
  const bw = Math.min(uLen, STAIR_W);
  const blocks = [];
  for (let i = 0; i <= nGaps; i++) {
    const cx = (i * uLen) / nGaps;
    blocks.push({ x: Math.min(Math.max(cx - bw / 2, 0), uLen - bw), w: bw });
  }
  blocks.sort((a, b) => a.x - b.x);
  const merged = [];
  for (const b of blocks) {
    const last = merged[merged.length - 1];
    if (last && b.x < last.x + last.w - 0.01) last.w = Math.max(last.w, b.x + b.w - last.x);
    else merged.push({ ...b });
  }
  return merged;
}

function segmentsBetween(uLen, blocks) {
  const segs = [];
  let cursor = 0;
  for (const b of blocks) {
    if (b.x > cursor + 0.5) segs.push([cursor, b.x]);
    cursor = Math.max(cursor, b.x + b.w);
  }
  if (cursor < uLen - 0.5) segs.push([cursor, uLen]);
  return segs;
}

// ---------------------------------------------------------------------------
// Always-enabled short-side apartments. End zones are planned before stair placement
// so their doors participate in the same escape network as the long-side units.
// ---------------------------------------------------------------------------
function shortEndExposed(bar, horizontal, atStart, bars) {
  const eps = 0.05;
  return !bars.some((other) => {
    if (other === bar) return false;
    if (horizontal) {
      const edgeX = atStart ? bar.x : bar.x + bar.w;
      const adjacent = atStart ? Math.abs(other.x + other.w - edgeX) < eps : Math.abs(other.x - edgeX) < eps;
      const overlap = Math.min(bar.z + bar.d, other.z + other.d) - Math.max(bar.z, other.z);
      return adjacent && overlap > eps;
    }
    const edgeZ = atStart ? bar.z : bar.z + bar.d;
    const adjacent = atStart ? Math.abs(other.z + other.d - edgeZ) < eps : Math.abs(other.z - edgeZ) < eps;
    const overlap = Math.min(bar.x + bar.w, other.x + other.w) - Math.max(bar.x, other.x);
    return adjacent && overlap > eps;
  });
}

function emptyEndDesc(bar, bi, horizontal) {
  return { bar: bi, fullBar: { ...bar }, centralBar: { ...bar }, horizontal,
    uLen: horizontal ? bar.w : bar.d, vLen: horizontal ? bar.d : bar.w, start: null, end: null };
}

function planEndZones(fullBars, wings, typology, modular, enabled, endRand, fixedZones, settings = {}, program = null) {
  return fullBars.map((bar, bi) => {
    const w = wings[bi];
    const horizontal = w.horizontal;
    const fixed = fixedZones && (fixedZones.find((d) => d && d.bar === bi) || fixedZones[bi]);
    if (fixed) return { ...fixed, bar: bi, fullBar: { ...bar } };
    const desc = emptyEndDesc(bar, bi, horizontal);
    desc.vC = w.vC;
    desc.circW = typology === "gallery" ? w.galW : w.corrW;
    // Never decorate a wing that cannot contain the base typology. In
    // particular, a zero/negative modular corridor must not grow a 0 m branch.
    if (!enabled || w.feasible === false) return desc;
    const aptD = modular ? (w.depthA ?? w.aptDepth ?? chooseModuleDepth(settings, endRand)) : typology === "gallery" ? 7 : 5;
    const circW = desc.circW;
    const makeZone = (atStart) => {
      if (!shortEndExposed(bar, horizontal, atStart, fullBars) || endRand() >= END_APT_CHANCE) return null;
      const deadEnd = Math.max(w.vC, desc.vLen - w.vC);
      // Wider circulation gets a better chance of one large end unit with a
      // direct door onto the corridor/gallery end. Other ends use a branch.
      const directChance = Math.min(0.75, circW / 3);
      const endDoorMin = typology === "gallery" ? MIN_GAL : MIN_CORR;
      const wantDirect = circW >= endDoorMin && endRand() < directChance;
      let mode = "branch", widths, used, moduleGroups = null;
      if (wantDirect) {
        const exact = exactWidthsFor(settings, modular);
        const directUsed = modular
          ? exact.length ? Math.max(0, ...exact.filter((width) => width <= desc.vLen + 1e-9)) : Math.floor(desc.vLen / MOD_W) * MOD_W
          : desc.vLen;
        const startV = (desc.vLen - directUsed) / 2;
        const circA = w.vC - circW / 2, circB = w.vC + circW / 2;
        const overlap = Math.min(startV + directUsed, circB) - Math.max(startV, circA);
        if (directUsed >= endDoorMin && overlap >= endDoorMin - 1e-9) {
          mode = "direct"; widths = [directUsed]; used = directUsed;
          if (exactModuleMode(settings, modular)) moduleGroups = [[directUsed]];
        }
      }
      if (mode === "branch") {
        if (deadEnd > DEAD_END + 1e-9) return null;
        const endDoorWidth = typology === "gallery" ? MIN_GAL : MIN_CORR;
        const split = exactModuleMode(settings, modular)
          ? splitProgramWidths(endRand, desc.vLen, true, endDoorWidth, aptD, program, settings)
          : splitWidths(endRand, desc.vLen, modular, endDoorWidth, 0, null, settings);
        widths = split.widths; used = split.used;
        if (exactModuleMode(settings, modular)) moduleGroups = split.moduleGroups || widths.map((width) => [width]);
        if (!widths.length) return null;
        // Free-width splitting rounds each facade width to 0.1 m. Put the
        // rounding residue in the last end unit so the zone cannot spill
        // outside the short facade or into its neighbour.
        if (!modular) {
          const sum = widths.reduce((s, width) => s + width, 0);
          widths[widths.length - 1] = round1(widths[widths.length - 1] + desc.vLen - sum);
          used = desc.vLen;
        }
      }
      const startV = (desc.vLen - used) / 2;
      if (!modular && settings.snapGrid !== false && widths.length > 1) {
        widths = snapWidthsToStructuralGrid(widths, startV, desc.fullBar, desc.horizontal, "v", Math.max(3, endDoorMin), gridSizeFor(settings));
        used = widths.reduce((sum, width) => sum + width, 0);
      }
      const units = [];
      let a = startV;
      widths.forEach((width, index) => {
        const modules = moduleGroups?.[index];
        units.push({ a, w: width, ...(modules?.length ? { moduleWidths: [...modules], moduleCount: modules.length } : {}) });
        a += width;
      });
      const residuals = [];
      if (startV > 0.05) residuals.push({ a: 0, w: startV });
      if (startV + used < desc.vLen - 0.05) residuals.push({ a: startV + used, w: desc.vLen - startV - used });
      return { atStart, mode, aptD, circW,
        zoneD: aptD + (mode === "direct" ? 0 : circW), units, residuals, deadEnd };
    };
    desc.start = makeZone(true);
    desc.end = makeZone(false);
    let startD = desc.start ? desc.start.zoneD : 0;
    let endD = desc.end ? desc.end.zoneD : 0;
    // Never let end zones consume the minimum central long-side layout.
    if (desc.uLen - startD - endD < MIN_CENTRAL_U && desc.end) { desc.end = null; endD = 0; }
    if (desc.uLen - startD - endD < MIN_CENTRAL_U && desc.start) { desc.start = null; startD = 0; }
    const central = { ...bar };
    if (horizontal) { central.x += startD; central.w -= startD + endD; }
    else { central.z += startD; central.d -= startD + endD; }
    desc.centralBar = central;
    return desc;
  });
}

function setCentralWing(w, desc) {
  w.fullBar = desc.fullBar;
  w.endDesc = desc;
  w.bar = desc.centralBar;
  w.uLen = desc.horizontal ? desc.centralBar.w : desc.centralBar.d;
  w.toWorld = (u, v) => desc.horizontal
    ? { x: desc.centralBar.x + u, z: desc.centralBar.z + v }
    : { x: desc.centralBar.x + v, z: desc.centralBar.z + u };
  w.spineA = w.toWorld(0, w.vC);
  w.spineB = w.toWorld(w.uLen, w.vC);
}

function endWorld(desc, u, v) {
  return desc.horizontal
    ? { x: desc.fullBar.x + u, z: desc.fullBar.z + v }
    : { x: desc.fullBar.x + v, z: desc.fullBar.z + u };
}

// Add direct end doors or transverse branch geometry to an existing graph.
// Apartment thresholds are door keys, not circulation nodes. The optional
// circulation list lets the gallery audit distinguish a real dead end from a
// door leaf at the end of an otherwise valid route.
function linkEndZones(wings, node, edge, doorKeys, circulationKeys = null) {
  for (const w of wings) {
    const desc = w.endDesc;
    if (!desc) continue;
    for (const zone of [desc.start, desc.end]) {
      if (!zone) continue;
      const baseKey = node(zone.atStart ? w.spineA : w.spineB);
      if (circulationKeys) circulationKeys.push(baseKey);
      if (zone.mode === "direct") {
        const doorU = zone.atStart ? zone.zoneD : desc.uLen - zone.zoneD;
        for (const unit of zone.units) {
          const doorV = Math.max(unit.a, Math.min(unit.a + unit.w, w.vC));
          const doorKey = node(endWorld(desc, doorU, doorV));
          edge(baseKey, doorKey, Math.abs(doorV - w.vC));
          doorKeys.push(doorKey);
        }
        continue;
      }
      const junctionU = zone.atStart ? zone.zoneD - zone.circW / 2 : desc.uLen - zone.zoneD + zone.circW / 2;
      const junctionKey = node(endWorld(desc, junctionU, w.vC));
      if (circulationKeys) circulationKeys.push(junctionKey);
      edge(baseKey, junctionKey, zone.circW / 2);
      const vs = new Set([0, desc.vLen, w.vC]);
      zone.units.forEach((unit) => vs.add(unit.a + unit.w / 2));
      const sorted = [...vs].sort((a, b) => a - b).filter((v, i, arr) => i === 0 || v - arr[i - 1] > 0.05);
      let prevKey = null, prevV = 0;
      for (const v of sorted) {
        const k = node(endWorld(desc, junctionU, v));
        if (circulationKeys) circulationKeys.push(k);
        if (prevKey !== null) edge(prevKey, k, v - prevV);
        prevKey = k; prevV = v;
      }
      const doorU = zone.atStart ? zone.aptD : desc.uLen - zone.aptD;
      for (const unit of zone.units) {
        const v = unit.a + unit.w / 2;
        const doorKey = node(endWorld(desc, doorU, v));
        const branchKey = node(endWorld(desc, junctionU, v));
        edge(doorKey, branchKey, zone.circW / 2);
        doorKeys.push(doorKey);
      }
    }
  }
}

function endLocalRects(desc, zone, typology) {
  const rects = [];
  const aptU = zone.atStart ? 0 : desc.uLen - zone.aptD;
  for (const unit of zone.units) rects.push({ u: aptU, v: unit.a, wu: zone.aptD, dv: unit.w,
    kind: "apt", fac: "v", side: zone.atStart ? "min" : "max", end: true,
    ...(unit.moduleWidths?.length ? { moduleWidths: [...unit.moduleWidths], moduleCount: unit.moduleCount } : {}) });
  for (const residual of zone.residuals) rects.push({ u: aptU, v: residual.a, wu: zone.aptD, dv: residual.w, kind: "residual", end: true });
  if (zone.mode === "branch") {
    const circU = zone.atStart ? zone.aptD : desc.uLen - zone.aptD - zone.circW;
    rects.push({ u: circU, v: 0, wu: zone.circW, dv: desc.vLen, kind: typology, end: true });
  }
  return rects;
}

function appendEndRects(rects, endPlan, typology) {
  let added = 0;
  for (const desc of endPlan) {
    for (const zone of [desc.start, desc.end]) {
      if (!zone) continue;
      const local = endLocalRects(desc, zone, typology);
      rects.push(...mapRects(desc.fullBar, desc.horizontal, local));
      added += zone.units.length;
    }
  }
  return added;
}

// Free-width facade splitting can accumulate a few centimetres of rounding.
// Clip only the central wing rects when end zones are active; connector
// junctions are not clipped.
function clipWingRects(rects, bar) {
  return rects.map((r) => {
    const x0 = Math.max(r.x, bar.x), z0 = Math.max(r.z, bar.z);
    const x1 = Math.min(r.x + r.w, bar.x + bar.w), z1 = Math.min(r.z + r.d, bar.z + bar.d);
    return { ...r, x: x0, z: z0, w: Math.max(0, x1 - x0), d: Math.max(0, z1 - z0) };
  }).filter((r) => r.w > 0.01 && r.d > 0.01);
}

function endStats(endPlan) {
  const zones = endPlan.flatMap((d) => [d.start, d.end]).filter(Boolean);
  return {
    zones: zones.length,
    direct: zones.filter((z) => z.mode === "direct").length,
    branch: zones.filter((z) => z.mode === "branch").length,
    units: zones.reduce((s, z) => s + z.units.length, 0),
    deadEndOk: zones.every((z) => z.mode === "direct" || z.deadEnd <= DEAD_END + 1e-9),
    maxDeadEnd: zones.length ? Math.max(...zones.map((z) => z.mode === "direct" ? 0 : z.deadEnd)) : 0,
    minDepth: zones.length ? Math.min(...zones.map((z) => z.aptD)) : Infinity,
  };
}

// ---------------------------------------------------------------------------
// OBJ parsing: actual footprint from projected triangles rasterized on a
// grid, then merged into rectangular wings. Y = up. No bounding-box layouts.
// ---------------------------------------------------------------------------
function parseOBJ(text, name) {
  const verts = [];
  const faces = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("v ")) {
      const p = line.trim().split(/\s+/).map(Number);
      if (p.length >= 4 && p.slice(1, 4).every((n) => isFinite(n))) verts.push([p[1], p[2], p[3]]);
    } else if (line.startsWith("f ")) {
      const idx = line.trim().split(/\s+/).slice(1).map((t) => {
        const n = parseInt(t.split("/")[0], 10);
        return n < 0 ? verts.length + n : n - 1;
      });
      if (idx.length >= 3 && idx.every((i) => i >= 0 && i < verts.length)) faces.push(idx);
    }
  }
  if (!verts.length) throw new Error("no vertices");

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, y, z] of verts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  let scale = 1;
  if (Math.max(maxX - minX, maxZ - minZ, maxY - minY) > 300) scale = 0.001; // mm heuristic
  const xs = verts.map((v) => (v[0] - minX) * scale);
  const zs = verts.map((v) => (v[2] - minZ) * scale);
  const w = (maxX - minX) * scale, d = (maxZ - minZ) * scale, h = (maxY - minY) * scale;

  const cell = Math.max(0.5, Math.max(w, d) / 300);
  const nx = Math.max(1, Math.ceil(w / cell));
  const nz = Math.max(1, Math.ceil(d / cell));
  const occ = new Uint8Array(nx * nz);

  for (const f of faces) {
    for (let t = 1; t + 1 < f.length; t++) {
      const tri = [f[0], f[t], f[t + 1]].map((i) => [xs[i], zs[i]]);
      const [a, b, c] = tri;
      const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(det) < 1e-12) continue; // degenerate projection (side faces)
      const i0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) / cell));
      const i1 = Math.min(nx - 1, Math.ceil(Math.max(a[0], b[0], c[0]) / cell));
      const j0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) / cell));
      const j1 = Math.min(nz - 1, Math.ceil(Math.max(a[1], b[1], c[1]) / cell));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const px = (i + 0.5) * cell, pz = (j + 0.5) * cell;
          const l1 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (pz - c[1])) / det;
          const l2 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (pz - c[1])) / det;
          const l3 = 1 - l1 - l2;
          if (l1 >= -1e-9 && l2 >= -1e-9 && l3 >= -1e-9) occ[j * nx + i] = 1;
        }
      }
    }
  }

  // Merge occupied cells into rectangles: identical horizontal runs in
  // consecutive rows are joined into one wing.
  const raw = [];
  const active = new Map();
  for (let j = 0; j < nz; j++) {
    const runs = [];
    let i = 0;
    while (i < nx) {
      if (occ[j * nx + i]) {
        let k = i;
        while (k < nx && occ[j * nx + k]) k++;
        runs.push([i, k]);
        i = k;
      } else i++;
    }
    const keys = new Set(runs.map(([a, b]) => a + ":" + b));
    for (const [k, r] of active) {
      if (!keys.has(k)) { raw.push(r); active.delete(k); }
    }
    for (const [a, b] of runs) {
      const k = a + ":" + b;
      if (active.has(k)) active.get(k).z1 = j + 1;
      else active.set(k, { x0: a, x1: b, z0: j, z1: j + 1 });
    }
  }
  for (const r of active.values()) raw.push(r);

  let bars = raw
    .map((r) => ({ x: r.x0 * cell, z: r.z0 * cell, w: (r.x1 - r.x0) * cell, d: (r.z1 - r.z0) * cell }))
    .filter((r) => r.w >= 2.5 && r.d >= 2.5);
  const fallback = bars.length === 0; // no usable faces: bare bounding box
  if (fallback) bars = [{ x: 0, z: 0, w, d }];
  bars.sort((a, b) => b.w * b.d - a.w * a.d);
  if (bars.length > 16) bars = bars.slice(0, 16);
  const bx = Math.min(...bars.map((r) => r.x));
  const bz = Math.min(...bars.map((r) => r.z));
  bars.forEach((r) => { r.x = round1(r.x - bx); r.z = round1(r.z - bz); r.w = round1(r.w); r.d = round1(r.d); });
  const W = round1(Math.max(...bars.map((r) => r.x + r.w)));
  const D = round1(Math.max(...bars.map((r) => r.z + r.d)));
  return { bars, h: round1(h), W, D, source: name, fallback };
}

// ---------------------------------------------------------------------------
// Wing-level generators, in bar-local coordinates:
// u = along the long axis (facade), v = across the wing.
// Rect: { u, v, wu, dv, kind, fac, label?, overlay? }
// ---------------------------------------------------------------------------
function rowBar(uLen, vLen, rand, modular, program = null, settings = {}, bar = null, horizontal = true, fixed = null) {
  const rects = [];
  let aptDepth = vLen, garden = 0;
  if (modular) {
    aptDepth = chooseModuleDepth(settings, rand, fixed?.depth ?? null);
    garden = vLen - aptDepth;
    if (garden < -1e-9) return { rects, feasible: false, maxTravel: 0, minDepth: 0 };
  }
  if (exactModuleMode(settings, modular)) {
    const split = splitWidths(rand, uLen, true, minimumWidthFor(settings, true, 4.8), aptDepth, program, settings);
    const widths = split.widths;
    const moduleGroups = split.moduleGroups || widths.map((width) => [width]);
    const used = sumDimensions(widths);
    const start = (uLen - used) / 2;
    if (!widths.length) {
      rects.push({ u: 0, v: 0, wu: uLen, dv: aptDepth, kind: "residual" });
    } else {
      if (start > 0.05) rects.push({ u: 0, v: 0, wu: start, dv: aptDepth, kind: "residual" });
      if (uLen - start - used > 0.05) rects.push({ u: start + used, v: 0, wu: uLen - start - used, dv: aptDepth, kind: "residual" });
      let u = start;
      widths.forEach((width, index) => {
        const modules = moduleGroups[index] || [width];
        rects.push({ u, v: 0, wu: width, dv: aptDepth, kind: "apt", fac: "u", side: "min", label: `house ${index + 1}`, moduleWidths: [...modules], moduleCount: modules.length });
        u += width;
      });
    }
    if (garden > 0.05) rects.push({ u: 0, v: aptDepth, wu: uLen, dv: garden, kind: "residual" });
    return { rects, feasible: widths.length > 0, maxTravel: 0, minDepth: widths.length ? aptDepth : 0 };
  }
  let plotW = null;
  if (program) {
    const options = programWidthOptions(aptDepth, modular, modular ? minimumWidthFor(settings, true, 6) : 4.8, program, settings)
      .filter((option) => option.width <= uLen + 1e-9);
    plotW = weightedWidthOption(options, rand)?.width ?? null;
  }
  if (!plotW) {
    const exact = exactWidthsFor(settings, modular).filter((width) => width <= uLen + 1e-9);
    const choices = modular ? (exact.length ? exact : [6, 9]) : [4.8, 5.4, 6.0];
    plotW = choices[Math.floor(rand() * choices.length)] ?? null;
  }
  if (!plotW || plotW > uLen + 1e-9) return { rects, feasible: false, maxTravel: 0, minDepth: 0 };
  const count = Math.max(1, program && !modular ? Math.round(uLen / plotW) : Math.floor(uLen / plotW));
  if (modular) {
    const used = count * plotW;
    const start = (uLen - used) / 2;
    if (start > 0.05) rects.push({ u: 0, v: 0, wu: start, dv: aptDepth, kind: "residual" });
    if (uLen - start - used > 0.05) rects.push({ u: start + used, v: 0, wu: uLen - start - used, dv: aptDepth, kind: "residual" });
    for (let i = 0; i < count; i++) {
      rects.push({ u: start + i * plotW, v: 0, wu: plotW, dv: aptDepth, kind: "apt", fac: "u", side: "min", label: `house ${i + 1}` });
    }
  } else {
    const actualW = uLen / count;
    const grid = gridContext(settings, bar, horizontal);
    const widths = grid?.bar && grid.snapGrid
      ? snapWidthsToStructuralGrid(Array.from({ length: count }, () => actualW), 0, bar, horizontal, "u", 4.8, grid.gridSize)
      : Array.from({ length: count }, () => actualW);
    let u = 0;
    widths.forEach((width, i) => {
      rects.push({ u, v: 0, wu: width, dv: vLen, kind: "apt", fac: "u", side: "min", label: `house ${i + 1}` });
      u += width;
    });
  }
  if (garden > 0.05) rects.push({ u: 0, v: aptDepth, wu: uLen, dv: garden, kind: "residual" });
  return { rects, feasible: true, maxTravel: 0, minDepth: aptDepth };
}

// ---------------------------------------------------------------------------
// Corridor typology: one joined corridor network across all touching wings.
// Stairs are placed globally on the network (shared where wings meet) and are
// offset into ONE apartment band, so the opposite band can continue past them.
// ---------------------------------------------------------------------------
function barsTouch(a, b) {
  const eps = 1e-6;
  const zOv = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z);
  const xOv = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  if (zOv >= 1 && (Math.abs(a.x + a.w - b.x) < eps || Math.abs(b.x + b.w - a.x) < eps)) return true;
  if (xOv >= 1 && (Math.abs(a.z + a.d - b.z) < eps || Math.abs(b.z + b.d - a.z) < eps)) return true;
  return false;
}

// Closest points between two segments (world XZ).
function closestPoints(p1, q1, p2, q2) {
  const d1 = { x: q1.x - p1.x, z: q1.z - p1.z };
  const d2 = { x: q2.x - p2.x, z: q2.z - p2.z };
  const r = { x: p1.x - p2.x, z: p1.z - p2.z };
  const a = d1.x * d1.x + d1.z * d1.z;
  const e = d2.x * d2.x + d2.z * d2.z;
  const f = d2.x * r.x + d2.z * r.z;
  const c = d1.x * r.x + d1.z * r.z;
  const b = d1.x * d2.x + d1.z * d2.z;
  const denom = a * e - b * b;
  let s = denom > 1e-12 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0;
  let t = e > 1e-12 ? (b * s + f) / e : 0;
  if (t < 0) { t = 0; s = a > 1e-12 ? Math.max(0, Math.min(1, -c / a)) : 0; }
  else if (t > 1) { t = 1; s = a > 1e-12 ? Math.max(0, Math.min(1, (b - c) / a)) : 0; }
  const pa = { x: p1.x + d1.x * s, z: p1.z + d1.z * s };
  const pb = { x: p2.x + d2.x * t, z: p2.z + d2.z * t };
  return [pa, pb, Math.hypot(pa.x - pb.x, pa.z - pb.z)];
}

function genCorridorJoined(bars, floorsN, rand, modular, needLift, fixedAccess, endApts = true, endRand = rand, program = null, settings = {}) {
  const fullBars = bars;
  // 1. Geometry per wing.
  const wings = [];
  let feasible = true;
  for (const [bi, bar] of bars.entries()) {
    const horizontal = bar.w >= bar.d;
    const uLen = horizontal ? bar.w : bar.d;
    const vLen = horizontal ? bar.d : bar.w;
    let depthA, depthB, corrW;
    if (modular) {
      depthA = chooseModuleDepth(settings, rand, fixedModuleDepth(fixedAccess, bi));
      depthB = depthA;
      corrW = vLen - 2 * depthA;
    } else { corrW = CORR_W; depthA = (vLen - corrW) / 2; depthB = depthA; }
    const w = { bar, horizontal, uLen, vLen, depthA, depthB, corrW, corrV: depthA, stairs: [] };
    w.feasible = corrW > 0.05 && corrW >= MIN_CORR - 1e-9 && corrW <= 4 + 1e-9 &&
      Math.min(depthA, depthB) >= depthNormFor(settings, modular, 5) - 1e-9;
    if (!w.feasible) feasible = false;
    const vC = w.corrV + corrW / 2;
    w.vC = vC;
    w.toWorld = (u, v) => horizontal ? { x: bar.x + u, z: bar.z + v } : { x: bar.x + v, z: bar.z + u };
    w.spineA = w.toWorld(0, vC);
    w.spineB = w.toWorld(uLen, vC);
    wings.push(w);
  }
  const endPlan = planEndZones(fullBars, wings, "corridor", modular, endApts, endRand, fixedAccess ? fixedAccess.endZones : null, settings, program);
  bars = endPlan.map((d) => d.centralBar);
  wings.forEach((w, i) => setCentralWing(w, endPlan[i]));
  const ends = endStats(endPlan);
  const localU = (w, p) => {
    const dx = w.spineB.x - w.spineA.x, dz = w.spineB.z - w.spineA.z;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1e-9) return 0;
    const t = ((p.x - w.spineA.x) * dx + (p.z - w.spineA.z) * dz) / len2;
    return Math.max(0, Math.min(w.uLen, t * w.uLen));
  };
  const spineDist = (w, p) => {
    const dx = w.spineB.x - w.spineA.x, dz = w.spineB.z - w.spineA.z;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1e-9) return Math.hypot(p.x - w.spineA.x, p.z - w.spineA.z);
    const t = Math.max(0, Math.min(1, ((p.x - w.spineA.x) * dx + (p.z - w.spineA.z) * dz) / len2));
    return Math.hypot(p.x - (w.spineA.x + t * dx), p.z - (w.spineA.z + t * dz));
  };

  // 2. Connectors between the spines of touching wings.
  const connectors = [];
  for (let i = 0; i < wings.length; i++) {
    for (let j = i + 1; j < wings.length; j++) {
      if (!wings[i].feasible || !wings[j].feasible) continue;
      if (!barsTouch(wings[i].bar, wings[j].bar)) continue;
      const [pa, pb, dist] = closestPoints(wings[i].spineA, wings[i].spineB, wings[j].spineA, wings[j].spineB);
      connectors.push({ a: pa, b: pb, dist, w1: i, w2: j });
    }
  }

  // 3. Network graph: spine samples + connector edges.
  const nodes = new Map();
  const keyOf = (p) => `${Math.round(p.x * 10)}:${Math.round(p.z * 10)}`;
  const node = (p) => {
    const k = keyOf(p);
    if (!nodes.has(k)) nodes.set(k, { x: p.x, z: p.z, adj: [] });
    return k;
  };
  const edge = (k1, k2, len) => {
    if (k1 === k2) return;
    nodes.get(k1).adj.push({ to: k2, w: len });
    nodes.get(k2).adj.push({ to: k1, w: len });
  };
  const doorKeys = [], candKeys = [];
  const candStep = ends.zones ? 10 : 26;
  wings.forEach((w, wi) => {
    if (!w.feasible) return;
    const us = new Set([0, w.uLen]);
    for (let u = 2; u < w.uLen; u += 2) us.add(u);
    for (let u = candStep; u < w.uLen; u += candStep) us.add(u);
    for (const c of connectors) {
      if (c.w1 === wi) us.add(localU(w, c.a));
      if (c.w2 === wi) us.add(localU(w, c.b));
    }
    // Vertical continuity: fixed stairs from the lower band get graph nodes.
    if (fixedAccess) for (const s of fixedAccess.stairs) if (s.bar === wi) us.add(s.u);
    const sorted = [...us].sort((a, b) => a - b).filter((u, i, arr) => i === 0 || u - arr[i - 1] > 0.05);
    let prevKey = null, prevU = 0;
    for (const u of sorted) {
      const k = node(w.toWorld(u, w.vC));
      if (prevKey !== null) edge(prevKey, k, u - prevU);
      prevKey = k; prevU = u;
      if (u % 2 === 0 || u === w.uLen) doorKeys.push(k);
      if (u === 0 || u === w.uLen || u % candStep === 0 || [...connectors].some((c) =>
        (c.w1 === wi && Math.abs(localU(w, c.a) - u) < 0.05) || (c.w2 === wi && Math.abs(localU(w, c.b) - u) < 0.05))) candKeys.push(k);
    }
  });
  for (const c of connectors) edge(node(c.a), node(c.b), c.dist);
  linkEndZones(wings, node, edge, doorKeys);

  // 4. Stair placement after Bbl §4.7.6 (art. 4.69-4.73):
  //    a) every dead-end corridor node gets a stair (no long dead ends);
  //    b) every apartment door must reach TWO stairs within MAX_TRAVEL,
  //       i.e. escape in two independent directions.
  const dijkstra = (src) => {
    const dist = new Map(), visited = new Set();
    for (const k of nodes.keys()) dist.set(k, Infinity);
    dist.set(src, 0);
    for (;;) {
      let u = null, best = Infinity;
      for (const [k, d] of dist) if (!visited.has(k) && d < best) { best = d; u = k; }
      if (u === null) break;
      visited.add(u);
      for (const e of nodes.get(u).adj) if (dist.get(e.to) > best + e.w) dist.set(e.to, best + e.w);
    }
    return dist;
  };
  // Fixed stairs from the lower band (split-level vertical continuity).
  const fixedKeys = fixedAccess ? fixedAccess.stairs.map((s) => node(wings[s.bar].toWorld(s.u, wings[s.bar].vC))) : null;
  const fixedByKey = fixedKeys ? new Map(fixedKeys.map((k, i) => [k, fixedAccess.stairs[i]])) : null;
  const candUnique = [...new Set([...candKeys, ...(fixedKeys || [])])];
  const doors = [...new Set(doorKeys)];
  const dists = new Map(candUnique.map((k) => [k, dijkstra(k)]));
  const deadEnds = [...nodes.keys()].filter((k) => nodes.get(k).adj.length === 1 && candUnique.includes(k));
  const selected = fixedKeys ? [...new Set(fixedKeys)] : [...new Set(deadEnds)];
  const coverCount = new Map(doors.map((d) => [d, 0]));
  const recount = () => {
    for (const d of doors) {
      let c = 0;
      for (const k of selected) if ((dists.get(k)?.get(d) ?? Infinity) <= MAX_TRAVEL + 1e-9) c++;
      coverCount.set(d, c);
    }
  };
  recount();
  let guard = 0;
  while (!fixedKeys && [...coverCount.values()].some((c) => c < 2) && guard++ < 60) {
    let bestK = null, bestScore = 0;
    for (const k of candUnique) {
      if (selected.includes(k)) continue;
      let score = 0;
      for (const d of doors) {
        if (coverCount.get(d) >= 2) continue;
        if ((dists.get(k).get(d) ?? Infinity) <= MAX_TRAVEL + 1e-9) score += 2 - coverCount.get(d);
      }
      if (score > bestScore) { bestScore = score; bestK = k; }
    }
    if (!bestK) break;
    selected.push(bestK);
    recount();
  }
  const travelOf = (d) => selected.map((k) => dists.get(k)?.get(d) ?? Infinity).sort((a, b) => a - b);
  const maxTravel = doors.length ? Math.max(...doors.map((d) => travelOf(d)[0] ?? Infinity)) : 0;
  const maxTravel2 = doors.length ? Math.max(...doors.map((d) => travelOf(d)[1] ?? Infinity)) : 0;

  // 5. Connected components; one lift per component, at its middle stair.
  const compOf = new Map();
  let compId = 0;
  for (const k of nodes.keys()) {
    if (compOf.has(k)) continue;
    const queue = [k];
    compOf.set(k, compId);
    while (queue.length) {
      const u = queue.pop();
      for (const e of nodes.get(u).adj) {
        if (!compOf.has(e.to)) { compOf.set(e.to, compId); queue.push(e.to); }
      }
    }
    compId++;
  }
  const liftAt = new Set();
  if (needLift && fixedKeys) {
    // Upper band: the lift stays exactly where the lower band put it.
    fixedAccess.stairs.forEach((s, i) => { if (s.lift) liftAt.add(fixedKeys[i]); });
  } else if (needLift) {
    const comps = new Map();
    for (const k of selected) {
      const c = compOf.get(k);
      if (!comps.has(c)) comps.set(c, []);
      comps.get(c).push(k);
    }
    // Prefer a stair inside a wing that reaches the top floor, so the lift
    // shaft can continue through all levels on split-level volumes.
    const maxF = maxFloors(bars, floorsN);
    const inPersistent = (p) => bars.some((b) => floorsOf(b, floorsN) === maxF &&
      p.x >= b.x - 1e-6 && p.x <= b.x + b.w + 1e-6 && p.z >= b.z - 1e-6 && p.z <= b.z + b.d + 1e-6);
    for (const [c, keys] of comps) {
      const compDoors = doors.filter((d) => compOf.get(d) === c);
      const pool = keys.filter((k) => inPersistent(nodes.get(k)));
      const useKeys = pool.length ? pool : keys;
      let bestK = null, bestMax = Infinity;
      for (const k of useKeys) {
        const mx = Math.max(...compDoors.map((d) => dists.get(k)?.get(d) ?? Infinity));
        if (mx < bestMax) { bestMax = mx; bestK = k; }
      }
      if (bestK) liftAt.add(bestK);
    }
  }

  // 6. Assign each stair to the nearest wing, offset to a seeded side.
  for (const k of selected) {
    if (fixedByKey && fixedByKey.has(k)) {
      // Upper band: same wing, position and side. Never inherit an optional
      // lift after the setting has been switched off; mandatory lifts remain.
      const s = fixedByKey.get(k);
      wings[s.bar].stairs.push({ u: s.u, side: s.side, lift: needLift && s.lift });
      continue;
    }
    const p = nodes.get(k);
    let bestW = null, bestD = Infinity;
    for (const w of wings) {
      if (!w.feasible) continue;
      const d = spineDist(w, p);
      if (d < bestD) { bestD = d; bestW = w; }
    }
    if (bestW) bestW.stairs.push({ u: localU(bestW, p), side: rand() < 0.5 ? "A" : "B", lift: liftAt.has(k) });
  }

  // 7. Rects per wing: continuous corridor with circulation -> entrance
  // portal -> shaft. Stairs and lifts are recessed toward the facade; the
  // lift portal + shaft use 3 m of frontage instead of the old 6 m row.
  let rects = [];
  let minCommW = Infinity, minDepth = Infinity;
  let moduleGridOk = true, moduleGridWings = 0, moduleAlignmentPairs = 0;
  let recoveredPortalArea = 0, extendedPortals = 0, residualArea = 0;
  const moduleGridSides = new Set();
  for (const [wi, w] of wings.entries()) {
    if (!w.feasible) continue;
    minCommW = Math.min(minCommW, w.corrW);
    minDepth = Math.min(minDepth, w.depthA, w.depthB);
    const local = [{ u: 0, v: w.corrV, wu: w.uLen, dv: w.corrW, kind: "corridor" }];
    const blocksA = [], blocksB = [];
    const bandD = (sideA) => sideA ? w.depthA : w.depthB;
    const addAccess = (sideA, u0, wu, entranceKind, shaftKind, shaftLabel) => {
      const d = bandD(sideA);
      const portalD = Math.max(0, Math.min(PORTAL_D, d - BLOCK_D));
      const corrEdge = sideA ? w.depthA : w.corrV + w.corrW;
      const entranceV = sideA ? corrEdge - portalD : corrEdge;
      const shaftV = sideA ? corrEdge - portalD - BLOCK_D : corrEdge + portalD;
      if (portalD > 0.05) local.push({ u: u0, v: entranceV, wu, dv: portalD, kind: entranceKind, label: "P" });
      local.push({ u: u0, v: shaftV, wu, dv: BLOCK_D, kind: shaftKind, label: shaftLabel });
      const rear = d - portalD - BLOCK_D;
      if (rear > 0.05) local.push({ u: u0, v: sideA ? 0 : corrEdge + portalD + BLOCK_D, wu, dv: rear, kind: "residual" });
    };
    for (const s of w.stairs) {
      const sideA = s.side === "A";
      const totalW = s.lift ? STAIR_W + LOBBY_W : STAIR_W;
      const u0 = Math.max(0, Math.min(w.uLen - totalW, s.u - STAIR_W / 2));
      (sideA ? blocksA : blocksB).push({ x: u0, w: STAIR_W });
      addAccess(sideA, u0, STAIR_W, "portal", "stair", "S");
      if (s.lift) {
        // Opposite band: lobby against the corridor, lift directly behind it.
        const oA = !sideA;
        (oA ? blocksA : blocksB).push({ x: u0 + STAIR_W, w: LOBBY_W });
        addAccess(oA, u0 + STAIR_W, LOBBY_W, "lobby", "lift", "L");
      }
    }
    blocksA.sort((a, b) => a.x - b.x);
    blocksB.sort((a, b) => a.x - b.x);
    const gridA = gridContext(settings, w.bar, w.horizontal);
    const gridB = gridContext(settings, w.bar, w.horizontal);
    if (exactModuleMode(settings, modular)) {
      const fixedGrid = fixedAccess?.moduleDepths?.find((entry) => entry.bar === wi)?.modules;
      w.moduleGrid = Array.isArray(fixedGrid) ? fixedGrid : moduleGridForLength(w.uLen, rand, settings);
      gridA.moduleGrid = gridB.moduleGrid = w.moduleGrid;
      moduleGridWings++;
    }
    for (const [a, b] of segmentsBetween(w.uLen, blocksA)) fillBand(rand, local, "u", a, b - a, 0, w.depthA, modular, "min", MIN_CORR, program, gridA);
    for (const [a, b] of segmentsBetween(w.uLen, blocksB)) fillBand(rand, local, "u", a, b - a, w.corrV + w.corrW, w.depthB, modular, "max", MIN_CORR, program, gridB);
    const recoveryBlocks = connectors.flatMap((connector) => {
      const blocks = [];
      if (connector.w1 === wi) { const u = localU(w, connector.a); blocks.push([u - CORR_W / 2, u + CORR_W / 2]); }
      if (connector.w2 === wi) { const u = localU(w, connector.b); blocks.push([u - CORR_W / 2, u + CORR_W / 2]); }
      return blocks;
    });
    const recovery = recoverPortalSlivers(local, w.uLen, recoveryBlocks);
    recoveredPortalArea += recovery.recoveredArea;
    extendedPortals += recovery.extendedPortals;
    residualArea += local.filter((rect) => rect.kind === "residual").reduce((sum, rect) => sum + rect.wu * rect.dv, 0);
    if (w.moduleGrid) {
      const gridCuts = w.moduleGrid.flatMap((module) => [module.u, module.u + module.width]);
      local.filter((rect) => rect.kind === "apt" && rect.fac === "u").forEach((rect) => {
        moduleGridSides.add(`${wi}:${rect.side}`);
        const cuts = [rect.u];
        (rect.moduleWidths?.length ? rect.moduleWidths : [rect.wu]).forEach((width) => cuts.push(cuts[cuts.length - 1] + width));
        if (cuts.some((cut) => !gridCuts.some((gridCut) => Math.abs(cut - gridCut) <= 0.051))) moduleGridOk = false;
      });
      const oppositeAlignment = auditOppositeModuleAlignment(local);
      moduleAlignmentPairs += oppositeAlignment.comparisons;
      if (!oppositeAlignment.ok) moduleGridOk = false;
    }
    const wingRects = mapRects(w.bar, w.horizontal, local);
    rects = rects.concat(ends.zones ? clipWingRects(wingRects, w.bar) : wingRects);
  }

  // 8. Connector corridor rects; apartments in the way become structure.
  const connRects = connectors.filter((c) => c.dist > 0.3).map((c) => {
    const x0 = Math.min(c.a.x, c.b.x), x1 = Math.max(c.a.x, c.b.x);
    const z0 = Math.min(c.a.z, c.b.z), z1 = Math.max(c.a.z, c.b.z);
    return { x: x0 - CORR_W / 2, z: z0 - CORR_W / 2, w: x1 - x0 + CORR_W, d: z1 - z0 + CORR_W, kind: "corridor" };
  });
  rects = rects.concat(connRects);
  let accessRemoved = 0;
  rects = rects.map((r) => {
    if (r.kind !== "apt") return r;
    for (const c of connRects) {
      const ox = Math.min(r.x + r.w, c.x + c.w) - Math.max(r.x, c.x);
      const oz = Math.min(r.z + r.d, c.z + c.d) - Math.max(r.z, c.z);
      if (ox > 0 && oz > 0 && ox * oz > 0.5) { accessRemoved++; return { ...r, kind: "residual", label: "access" }; }
    }
    return r;
  });

  // 9. Add the planned end zones, then judge every unit against the FULL
  // volume (the central bars alone would make internal end walls look exterior).
  const endUnitsAdded = appendEndRects(rects, endPlan, "corridor");
  minDepth = Math.min(minDepth, ends.minDepth);
  let removed = 0;
  rects = rects.map((r) => {
    if (r.kind !== "apt") return r;
    if (!hasWindow(r, fullBars)) { removed++; return { ...r, kind: "residual", label: "no window" }; }
    return r;
  });
  const apts = rects.filter((r) => r.kind === "apt").length;
  const endEscapeOk = !ends.zones || (maxTravel <= MAX_TRAVEL + 1e-9 && maxTravel2 <= MAX_TRAVEL + 1e-9 && ends.deadEndOk);
  feasible = feasible && apts > 0 && endEscapeOk;

  const checks = [
    { label: `Escape travel ≤ ${MAX_TRAVEL} m (nearest stair)`, ok: maxTravel <= MAX_TRAVEL + 1e-9, detail: `longest ${maxTravel === Infinity ? "n/a" : maxTravel.toFixed(1)} m` },
    { label: `Second escape direction ≤ ${MAX_TRAVEL} m`, ok: maxTravel2 <= MAX_TRAVEL + 1e-9, detail: maxTravel2 === Infinity ? "not everywhere" : `2nd stair ≤ ${maxTravel2.toFixed(1)} m` },
    { label: "Planned corridor ends with stairs", ok: deadEnds.every((k) => selected.includes(k)), detail: `${deadEnds.length} corridor end${deadEnds.length === 1 ? "" : "s"}, each with a stair` },
    { label: needLift ? (settings.liftRequired ? "Lift present (top floor > 10 m)" : "Lift present (optional setting)") : "Lift not required (≤ 10 m)", ok: true,
      detail: needLift ? "one 3×3 lift behind its entrance portal per circulation" : `optional lift off · top floor ${round1((floorsN - 1) * FLOOR_H)} m` },
    { label: `Corridor width ${MIN_CORR}–4 m`, ok: Number.isFinite(minCommW) && minCommW >= MIN_CORR - 1e-9 && minCommW <= 4 + 1e-9,
      detail: Number.isFinite(minCommW) ? `${round1(minCommW)} m` : "no feasible corridor" },
    { label: `Apartment depth ≥ ${depthNormFor(settings, modular, 5)} m${modular ? " (allowed depths)" : ""}`, ok: Number.isFinite(minDepth) && minDepth >= (depthNormFor(settings, modular, 5)) - 1e-9,
      detail: Number.isFinite(minDepth) ? `${round1(minDepth)} m` : "no feasible apartment band" },
    ...(exactModuleMode(settings, modular) ? [{ label: "Opposite module sides align across the corridor", ok: moduleGridOk && moduleGridWings > 0,
      detail: `${moduleAlignmentPairs} facing pair${moduleAlignmentPairs === 1 ? "" : "s"} aligned · ${moduleGridWings} wing${moduleGridWings === 1 ? "" : "s"} · ${moduleGridSides.size} apartment band${moduleGridSides.size === 1 ? "" : "s"}` }] : []),
    ...(exactModuleMode(settings, modular) || recoveredPortalArea > 0 ? [{ label: "Module fitting and residual recovery", info: true, ok: true,
      detail: `${extendedPortals} entrance portal${extendedPortals === 1 ? "" : "s"} enlarged · ${round1(recoveredPortalArea)} m² slivers reused · ${round1(residualArea)} m² residual remains` }] : []),
    { label: "Daylight: ≥1 edge 100% exterior on every apartment", ok: true, detail: removed ? `${removed} unit${removed === 1 ? "" : "s"} without a fully exterior side → structure` : "all units have a fully exterior side" },
  ];
  if (ends.zones) checks.splice(checks.length - 1, 0,
    { label: "Short-side escape routes", ok: endEscapeOk, detail: `${ends.direct} direct · ${ends.branch} transverse · ${endUnitsAdded} end units` },
    { label: `End branch length ≤ ${DEAD_END} m`, ok: ends.deadEndOk, detail: `longest ${round1(ends.maxDeadEnd)} m · drawn dead-end rule also applies` });
  const note = `${bars.length > 1 ? `Joined corridor network across ${bars.length} wings` : "Double-loaded corridor"} · ${selected.length} stair${selected.length === 1 ? "" : "s"} (incl. every corridor end), offset to one side so the other band continues. Stairs and lifts sit behind entrance portals connected to the corridor, recessed toward the facade. Two escape directions ≤ ${MAX_TRAVEL} m from each door.${accessRemoved ? ` ${accessRemoved} unit(s) lost to corridor branches.` : ""}${ends.zones ? ` Short-side apartments: ${ends.direct} direct end${ends.direct === 1 ? "" : "s"}, ${ends.branch} transverse branch${ends.branch === 1 ? "" : "es"}, ${endUnitsAdded} units.` : ""}`;
  const access = { kind: "corridor", stairs: [], moduleDepths: wings.map((w, wi) => ({ bar: wi, depth: w.depthA, ...(w.moduleGrid ? { modules: w.moduleGrid } : {}) })) };
  if (endApts || ends.zones) access.endZones = endPlan;
  wings.forEach((w, wi) => w.stairs.forEach((s) => access.stairs.push({ bar: wi, u: s.u, side: s.side, lift: s.lift })));
  return { typology: "corridor", label: TYPE_LABEL.corridor, nFloors: maxFloors(bars, floorsN), rects, feasible, maxTravel, checks, note, access, ...(ends.zones ? { endStats: { ...ends, added: endUnitsAdded } } : {}) };
}

// Portico access (portiek): like corridor access, but every wing is a
// DISCONNECTED circulation with ONE central 3 x 3 m stair (incl. landing)
// and no lift. Bbl art. 4.69-4.73 (portiekontsluiting, extra beschermde
// vluchtroute): a single escape stair is only allowed within strict limits:
// variant A: max 6 dwellings on the portiek and highest habitable floor <= 6 m;
// variant B: max 800 m2 GO, each dwelling <= 150 m2, highest floor <= 12.5 m.
function genPortiek(bars, floorsN, rand, modular, fixedAccess, program = null, settings = {}) {
  const topM = (maxFloors(bars, floorsN) - 1) * FLOOR_H;
  let rects = [], feasible = true, maxTravel = 0, minCommW = Infinity, minDepth = Infinity;
  let worstDwellings = 0, worstGO = 0, worstApt = 0, removed = 0;
  let variantAOk = true, variantBOk = true;
  let moduleGridOk = true, moduleGridWings = 0, moduleAlignmentPairs = 0, residualArea = 0;
  const moduleGridSides = new Set();
  const accessWings = [];
  for (const [bi, bar] of bars.entries()) {
    const horizontal = bar.w >= bar.d;
    const uLen = horizontal ? bar.w : bar.d;
    const vLen = horizontal ? bar.d : bar.w;
    let depthA, depthB, corrW;
    if (modular) {
      depthA = chooseModuleDepth(settings, rand, fixedModuleDepth(fixedAccess, bi));
      depthB = depthA;
      corrW = vLen - 2 * depthA;
    } else { corrW = CORR_W; depthA = (vLen - corrW) / 2; depthB = depthA; }
    const corrV = depthA;
    const wFeasible = corrW >= MIN_CORR - 1e-9 && corrW <= 4 + 1e-9 &&
      Math.min(depthA, depthB) >= depthNormFor(settings, modular, 5) - 1e-9;
    if (!wFeasible) { feasible = false; continue; }
    minCommW = Math.min(minCommW, corrW);
    minDepth = Math.min(minDepth, depthA, depthB);
    const local = [{ u: 0, v: corrV, wu: uLen, dv: corrW, kind: "corridor" }];
    // One central 3 x 3 m stair against the corridor, on a seeded side.
    // Upper bands inherit the lower band's side for vertical continuity.
    const fixedW = fixedAccess ? fixedAccess.wings.find((w) => w.bar === bi) : null;
    const sideA = fixedW ? fixedW.side === "A" : rand() < 0.5;
    const su = Math.max(0, Math.min(uLen - STAIR_W, uLen / 2 - STAIR_W / 2));
    const bandV = sideA ? depthA - BLOCK_D : corrV + corrW;
    const rearV = sideA ? 0 : corrV + corrW + BLOCK_D;
    const bandD = sideA ? depthA : depthB;
    local.push({ u: su, v: bandV, wu: STAIR_W, dv: BLOCK_D, kind: "stair", label: "S" });
    const rear = bandD - BLOCK_D;
    if (rear > 0.05) local.push({ u: su, v: rearV, wu: STAIR_W, dv: rear, kind: "residual" });
    const blocksA = sideA ? [{ x: su, w: STAIR_W }] : [];
    const blocksB = sideA ? [] : [{ x: su, w: STAIR_W }];
    const moduleGrid = exactModuleMode(settings, modular)
      ? (Array.isArray(fixedW?.modules) ? fixedW.modules : moduleGridForLength(uLen, rand, settings))
      : null;
    if (moduleGrid) moduleGridWings++;
    accessWings.push({ bar: bi, side: sideA ? "A" : "B", depth: depthA, ...(moduleGrid ? { modules: moduleGrid } : {}) });
    const gridA = gridContext(settings, bar, horizontal);
    const gridB = gridContext(settings, bar, horizontal);
    if (moduleGrid) gridA.moduleGrid = gridB.moduleGrid = moduleGrid;
    for (const [a, b] of segmentsBetween(uLen, blocksA)) fillBand(rand, local, "u", a, b - a, 0, depthA, modular, "min", MIN_CORR, program, gridA);
    for (const [a, b] of segmentsBetween(uLen, blocksB)) fillBand(rand, local, "u", a, b - a, corrV + corrW, depthB, modular, "max", MIN_CORR, program, gridB);
    residualArea += local.filter((rect) => rect.kind === "residual").reduce((sum, rect) => sum + rect.wu * rect.dv, 0);
    if (moduleGrid) {
      const gridCuts = moduleGrid.flatMap((module) => [module.u, module.u + module.width]);
      local.filter((rect) => rect.kind === "apt" && rect.fac === "u").forEach((rect) => {
        moduleGridSides.add(`${bi}:${rect.side}`);
        const cuts = [rect.u];
        (rect.moduleWidths?.length ? rect.moduleWidths : [rect.wu]).forEach((width) => cuts.push(cuts[cuts.length - 1] + width));
        if (cuts.some((cut) => !gridCuts.some((gridCut) => Math.abs(cut - gridCut) <= 0.051))) moduleGridOk = false;
      });
      const oppositeAlignment = auditOppositeModuleAlignment(local);
      moduleAlignmentPairs += oppositeAlignment.comparisons;
      if (!oppositeAlignment.ok) moduleGridOk = false;
    }
    let wingRects = mapRects(bar, horizontal, local);
    wingRects = wingRects.map((r) => {
      if (r.kind !== "apt") return r;
      if (!hasWindow(r, bars)) { removed++; return { ...r, kind: "residual", label: "no window" }; }
      return r;
    });
    rects = rects.concat(wingRects);
    const wingApts = wingRects.filter((r) => r.kind === "apt");
    if (!wingApts.length) { feasible = false; continue; }
    const wingFloors = floorsOf(bar, floorsN);
    const wingTopM = (wingFloors - 1) * FLOOR_H;
    const dwellings = wingApts.length * wingFloors;
    const go = bar.w * bar.d * wingFloors;
    const maxApt = Math.max(...wingApts.map((r) => area(r)));
    // Longest single-route travel: farthest corridor end to the one stair.
    maxTravel = Math.max(maxTravel, Math.max(su + STAIR_W / 2, uLen - su - STAIR_W / 2));
    worstDwellings = Math.max(worstDwellings, dwellings);
    worstGO = Math.max(worstGO, go);
    worstApt = Math.max(worstApt, maxApt);
    const aOk = dwellings <= 6 && wingTopM <= 6 + 1e-9;
    const bOk = go <= 800 + 1e-9 && maxApt <= 150 + 1e-9 && wingTopM <= 12.5 + 1e-9;
    if (!aOk) variantAOk = false;
    if (!bOk) variantBOk = false;
    if (!aOk && !bOk) feasible = false;
  }
  feasible = feasible && rects.some((r) => r.kind === "apt") && (variantAOk || variantBOk);
  const checks = [
    { label: `Single escape route ≤ ${MAX_TRAVEL} m`, ok: maxTravel <= MAX_TRAVEL + 1e-9, detail: `longest ${maxTravel === Infinity ? "n/a" : maxTravel.toFixed(1)} m to the one stair` },
    { label: "Portiek eligibility: variant A or variant B", ok: variantAOk || variantBOk,
      detail: `${variantAOk ? "variant A passes" : "variant A fails"} · ${variantBOk ? "variant B passes" : "variant B fails"}` },
    { label: "Portiek variant A: ≤ 6 dwellings, top floor ≤ 6 m", ok: variantAOk, info: true, detail: `max ${worstDwellings} dwellings/wing, top ${round1(topM)} m` },
    { label: "Portiek variant B: ≤ 800 m² GO, dwelling ≤ 150 m², top ≤ 12.5 m", ok: variantBOk, info: true, detail: `max ${round1(worstGO)} m² GO, largest dwelling ${round1(worstApt)} m², top ${round1(topM)} m` },
    { label: "One stair per wing, no lift", ok: true, detail: `${bars.length} disconnected wing${bars.length === 1 ? "" : "s"}, each with one central 3×3 m stair` },
    { label: `Corridor width ${MIN_CORR}–4 m`, ok: Number.isFinite(minCommW) && minCommW >= MIN_CORR - 1e-9 && minCommW <= 4 + 1e-9,
      detail: Number.isFinite(minCommW) ? `${round1(minCommW)} m` : "no feasible corridor" },
    { label: `Apartment depth ≥ ${depthNormFor(settings, modular, 5)} m${modular ? " (allowed depths)" : ""}`, ok: Number.isFinite(minDepth) && minDepth >= (depthNormFor(settings, modular, 5)) - 1e-9,
      detail: Number.isFinite(minDepth) ? `${round1(minDepth)} m` : "no feasible apartment band" },
    ...(exactModuleMode(settings, modular) ? [{ label: "Opposite module sides align across the corridor", ok: moduleGridOk && moduleGridWings > 0,
      detail: `${moduleAlignmentPairs} facing pair${moduleAlignmentPairs === 1 ? "" : "s"} aligned · ${moduleGridWings} wing${moduleGridWings === 1 ? "" : "s"} · ${moduleGridSides.size} apartment band${moduleGridSides.size === 1 ? "" : "s"}` }] : []),
    ...(exactModuleMode(settings, modular) ? [{ label: "Module fitting and residual recovery", info: true, ok: true,
      detail: `shared exact-module sequence · ${round1(residualArea)} m² residual remains where whole modules do not fit` }] : []),
    { label: "Daylight: ≥1 edge 100% exterior on every apartment", ok: true, detail: removed ? `${removed} unit${removed === 1 ? "" : "s"} without a fully exterior side → structure` : "all units have a fully exterior side" },
  ];
  const note = `Portiekontsluiting: each wing is a separate circulation with one central 3×3 m stair and no lift. A single escape stair is only permitted within the Bbl portiek limits (art. 4.69-4.73): ${variantAOk ? "variant A passes" : "variant A fails"}, ${variantBOk ? "variant B passes" : "variant B fails"}. The general dead-end heuristic is excepted for portiek; single-route travel and eligibility remain enforced.`;
  return { typology: "portiek", label: TYPE_LABEL.portiek, nFloors: maxFloors(bars, floorsN), rects, feasible, maxTravel, checks, note, access: { kind: "portiek", wings: accessWings } };
}

function galleryBar(uLen, vLen, rand, modular, flip, fixed, program = null, settings = {}, bar = null, horizontal = true, recoveryBlocks = []) {
  let rects = [];
  let aptDepth, galW;
  if (modular) {
    aptDepth = fixed?.aptDepth ?? chooseModuleDepth(settings, rand, fixed?.depth ?? null);
    galW = vLen - aptDepth;  // the gallery absorbs the residual depth
  } else {
    galW = GAL_W;
    aptDepth = vLen - galW;
  }
  if (galW <= 0.05) return { rects: [], feasible: false, maxTravel: Infinity, minDepth: 0, galW, stairs: [], aptDepth: 0, flip };
  rects.push({ u: 0, v: 0, wu: uLen, dv: galW, kind: "gallery" });
  // Gallery -> entrance portal -> 3 x 3 m stair, recessed toward the rear
  // facade. Lifts are added afterwards by genGalleryJoined: one per
  // CONNECTED gallery system, not per wing.
  const portalD = Math.max(0, Math.min(PORTAL_D, aptDepth - BLOCK_D));
  const raw = accessBlocks(uLen);
  const blocks = fixed && fixed.us
    ? fixed.us.map((u) => ({ x: Math.max(0, Math.min(uLen - STAIR_W, u)), w: STAIR_W }))
    : raw.map((b) => ({ x: Math.max(0, Math.min(uLen - STAIR_W, b.x)), w: STAIR_W }));
  for (const b of blocks) {
    if (portalD > 0.05) rects.push({ u: b.x, v: galW, wu: STAIR_W, dv: portalD, kind: "portal", label: "P" });
    rects.push({ u: b.x, v: galW + portalD, wu: STAIR_W, dv: BLOCK_D, kind: "stair", label: "S" });
    const rear = aptDepth - portalD - BLOCK_D;
    if (rear > 0.05) rects.push({ u: b.x, v: galW + portalD + BLOCK_D, wu: b.w, dv: rear, kind: "residual" });
  }
  const segs = segmentsBetween(uLen, blocks);
  let aptWidth = 0;
  for (const [a, b] of segs) {
    // Main windows on the rear facade (side "max"), access from the gallery.
    aptWidth += fillBand(rand, rects, "u", a, b - a, galW, aptDepth, modular, "max", MIN_GAL, program, gridContext(settings, bar, horizontal));
  }
  const recovery = recoverPortalSlivers(rects, uLen, recoveryBlocks);
  if (flip) rects = rects.map((r) => ({ ...r, v: vLen - r.v - r.dv, side: r.side === "min" ? "max" : r.side === "max" ? "min" : r.side }));
  const maxTravel = segs.length ? Math.max(...segs.map(([a, b]) => (b - a) / 2)) : Infinity;
  const feasible = aptDepth >= depthNormFor(settings, modular, 7) - 1e-9 && galW >= MIN_GAL - 1e-9 && galW <= 3.6 + 1e-9 && aptWidth >= 3;
  const stairs = rects.filter((r) => r.kind === "stair");
  return { rects, feasible, maxTravel, minDepth: aptDepth, galW, stairs, aptDepth, portalD, flip, recovery };
}

// Gallery access: touching wings form ONE connected gallery system and share
// a single lift behind its entrance lobby. Stair placement is coordinated across
// the whole system: stairs closer than MIN_STAIR_GAP are merged wherever
// escape coverage (max MAX_TRAVEL m along the gallery network) still holds.
function genGalleryJoined(bars, floorsN, rand, modular, needLift, fixedAccess, endApts = true, endRand = rand, program = null, settings = {}) {
  const fullBars = bars;
  // Pass 1: geometry and gallery side per wing.
  const wings = bars.map((bar, bi) => {
    const horizontal = bar.w >= bar.d;
    const uLen = horizontal ? bar.w : bar.d;
    const vLen = horizontal ? bar.d : bar.w;
    const fixedW = fixedAccess ? fixedAccess.wings.find((w) => w.bar === bi) : null;
    const flip = fixedW ? fixedW.flip : rand() < 0.5;
    const aptDepth = modular ? chooseModuleDepth(settings, rand, fixedModuleDepth(fixedAccess, bi)) : vLen - GAL_W;
    const galW = modular ? vLen - aptDepth : GAL_W;
    const portalD = Math.max(0, Math.min(PORTAL_D, aptDepth - BLOCK_D));
    const w = { bar, bi, horizontal, uLen, vLen, flip, galW, aptDepth, portalD, fixedW, recoveryBlocks: [] };
    w.feasible = aptDepth >= depthNormFor(settings, modular, 7) - 1e-9 &&
      galW >= MIN_GAL - 1e-9 && galW <= 3.6 + 1e-9;
    w.vC = flip ? vLen - galW / 2 : galW / 2;
    w.toWorld = (u, v) => horizontal ? { x: bar.x + u, z: bar.z + v } : { x: bar.x + v, z: bar.z + u };
    w.spineA = w.toWorld(0, w.vC);
    w.spineB = w.toWorld(uLen, w.vC);
    return w;
  });
  const fixedEndZones = fixedAccess ? fullBars.map((bar, bi) => {
    const fw = fixedAccess.wings.find((w) => w.bar === bi);
    return fw ? fw.endZone : null;
  }) : null;
  const endPlan = planEndZones(fullBars, wings, "gallery", modular, endApts, endRand, fixedEndZones, settings, program);
  bars = endPlan.map((d) => d.centralBar);
  wings.forEach((w, i) => setCentralWing(w, endPlan[i]));
  const ends = endStats(endPlan);

  // Connected components of touching wings.
  const compOf = wings.map(() => -1);
  let nComp = 0;
  for (let i = 0; i < wings.length; i++) {
    if (compOf[i] >= 0) continue;
    const queue = [i];
    compOf[i] = nComp;
    while (queue.length) {
      const wi = queue.pop();
      wings.forEach((v, j) => {
        if (compOf[j] < 0 && barsTouch(wings[wi].bar, v.bar)) { compOf[j] = nComp; queue.push(j); }
      });
    }
    nComp++;
  }

  // Pass 2: coordinated stair selection per connected system.
  const selectedUs = new Map();
  let netMaxTravel = 0, minPairDist = Infinity, stairTotal = 0, deduped = 0;
  let galleryDeadEndsOk = true, deadEndTotal = 0, deadEndWithStair = 0;
  const localU = (w, p) => {
    const dx = w.spineB.x - w.spineA.x, dz = w.spineB.z - w.spineA.z;
    const len2 = dx * dx + dz * dz;
    if (len2 < 1e-9) return 0;
    const t = ((p.x - w.spineA.x) * dx + (p.z - w.spineA.z) * dz) / len2;
    return Math.max(0, Math.min(w.uLen, t * w.uLen));
  };
  for (let c = 0; c < nComp; c++) {
    const members = wings.filter((w) => compOf[w.bi] === c && w.galW > 0.05);
    wings.forEach((w) => { if (compOf[w.bi] === c) selectedUs.set(w.bi, []); });
    if (!members.length) continue;
    // Candidate stairs: fixed from the lower band, or the standard spacing.
    members.forEach((w) => {
      const xs = w.fixedW ? w.fixedW.stairUs : accessBlocks(w.uLen, ends.zones ? 13 : 26).map((b) => b.x);
      const vB = w.flip ? w.vLen - w.galW - w.portalD - BLOCK_D / 2 : w.galW + w.portalD + BLOCK_D / 2;
      w.cand = xs.map((x0) => {
        const x = Math.max(0, Math.min(w.uLen - STAIR_W, x0));
        const uC = x + STAIR_W / 2;
        return { x, uC, p: w.toWorld(uC, w.vC), center: w.toWorld(uC, vB) };
      });
    });
    // Connectors between the gallery spines of touching wings.
    const conns = [];
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        if (!barsTouch(members[i].bar, members[j].bar)) continue;
        const [pa, pb, dist] = closestPoints(members[i].spineA, members[i].spineB, members[j].spineA, members[j].spineB);
        conns.push({ a: pa, b: pb, dist, w1: members[i], w2: members[j] });
      }
    }
    conns.forEach((connector) => {
      const u1 = localU(connector.w1, connector.a), u2 = localU(connector.w2, connector.b);
      connector.w1.recoveryBlocks.push([u1 - GAL_W / 2, u1 + GAL_W / 2]);
      connector.w2.recoveryBlocks.push([u2 - GAL_W / 2, u2 + GAL_W / 2]);
    });
    // Graph: spine samples every 2 m plus stair and connector points.
    const nodes = new Map();
    const keyOf = (p) => `${Math.round(p.x * 10)}:${Math.round(p.z * 10)}`;
    const node = (p) => {
      const k = keyOf(p);
      if (!nodes.has(k)) nodes.set(k, { x: p.x, z: p.z, adj: [] });
      return k;
    };
    const edge = (k1, k2, len) => {
      if (k1 === k2) return;
      nodes.get(k1).adj.push({ to: k2, w: len });
      nodes.get(k2).adj.push({ to: k1, w: len });
    };
    const doorKeys = [], circulationKeys = [];
    members.forEach((w) => {
      const us = new Set([0, w.uLen]);
      for (let u = 2; u < w.uLen; u += 2) us.add(u);
      w.cand.forEach((cand) => us.add(cand.uC));
      conns.forEach((cn) => {
        if (cn.w1 === w) us.add(localU(w, cn.a));
        if (cn.w2 === w) us.add(localU(w, cn.b));
      });
      const sorted = [...us].sort((a, b) => a - b).filter((u, i, arr) => i === 0 || u - arr[i - 1] > 0.05);
      let prevKey = null, prevU = 0;
      for (const u of sorted) {
        const k = node(w.toWorld(u, w.vC));
        if (prevKey !== null) edge(prevKey, k, u - prevU);
        prevKey = k; prevU = u;
        doorKeys.push(k);
        circulationKeys.push(k);
      }
    });
    conns.forEach((cn) => edge(node(cn.a), node(cn.b), cn.dist));
    linkEndZones(members, node, edge, doorKeys, circulationKeys);
    const dijkstra = (src) => {
      const dist = new Map(), visited = new Set();
      for (const k of nodes.keys()) dist.set(k, Infinity);
      dist.set(src, 0);
      for (;;) {
        let u = null, best = Infinity;
        for (const [k, d] of dist) if (!visited.has(k) && d < best) { best = d; u = k; }
        if (u === null) break;
        visited.add(u);
        for (const e of nodes.get(u).adj) if (dist.get(e.to) > best + e.w) dist.set(e.to, best + e.w);
      }
      return dist;
    };
    const candKeys = [...new Set(members.flatMap((w) => w.cand.map((cand) => node(cand.p))))];
    const centerOf = new Map();
    members.forEach((w) => w.cand.forEach((cand) => centerOf.set(node(cand.p), cand.center)));
    const pairDist = (a, b) => Math.hypot(centerOf.get(a).x - centerOf.get(b).x, centerOf.get(a).z - centerOf.get(b).z);
    const doors = [...new Set(doorKeys)];
    const dists = new Map(candKeys.map((k) => [k, dijkstra(k)]));
    const circSet = new Set(circulationKeys);
    const deadEndKeys = [...circSet].filter((k) => nodes.get(k) &&
      nodes.get(k).adj.filter((e) => circSet.has(e.to)).length <= 1);
    const deadDist = (sel, d) => Math.min(...sel.map((k) => dists.get(k)?.get(d) ?? Infinity));
    const deadEndsCovered = (sel) => deadEndKeys.every((d) => deadDist(sel, d) <= STAIR_W / 2 + 1e-9);
    const covers = (sel) => doors.every((d) => sel.some((k) => (dists.get(k)?.get(d) ?? Infinity) <= MAX_TRAVEL + 1e-9)) && deadEndsCovered(sel);
    let selected = [...candKeys];
    // Greedy dedup (lower band only): drop a member of the closest pair
    // whenever every door keeps a stair within MAX_TRAVEL.
    if (!fixedAccess) {
      const keepPairs = new Set();
      for (;;) {
        let pair = null, bestDist = Infinity;
        for (let i = 0; i < selected.length; i++) {
          for (let j = i + 1; j < selected.length; j++) {
            const a = selected[i], b = selected[j];
            const pk = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (keepPairs.has(pk)) continue;
            // Physical (straight-line) proximity between the shafts; escape
            // coverage itself is still measured along the gallery network.
            const d = pairDist(a, b);
            if (d < MIN_STAIR_GAP - 1e-9 && d < bestDist) { bestDist = d; pair = [a, b, pk]; }
          }
        }
        if (!pair) break;
        const [a, b, pk] = pair;
        let removed = false;
        for (const cand of [b, a]) {
          const trial = selected.filter((k) => k !== cand);
          if (trial.length && covers(trial)) { selected = trial; removed = true; deduped++; break; }
        }
        if (!removed) keepPairs.add(pk);
      }
    }
    deadEndTotal += deadEndKeys.length;
    const coveredEnds = deadEndKeys.filter((d) => deadDist(selected, d) <= STAIR_W / 2 + 1e-9).length;
    deadEndWithStair += coveredEnds;
    if (coveredEnds !== deadEndKeys.length) galleryDeadEndsOk = false;
    // Network travel and closest pair after selection.
    doors.forEach((d) => {
      const m = Math.min(...selected.map((k) => dists.get(k)?.get(d) ?? Infinity));
      if (m > netMaxTravel) netMaxTravel = m;
    });
    for (let i = 0; i < selected.length; i++) {
      for (let j = i + 1; j < selected.length; j++) {
        const d = pairDist(selected[i], selected[j]);
        if (d < minPairDist) minPairDist = d;
      }
    }
    stairTotal += selected.length;
    const selectedSet = new Set(selected);
    members.forEach((w) => {
      selectedUs.set(w.bi, w.cand.filter((cand) => selectedSet.has(node(cand.p))).map((cand) => cand.x));
    });
  }

  // Pass 3: generate the rects with the selected stairs.
  let rects = [], feasible = true, minDepth = Infinity, minGalW = Infinity;
  let recoveredPortalArea = 0, extendedPortals = 0, residualArea = 0;
  wings.forEach((w) => {
    const res = galleryBar(w.uLen, w.vLen, rand, modular, w.flip, { us: selectedUs.get(w.bi) || [], aptDepth: w.aptDepth, depth: w.aptDepth }, program, settings, w.bar, w.horizontal, w.recoveryBlocks);
    w.res = res;
    recoveredPortalArea += res.recovery?.recoveredArea || 0;
    extendedPortals += res.recovery?.extendedPortals || 0;
    residualArea += res.rects.filter((rect) => rect.kind === "residual").reduce((sum, rect) => sum + rect.wu * rect.dv, 0);
    if (!res.feasible) feasible = false;
    minDepth = Math.min(minDepth, res.minDepth);
    if (res.rects.length) minGalW = Math.min(minGalW, res.galW);
    const world = mapRects(w.bar, w.horizontal, res.rects);
    w.world = ends.zones ? clipWingRects(world, w.bar) : world;
    rects = rects.concat(w.world);
  });
  const maxTravel = netMaxTravel;

  // One lift + lobby per connected system that needs one.
  let liftsPlaced = 0, systemsNeeding = 0, accessRemoved = 0, liftMissing = false;
  const liftByWing = new Map();
  for (let c = 0; c < nComp; c++) {
    const doors = [], stairs = [];
    wings.forEach((w, i) => {
      if (compOf[i] !== c) return;
      for (const r of w.world) {
        if (r.kind === "apt") doors.push({ x: r.x + r.w / 2, z: r.z + r.d / 2 });
      }
      const worldStairs = w.world.filter((r) => r.kind === "stair");
      w.res.stairs.forEach((s, si) => stairs.push({ wing: w, wi: i, local: s, world: worldStairs[si] }));
    });
    if (!needLift || !stairs.length || !doors.length) continue;
    systemsNeeding++;
    let best = null, bestMax = Infinity;
    if (fixedAccess) {
      // Upper band: the lift stays exactly where the lower band put it.
      best = stairs.find((s) => {
        const fw = fixedAccess.wings.find((w) => w.bar === s.wi);
        return fw && fw.liftU !== null && fw.liftU !== undefined && Math.abs(s.local.u - fw.liftU) < 1e-6;
      }) || null;
      // needLift is checked by the loop above. This branch therefore only
      // inherits a lift when it is still required or explicitly enabled.
      if (!best) { liftMissing = true; continue; }
    } else {
      // Prefer a stair in a wing that reaches the top floor, so the shaft
      // can continue through all levels on split-level volumes.
      const maxF = maxFloors(bars, floorsN);
      const persistent = stairs.filter((s) => floorsOf(s.wing.bar, floorsN) === maxF);
      const pool = persistent.length ? persistent : stairs;
      for (const s of pool) {
        const cx = s.world.x + s.world.w / 2, cz = s.world.z + s.world.d / 2;
        const mx = Math.max(...doors.map((d) => Math.hypot(d.x - cx, d.z - cz)));
        if (mx < bestMax - 1e-9) { bestMax = mx; best = s; }
      }
    }
    // Gallery -> lobby -> lift alongside the chosen stair. Lobby and lift
    // share one 3 m frontage; the lift sits at the same recessed depth as
    // the stair, with its lobby between the shaft and the gallery.
    const s = best.local, w = best.wing;
    if (w.portalD <= 0.05) { liftMissing = true; continue; }
    const rightFits = s.u + STAIR_W + LIFT_W <= w.uLen + 1e-9;
    const leftFits = s.u - LIFT_W >= -1e-9;
    const liftU = rightFits ? s.u + STAIR_W : leftFits ? s.u - LIFT_W : null;
    if (liftU === null) { liftMissing = true; continue; }
    const lobbyV = w.res.flip ? s.v + BLOCK_D : s.v - w.portalD;
    const extra = [
      { u: liftU, v: lobbyV, wu: LIFT_W, dv: w.portalD, kind: "lobby", label: "P" },
      { u: liftU, v: s.v, wu: LIFT_W, dv: BLOCK_D, kind: "lift", label: "L" },
    ];
    // Residual strip behind the recessed lift (local v is post-flip).
    const rearD = w.res.aptDepth - w.portalD - BLOCK_D;
    if (rearD > 0.05) {
      extra.push({
        u: liftU,
        v: w.res.flip ? s.v - rearD : s.v + BLOCK_D,
        wu: LIFT_W, dv: rearD, kind: "residual",
      });
    }
    const extraWorld = mapRects(w.bar, w.horizontal, extra);
    // Apartments in the way of the new blocks become structure.
    rects = rects.map((r) => {
      if (r.kind !== "apt") return r;
      for (const e of extraWorld) {
        const ox = Math.min(r.x + r.w, e.x + e.w) - Math.max(r.x, e.x);
        const oz = Math.min(r.z + r.d, e.z + e.d) - Math.max(r.z, e.z);
        if (ox > 0 && oz > 0 && ox * oz > 0.5) { accessRemoved++; return { ...r, kind: "residual", label: "access" }; }
      }
      return r;
    });
    rects = rects.concat(extraWorld);
    liftsPlaced++;
    liftByWing.set(wings.indexOf(w), s.u);
  }

  // Add end zones and judge all units against the full original volume.
  const endUnitsAdded = appendEndRects(rects, endPlan, "gallery");
  minDepth = Math.min(minDepth, ends.minDepth);
  let removed = 0;
  rects = rects.map((r) => {
    if (r.kind !== "apt") return r;
    if (!hasWindow(r, fullBars)) { removed++; return { ...r, kind: "residual", label: "no window" }; }
    return r;
  });
  const apts = rects.filter((r) => r.kind === "apt").length;
  const escapeOk = maxTravel <= MAX_TRAVEL + 1e-9 && galleryDeadEndsOk;
  const endEscapeOk = escapeOk && (!ends.zones || ends.deadEndOk);
  feasible = feasible && apts > 0 && !liftMissing && endEscapeOk;

  const checks = [
    { label: `Escape travel ≤ ${MAX_TRAVEL} m`, ok: maxTravel <= MAX_TRAVEL + 1e-9, detail: `longest ${maxTravel === Infinity ? "n/a" : maxTravel.toFixed(1)} m to a stair` },
    { label: "Planned gallery ends with landing stairs", ok: galleryDeadEndsOk,
      detail: `${deadEndWithStair}/${deadEndTotal} circulation dead ends with a stair; end stairs are protected during merging` },
    { label: `Stair spacing ≥ ${MIN_STAIR_GAP} m within a connected system`, ok: stairTotal <= 1 || minPairDist >= MIN_STAIR_GAP - 1e-9, detail: stairTotal <= 1 ? `${stairTotal} stair${stairTotal === 1 ? "" : "s"}` : `closest pair ${round1(minPairDist)} m · ${stairTotal} stairs${deduped ? ` · ${deduped} merged` : ""}` },
    needLift
      ? { label: settings.liftRequired ? "Lift present (top floor > 10 m)" : "Lift present (optional setting)", ok: !liftMissing && liftsPlaced === systemsNeeding, detail: `${liftsPlaced} lift behind an entrance portal for ${systemsNeeding} connected gallery system${systemsNeeding === 1 ? "" : "s"}` }
      : { label: "Lift not required (≤ 10 m)", ok: true, detail: `optional lift off · top floor ${round1((floorsN - 1) * FLOOR_H)} m` },
    { label: `Gallery width ${MIN_GAL}–3.6 m`, ok: Number.isFinite(minGalW) && minGalW >= MIN_GAL - 1e-9 && minGalW <= 3.6 + 1e-9,
      detail: Number.isFinite(minGalW) ? `${round1(minGalW)} m (open air)` : "no feasible gallery" },
    { label: `Apartment depth ≥ ${depthNormFor(settings, modular, 7)} m${modular ? " (allowed depths)" : ""}`, ok: Number.isFinite(minDepth) && minDepth >= (depthNormFor(settings, modular, 7)) - 1e-9,
      detail: Number.isFinite(minDepth) ? `${round1(minDepth)} m` : "no feasible apartment band" },
    ...(exactModuleMode(settings, modular) || recoveredPortalArea > 0 ? [{ label: "Module fitting and residual recovery", info: true, ok: true,
      detail: `${extendedPortals} entrance portal${extendedPortals === 1 ? "" : "s"} enlarged · ${round1(recoveredPortalArea)} m² slivers reused · ${round1(residualArea)} m² residual remains` }] : []),
    { label: "Daylight: ≥1 edge 100% exterior on every apartment", ok: true, detail: removed ? `${removed} unit${removed === 1 ? "" : "s"} without a fully exterior side → structure` : "all units have a fully exterior side" },
  ];
  if (ends.zones) checks.splice(checks.length - 1, 0,
    { label: "Short-side escape routes", ok: endEscapeOk, detail: `${ends.direct} direct · ${ends.branch} transverse · ${endUnitsAdded} end units` },
    { label: `End branch length ≤ ${DEAD_END} m`, ok: ends.deadEndOk, detail: `longest ${round1(ends.maxDeadEnd)} m · drawn dead-end rule also applies` });
  const note = `Single-loaded open gallery per wing. Touching wings form one connected gallery system ${needLift ? "and share one 3×3 m lift behind its entrance portal" : "without a lift"}. Stairs and lifts are recessed behind portals connected to the gallery, toward the facade. Stairs closer than ${MIN_STAIR_GAP} m within a system are merged only where escape coverage and every dead-end landing stair are preserved${deduped ? ` (${deduped} merged here)` : ""}.${accessRemoved ? ` ${accessRemoved} unit(s) lost to the lift portal block.` : ""}${ends.zones ? ` Short-side apartments: ${ends.direct} direct end${ends.direct === 1 ? "" : "s"}, ${ends.branch} transverse branch${ends.branch === 1 ? "" : "es"}, ${endUnitsAdded} units.` : ""}`;
  const access = { kind: "gallery", wings: wings.map((w, i) => ({
    bar: i, flip: w.res.flip, stairUs: w.res.stairs.map((s) => s.u), liftU: liftByWing.get(i) ?? null, depth: w.aptDepth,
    ...((endApts || ends.zones) ? { endZone: endPlan[i] } : {}),
  })) };
  return { typology: "gallery", label: TYPE_LABEL.gallery, nFloors: maxFloors(bars, floorsN), rects, feasible, maxTravel, checks, note, access, ...(ends.zones ? { endStats: { ...ends, added: endUnitsAdded } } : {}) };
}

function coreBar(uLen, vLen, rand, modular, fixed, program = null, settings = {}, bar = null, horizontal = true) {
  const rects = [];
  let coreSize = CORE_SIZE, portalD = CORE_PORTAL_D;
  let ringX, ringZ, leftW, rightW, topD, bottomD;
  if (fixed) {
    coreSize = fixed.coreSize ?? CORE_SIZE;
    portalD = fixed.portalD ?? CORE_PORTAL_D;
    ({ ringX, ringZ, leftW, rightW, topD, bottomD } = fixed);
  } else if (modular) {
    // Every perimeter band uses one allowed supplier depth. The ring absorbs
    // the remaining dimension so the service core stays centered.
    const moduleDepth = chooseModuleDepth(settings, rand);
    ringX = (uLen - coreSize) / 2 - moduleDepth;
    ringZ = (vLen - coreSize) / 2 - moduleDepth;
    leftW = rightW = moduleDepth;
    topD = bottomD = moduleDepth;
  } else {
    // Use the 1.4 m target where possible and tighten to 1.2 m only when
    // needed to preserve the 5 m minimum apartment depth.
    ringX = Math.max(MIN_CORR, Math.min(CORR_W, (uLen - coreSize) / 2 - 5));
    ringZ = Math.max(MIN_CORR, Math.min(CORR_W, (vLen - coreSize) / 2 - 5));
    leftW = rightW = (uLen - coreSize) / 2 - ringX;
    topD = bottomD = (vLen - coreSize) / 2 - ringZ;
  }
  const serviceU = (uLen - coreSize) / 2, serviceV = (vLen - coreSize) / 2;
  const minDepth = Math.min(leftW, rightW, topD, bottomD);
  const depthNorm = depthNormFor(settings, modular, 5);
  const allowedDepths = depthOptionsFor(settings, modular);
  const dimsOk = ringX >= MIN_CORR - 1e-9 && ringZ >= MIN_CORR - 1e-9 &&
    minDepth >= depthNorm - 1e-9 && serviceU >= 0 && serviceV >= 0 &&
    (!modular || [leftW, rightW, topD, bottomD].every((depth) => allowedDepths.some((allowed) => Math.abs(depth - allowed) <= 1e-9)));
  const access = { coreSize, ringX, ringZ, leftW, rightW, topD, bottomD, serviceU, serviceV, portalD };
  if (!dimsOk) return { rects, feasible: false, maxTravel: Infinity, maxDeadEnd: Infinity,
    minDepth: 0, corrW: Math.min(ringX, ringZ), accessOk: false, ringOk: false,
    exteriorAccessOk: false, access: null, travel: null };

  const toLocal = (r) => ({ u: r.x, v: r.z, wu: r.w, dv: r.d, kind: r.kind, label: r.label, overlay: r.overlay });
  const toBox = (r) => ({ x: r.u, z: r.v, w: r.wu, d: r.dv, kind: r.kind, overlay: r.overlay });

  // Four corridor rectangles make one pure rectangular loop with no arms.
  // Perimeter units are merged at the edges where needed to reach this loop.
  rects.push(toLocal({ x: leftW, z: topD, w: uLen - leftW - rightW, d: ringZ, kind: "corridor", label: "ring" }));
  rects.push(toLocal({ x: leftW, z: vLen - bottomD - ringZ, w: uLen - leftW - rightW, d: ringZ, kind: "corridor", label: "ring" }));
  rects.push(toLocal({ x: leftW, z: serviceV, w: ringX, d: coreSize, kind: "corridor", label: "ring" }));
  rects.push(toLocal({ x: serviceU + coreSize, z: serviceV, w: ringX, d: coreSize, kind: "corridor", label: "ring" }));

  // The centered service core opens into the surrounding ring through its
  // internal lobby network. All shaft separation strips stay inside the core.
  const serviceBox = { x: serviceU, z: serviceV, w: coreSize, d: coreSize, kind: "core" };
  const m = CORE_WALL;
  const blocks = [
    { x: serviceU + m, z: serviceV + m, w: STAIR_W, d: BLOCK_D, kind: "stair", label: "S1" },
    { x: serviceU + coreSize - m - STAIR_W, z: serviceV + coreSize - m - BLOCK_D, w: STAIR_W, d: BLOCK_D, kind: "stair", label: "S2" },
    { x: serviceU + coreSize - m - LIFT_W, z: serviceV + m, w: LIFT_W, d: BLOCK_D, kind: "lift", label: "L" },
    { x: serviceU + m, z: serviceV + m + BLOCK_D, w: STAIR_W, d: portalD, kind: "portal", label: "P1" },
    { x: serviceU + coreSize - m - STAIR_W, z: serviceV + coreSize - m - BLOCK_D - portalD, w: STAIR_W, d: portalD, kind: "portal", label: "P2" },
    { x: serviceU + coreSize - m - LIFT_W - portalD, z: serviceV + m, w: portalD, d: BLOCK_D, kind: "lobby", label: "P" },
  ];
  let corePieces = [{ ...serviceBox, label: "" }];
  for (const block of blocks) corePieces = corePieces.flatMap((r) => subtractRect(r, block));
  const largestCore = Math.max(...corePieces.map((r) => r.w * r.d));
  for (const r of corePieces) rects.push(toLocal({ ...r, label: r.w * r.d === largestCore ? "core" : "" }));
  for (const block of blocks) rects.push(toLocal(block));

  // Apartments form the outer perimeter and every unit touches the ring.
  const perimeterOk =
    fillPerimeterBand(rand, rects, "u", 0, uLen, 0, topD, modular, "min", leftW, uLen - rightW, program, gridContext(settings, bar, horizontal)) &&
    fillPerimeterBand(rand, rects, "u", 0, uLen, vLen - bottomD, bottomD, modular, "max", leftW, uLen - rightW, program, gridContext(settings, bar, horizontal)) &&
    fillPerimeterBand(rand, rects, "v", topD, vLen - topD - bottomD, 0, leftW, modular, "min", serviceV, serviceV + coreSize, program, gridContext(settings, bar, horizontal)) &&
    fillPerimeterBand(rand, rects, "v", topD, vLen - topD - bottomD, serviceU + coreSize + ringX, rightW, modular, "max", serviceV, serviceV + coreSize, program, gridContext(settings, bar, horizontal));

  // Close every shaft side except its intended portal or lobby. These buffers
  // prevent a direct shaft-to-ring opening that would bypass the access portal.
  const shaftBlocks = [
    { block: blocks[0], open: "bottom" }, { block: blocks[1], open: "top" }, { block: blocks[2], open: "left" },
  ];
  const buffers = [];
  for (const { block: s, open } of shaftBlocks) {
    const sides = {
      top: { x: s.x, z: s.z - CORE_WALL, w: s.w, d: CORE_WALL },
      bottom: { x: s.x, z: s.z + s.d, w: s.w, d: CORE_WALL },
      left: { x: s.x - CORE_WALL, z: s.z, w: CORE_WALL, d: s.d },
      right: { x: s.x + s.w, z: s.z, w: CORE_WALL, d: s.d },
    };
    for (const side of ["top", "bottom", "left", "right"]) {
      if (side !== open) buffers.push({ ...sides[side], kind: "residual", label: "core separation" });
    }
  }
  for (const buffer of buffers) {
    const updated = [];
    for (const r of rects) {
      const box = toBox(r);
      if (overlapBox(box, buffer).area <= 1e-9) updated.push(r);
      else updated.push(...subtractRect(box, buffer).map(toLocal));
    }
    rects.splice(0, rects.length, ...updated, toLocal(buffer));
  }

  const drawn = rects.map(toBox);
  const travel = coreEscapeTravel(drawn);
  const ring = coreRingGeometryOk(drawn, [{ x: 0, z: 0, w: uLen, d: vLen }]);
  const maxDeadEnd = travel.deadEnds.length ? Math.max(...travel.deadEnds.map((d) => d.nearest)) : 0;
  const aptCount = rects.filter((r) => r.kind === "apt").length;
  const systemsOk = travel.systems.length === 1 && travel.systems.every((s) =>
    s.apartments >= 2 && s.stairs === 2 && s.portaledStairs === 2 && s.directStairs === 0 &&
    s.lifts === 1 && s.liftPortaled === 1);
  const feasible = aptCount >= 2 && travel.ok && systemsOk && ring.ok && perimeterOk && maxDeadEnd <= DEAD_END + 1e-9;
  return { rects, feasible, maxTravel: travel.maxTravel, maxNearest: travel.maxNearest,
    maxDeadEnd, minDepth, corrW: Math.min(ringX, ringZ), accessOk: travel.ok && systemsOk,
    ringOk: ring.ok, exteriorAccessOk: ring.exteriorAccessOk,
    unconnected: travel.unconnected, stairCount: travel.stairCount,
    portaledStairs: travel.portaledStairs, liftCount: travel.liftCount,
    liftPortaled: travel.liftPortaled, access, travel, ring };
}

// ---------------------------------------------------------------------------
// Typology wrappers: apply a wing generator to every bar and map to world.
// ---------------------------------------------------------------------------
function mapRects(bar, horizontal, localRects) {
  return localRects.map((r) => {
    const facade = !r.fac ? undefined : horizontal
      ? (r.fac === "u" ? "x" : "z")
      : (r.fac === "u" ? "z" : "x");
    const moduleMeta = r.moduleWidths?.length ? { moduleWidths: [...r.moduleWidths], moduleCount: r.moduleCount || r.moduleWidths.length } : {};
    return horizontal
      ? { x: bar.x + r.u, z: bar.z + r.v, w: r.wu, d: r.dv, kind: r.kind, label: r.label, overlay: r.overlay, facade, side: r.side, end: r.end, ...moduleMeta }
      : { x: bar.x + r.v, z: bar.z + r.u, w: r.dv, d: r.wu, kind: r.kind, label: r.label, overlay: r.overlay, facade, side: r.side, end: r.end, ...moduleMeta };
  });
}

// ---------------------------------------------------------------------------
// Geometric access audits and ground-floor entrances
// ---------------------------------------------------------------------------
const ACCESS_CIRC_KINDS = ["corridor", "gallery", "core", "entrance"];
const ACCESS_PATH_KINDS = ["corridor", "gallery", "core", "entrance", "portal", "lobby"];

function overlapBox(a, b) {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oz = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z);
  return { ox, oz, area: Math.max(0, ox) * Math.max(0, oz) };
}

// Midpoint of a positive-length shared edge. Point contacts do not count as
// a door or a circulation connection.
function sharedEdgeMid(a, b) {
  const eps = 0.05;
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oz = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z);
  if (oz > eps && Math.abs(a.x + a.w - b.x) <= eps) {
    return { x: a.x + a.w, z: (Math.max(a.z, b.z) + Math.min(a.z + a.d, b.z + b.d)) / 2, length: oz };
  }
  if (oz > eps && Math.abs(b.x + b.w - a.x) <= eps) {
    return { x: b.x + b.w, z: (Math.max(a.z, b.z) + Math.min(a.z + a.d, b.z + b.d)) / 2, length: oz };
  }
  if (ox > eps && Math.abs(a.z + a.d - b.z) <= eps) {
    return { x: (Math.max(a.x, b.x) + Math.min(a.x + a.w, b.x + b.w)) / 2, z: a.z + a.d, length: ox };
  }
  if (ox > eps && Math.abs(b.z + b.d - a.z) <= eps) {
    return { x: (Math.max(a.x, b.x) + Math.min(a.x + a.w, b.x + b.w)) / 2, z: b.z + b.d, length: ox };
  }
  return null;
}

function circulationLinkMid(a, b) {
  const shared = sharedEdgeMid(a, b);
  if (shared) return shared;
  const { ox, oz } = overlapBox(a, b);
  if (ox > 0.05 && oz > 0.05) {
    const x0 = Math.max(a.x, b.x), z0 = Math.max(a.z, b.z);
    return { x: x0 + ox / 2, z: z0 + oz / 2, length: Math.min(ox, oz) };
  }
  return null;
}

// A right-angle junction can cover the end of a rectangle even when the
// rectangle's short-edge midpoint does not lie inside the adjoining rectangle.
// This distinguishes a loop corner from a genuine branch beyond a junction.
function circulationJoinCoversEnd(r, q, p) {
  const eps = 0.05;
  if (r.w >= r.d) {
    const sharesHorizontal = Math.abs(r.z - q.z - q.d) <= eps || Math.abs(r.z + r.d - q.z) <= eps;
    if (sharesHorizontal) {
      const x0 = Math.max(r.x, q.x), x1 = Math.min(r.x + r.w, q.x + q.w);
      return x1 - x0 > eps && p.x >= x0 - eps && p.x <= x1 + eps;
    }
  } else {
    const sharesVertical = Math.abs(r.x - q.x - q.w) <= eps || Math.abs(r.x + r.w - q.x) <= eps;
    if (sharesVertical) {
      const z0 = Math.max(r.z, q.z), z1 = Math.min(r.z + r.d, q.z + q.d);
      return z1 - z0 > eps && p.z >= z0 - eps && p.z <= z1 + eps;
    }
  }
  const ov = overlapBox(r, q);
  if (ov.ox <= eps || ov.oz <= eps) return false;
  return r.w >= r.d
    ? p.x >= Math.max(r.x, q.x) - eps && p.x <= Math.min(r.x + r.w, q.x + q.w) + eps
    : p.z >= Math.max(r.z, q.z) - eps && p.z <= Math.min(r.z + r.d, q.z + q.d) + eps;
}

// Verify the actual drawn tower ring, not only the planning metadata. Four
// corridor segments must form one cycle, the two stairs must remain centered,
// and every apartment must open directly onto the exterior side of that loop.
function coreRingGeometryOk(rects, bars) {
  const reports = bars.map((bar, barIndex) => {
    const centerOf = (r) => ({ x: r.x + r.w / 2, z: r.z + r.d / 2 });
    const local = rects.filter((r) => {
      if (r.overlay) return false;
      const p = centerOf(r);
      return p.x >= bar.x - 1e-6 && p.x <= bar.x + bar.w + 1e-6 && p.z >= bar.z - 1e-6 && p.z <= bar.z + bar.d + 1e-6;
    });
    const corridors = local.filter((r) => r.kind === "corridor");
    const apartments = local.filter((r) => r.kind === "apt");
    const stairs = local.filter((r) => r.kind === "stair");
    const links = corridors.map(() => []);
    for (let i = 0; i < corridors.length; i++) for (let j = i + 1; j < corridors.length; j++) {
      if (!sharedEdgeMid(corridors[i], corridors[j])) continue;
      links[i].push(j); links[j].push(i);
    }
    const visited = new Set();
    if (corridors.length) {
      const queue = [0]; visited.add(0);
      while (queue.length) {
        const current = queue.pop();
        for (const next of links[current]) if (!visited.has(next)) { visited.add(next); queue.push(next); }
      }
    }
    const loopOk = corridors.length === 4 && links.every((l) => l.length === 2) && visited.size === 4;
    const exteriorAccessOk = apartments.length > 0 && apartments.every((a) =>
      corridors.some((c) => (sharedEdgeMid(a, c)?.length || 0) >= MIN_CORR - 1e-9));
    const barCenter = { x: bar.x + bar.w / 2, z: bar.z + bar.d / 2 };
    const stairCenter = stairs.length === 2 ? {
      x: (centerOf(stairs[0]).x + centerOf(stairs[1]).x) / 2,
      z: (centerOf(stairs[0]).z + centerOf(stairs[1]).z) / 2,
    } : null;
    const coreCentered = !!stairCenter && Math.abs(stairCenter.x - barCenter.x) <= 0.05 && Math.abs(stairCenter.z - barCenter.z) <= 0.05;
    let ringCentered = false, enclosesCore = false;
    if (corridors.length) {
      const minX = Math.min(...corridors.map((r) => r.x)), maxX = Math.max(...corridors.map((r) => r.x + r.w));
      const minZ = Math.min(...corridors.map((r) => r.z)), maxZ = Math.max(...corridors.map((r) => r.z + r.d));
      ringCentered = Math.abs((minX + maxX) / 2 - barCenter.x) <= 0.05 && Math.abs((minZ + maxZ) / 2 - barCenter.z) <= 0.05;
      enclosesCore = stairs.length === 2 && stairs.every((s) => {
        const p = centerOf(s);
        const insideBounds = p.x > minX && p.x < maxX && p.z > minZ && p.z < maxZ;
        const insideCorridor = corridors.some((c) => p.x > c.x && p.x < c.x + c.w && p.z > c.z && p.z < c.z + c.d);
        return insideBounds && !insideCorridor;
      });
    }
    return { barIndex, ok: loopOk && exteriorAccessOk && coreCentered && ringCentered && enclosesCore,
      loopOk, exteriorAccessOk, coreCentered, ringCentered, enclosesCore,
      corridors: corridors.length, apartments: apartments.length, stairs: stairs.length };
  });
  return { ok: reports.length > 0 && reports.every((r) => r.ok), exteriorAccessOk: reports.every((r) => r.exteriorAccessOk), reports };
}

// Subtract p from r without overlaps or zero-area leftovers.
function subtractRect(r, p) {
  const ix0 = Math.max(r.x, p.x), iz0 = Math.max(r.z, p.z);
  const ix1 = Math.min(r.x + r.w, p.x + p.w), iz1 = Math.min(r.z + r.d, p.z + p.d);
  if (ix1 - ix0 <= 1e-9 || iz1 - iz0 <= 1e-9) return [r];
  const out = [];
  if (ix0 > r.x + 1e-9) out.push({ ...r, w: ix0 - r.x });
  if (ix1 < r.x + r.w - 1e-9) out.push({ ...r, x: ix1, w: r.x + r.w - ix1 });
  if (iz0 > r.z + 1e-9) out.push({ ...r, x: ix0, w: ix1 - ix0, d: iz0 - r.z });
  if (iz1 < r.z + r.d - 1e-9) out.push({ ...r, x: ix0, z: iz1, w: ix1 - ix0, d: r.z + r.d - iz1 });
  return out.filter((q) => q.w > 0.01 && q.d > 0.01);
}

function circulationComponents(rects) {
  const circ = rects.filter((r) => ACCESS_CIRC_KINDS.includes(r.kind) && !r.overlay);
  const seen = new Set(), components = [];
  for (let i = 0; i < circ.length; i++) {
    if (seen.has(i)) continue;
    const queue = [i], members = [];
    seen.add(i);
    while (queue.length) {
      const current = queue.pop();
      members.push(circ[current]);
      for (let j = 0; j < circ.length; j++) {
        if (!seen.has(j) && circulationLinkMid(circ[current], circ[j])) {
          seen.add(j);
          queue.push(j);
        }
      }
    }
    components.push(members);
  }
  return components;
}

function auditCirculation(rects, bars) {
  const circ = rects.filter((r) => ACCESS_CIRC_KINDS.includes(r.kind) && !r.overlay);
  const apartments = rects.filter((r) => r.kind === "apt");
  const unconnected = apartments.filter((a) => !circ.some((c) => sharedEdgeMid(a, c))).length;
  const components = circulationComponents(rects).map((members) => ({
    members,
    entrance: members.some((r) => r.kind === "entrance" && hasWindow(r, bars)),
  }));
  return { unconnected, apartments: apartments.length, components };
}

// Place one ground-floor entrance per connected circulation system. Candidates
// sit wholly in the strip between the facade and circulation, never inside the
// corridor, gallery or core. Only candidates affecting at most one apartment,
// with a wide enough connection and a nearest associated stair within 15 m,
// are eligible. The remaining candidates balance centrality and stair proximity.
function makeGroundEntrance(rects, bars, typology) {
  const entranceMinWidth = accessWidthForType(typology);
  let next = rects.map((r) => ({ ...r }));
  const entrances = [];
  const components = circulationComponents(rects);
  const centerOf = (r) => ({ x: r.x + r.w / 2, z: r.z + r.d / 2 });
  const sameRect = (a, b) => a.kind === b.kind && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6 &&
    Math.abs(a.w - b.w) < 1e-6 && Math.abs(a.d - b.d) < 1e-6;

  components.forEach((members, componentIndex) => {
    const minX = Math.min(...members.map((r) => r.x)), maxX = Math.max(...members.map((r) => r.x + r.w));
    const minZ = Math.min(...members.map((r) => r.z)), maxZ = Math.max(...members.map((r) => r.z + r.d));
    const target = { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 };
    const componentBars = bars.filter((bar) => members.some((m) => overlapBox(m, bar).area > 0.05));
    const stairCenters = rects.filter((r) => r.kind === "stair" && !r.overlay &&
      componentBars.some((bar) => overlapBox(r, bar).area > 0.05)).map(centerOf);
    const candidates = [];
    let order = 0;
    const facades = [
      { axis: "z", atStart: true }, { axis: "z", atStart: false },
      { axis: "x", atStart: true }, { axis: "x", atStart: false },
    ];

    for (const bar of bars) for (const facade of facades) {
      const alongX = facade.axis === "x";
      if (!shortEndExposed(bar, alongX, facade.atStart, bars)) continue;
      const barMid = alongX ? bar.z + bar.d / 2 : bar.x + bar.w / 2;
      const targetAlong = alongX ? target.z : target.x;
      for (const m of members) {
        if (overlapBox(m, bar).area <= 0.05) continue;
        const seg0 = alongX ? Math.max(bar.z, m.z) : Math.max(bar.x, m.x);
        const seg1 = alongX ? Math.min(bar.z + bar.d, m.z + m.d) : Math.min(bar.x + bar.w, m.x + m.w);
        const segLen = seg1 - seg0;
        if (segLen < entranceMinWidth - 1e-9) continue;
        const edge = alongX
          ? (facade.atStart ? m.x : m.x + m.w)
          : (facade.atStart ? m.z : m.z + m.d);
        const outer = alongX
          ? (facade.atStart ? bar.x : bar.x + bar.w)
          : (facade.atStart ? bar.z : bar.z + bar.d);
        const depth = facade.atStart ? edge - outer : outer - edge;
        if (depth <= 0.1) continue;
        const strip = alongX
          ? { x: Math.min(outer, edge), z: seg0, w: depth, d: segLen }
          : { x: seg0, z: Math.min(outer, edge), w: segLen, d: depth };
        const stripApartments = next.filter((r) => r.kind === "apt" && !r.overlay && overlapBox(r, strip).area > 1e-9);
        const makeRect = (center, width) => alongX
          ? (facade.atStart
            ? { x: outer, z: center - width / 2, w: depth, d: width }
            : { x: edge, z: center - width / 2, w: depth, d: width })
          : (facade.atStart
            ? { x: center - width / 2, z: outer, w: width, d: depth }
            : { x: center - width / 2, z: edge, w: width, d: depth });
        const widths = [...new Set([Math.min(GROUND_ENTRY_D, segLen), Math.min(1.8, segLen), Math.min(entranceMinWidth, segLen)]
          .filter((w) => w >= entranceMinWidth - 1e-9).map((w) => Number(w.toFixed(3))))];
        for (const width of widths) {
          const lo = seg0 + width / 2, hi = seg1 - width / 2;
          if (hi < lo - 1e-9) continue;
          const clamp = (v) => Math.max(lo, Math.min(hi, v));
          const idealTarget = clamp(targetAlong), idealBar = clamp(barMid);
          const rawCenters = [idealTarget, idealBar, clamp((seg0 + seg1) / 2), lo, hi,
            clamp(idealTarget - width / 2 - 0.6), clamp(idealTarget + width / 2 + 0.6),
            clamp(idealBar - width / 2 - 0.6), clamp(idealBar + width / 2 + 0.6)];
          // Include positions wholly inside each apartment frontage. These give
          // the selector a real chance to sacrifice one unit, not its neighbor.
          for (const r of stripApartments) {
            const r0 = alongX ? r.z : r.x, r1 = alongX ? r.z + r.d : r.x + r.w;
            const aLo = Math.max(lo, r0 + width / 2), aHi = Math.min(hi, r1 - width / 2);
            if (aHi < aLo - 1e-9) continue;
            const apartmentCenter = Math.max(aLo, Math.min(aHi, (r0 + r1) / 2));
            rawCenters.push(apartmentCenter, aLo, aHi);
          }
          for (const stair of stairCenters) {
            const stairAlong = alongX ? stair.z : stair.x;
            rawCenters.push(clamp(stairAlong), clamp(stairAlong - width / 2 - 0.1), clamp(stairAlong + width / 2 + 0.1));
          }
          // Closest clear positions beside shafts and other access rectangles
          // are just beyond their facade projection, with a small side gap.
          for (const r of next) {
            if (r.overlay || ["apt", "residual"].includes(r.kind)) continue;
            const r0 = alongX ? r.z : r.x, r1 = alongX ? r.z + r.d : r.x + r.w;
            if (r1 < seg0 - 0.1 || r0 > seg1 + 0.1) continue;
            rawCenters.push(clamp(r0 - width / 2 - 0.1), clamp(r1 + width / 2 + 0.1),
              clamp(r0 - width / 2), clamp(r1 + width / 2));
          }
          const centers = [...new Set(rawCenters.map((c) => Number(c.toFixed(3))))];
          for (const center of centers) {
            const p = makeRect(center, width);
            const pc = centerOf(p);
            const distance = Math.hypot(pc.x - target.x, pc.z - target.z);
            const apartmentHits = next.filter((r) => r.kind === "apt" && !r.overlay && overlapBox(r, p).area > 1e-9).length;
            const stairDistance = stairCenters.length
              ? Math.min(...stairCenters.map((s) => Math.hypot(pc.x - s.x, pc.z - s.z))) : null;
            candidates.push({ p, m, bar, axis: facade.axis, atStart: facade.atStart,
              distance, apartmentHits, multiApartment: apartmentHits > 1 ? 1 : 0, stairDistance,
              score: distance + (stairDistance === null ? 0 : ENTRANCE_STAIR_WEIGHT * stairDistance),
              alongOffset: Math.abs(center - barMid), depth, width, order: order++ });
          }
        }
      }
    }

    const eligible = candidates.filter((c) => c.apartmentHits <= 1 && Number.isFinite(c.stairDistance) &&
      c.stairDistance <= MAX_ENTRANCE_STAIR + 1e-9 && (sharedEdgeMid(c.p, c.m)?.length || 0) >= entranceMinWidth - 1e-9);
    eligible.sort((a, b) => a.score - b.score || a.distance - b.distance ||
      a.apartmentHits - b.apartmentHits || a.alongOffset - b.alongOffset ||
      a.depth - b.depth || b.width - a.width || a.order - b.order);
    for (const c of eligible) {
      if (!hasWindow(c.p, bars) || overlapBox(c.p, c.m).area > 1e-9) continue;
      let conflict = false;
      for (const r of next) {
        if (r.overlay) continue;
        const ov = overlapBox(r, c.p).area;
        if (ov > 0.01 && !["apt", "residual"].includes(r.kind)) { conflict = true; break; }
        if (sameRect(r, c.m)) continue;
        const isAccess = ACCESS_PATH_KINDS.includes(r.kind) || r.kind === "stair" || r.kind === "lift";
        if (isAccess && sharedEdgeMid(r, c.p)) { conflict = true; break; }
      }
      if (conflict) continue;
      const updated = [];
      for (const r of next) {
        if (r.overlay || overlapBox(r, c.p).area <= 1e-9) { updated.push(r); continue; }
        const base = r.kind === "apt" ? { ...r, kind: "residual", label: "ground entrance" } : r;
        updated.push(...subtractRect(base, c.p));
      }
      const entrance = { ...c.p, kind: "entrance", label: "E", ground: true,
        centralDistance: c.distance, stairDistance: c.stairDistance, entranceScore: c.score,
        apartmentHits: c.apartmentHits, facadeAxis: c.axis, facadeStart: c.atStart };
      updated.push(entrance);
      next = updated;
      entrances.push(entrance);
      break;
    }
  });
  return { rects: next, entrances, missing: components.length - entrances.length };
}

function clipRectsToBars(rects, bars) {
  const out = [];
  for (const r of rects) {
    if (r.overlay) { out.push(r); continue; }
    for (const b of bars) {
      const x0 = Math.max(r.x, b.x), z0 = Math.max(r.z, b.z);
      const x1 = Math.min(r.x + r.w, b.x + b.w), z1 = Math.min(r.z + r.d, b.z + b.d);
      if (x1 - x0 > 0.01 && z1 - z0 > 0.01) out.push({ ...r, x: x0, z: z0, w: x1 - x0, d: z1 - z0 });
    }
  }
  return out;
}

// Clip to the real volume and remove double-counted overlaps. Circulation
// junctions are unioned silently. Residual land always yields to real space.
// Conflicts between apartments, shafts, portals and circulation remain visible
// as a hard failed check instead of being hidden by draw order.
function normalizeAccessGeometry(rects, bars) {
  const volume = [];
  for (const b of bars) {
    let pieces = [{ ...b }];
    for (const a of volume) pieces = pieces.flatMap((p) => subtractRect(p, a));
    volume.push(...pieces);
  }
  const clipped = clipRectsToBars(rects, volume);
  const priority = { stair: 60, lift: 60, portal: 55, lobby: 55, corridor: 50, gallery: 50, core: 50, entrance: 50, apt: 40, residual: 0 };
  const sorted = clipped.filter((r) => !r.overlay).map((r, i) => ({ r, i }))
    .sort((a, b) => (priority[b.r.kind] ?? 30) - (priority[a.r.kind] ?? 30) || a.i - b.i);
  const accepted = [], conflicts = [], conflictKeys = new Set();
  for (const { r } of sorted) {
    let pieces = [r];
    for (const a of accepted) {
      const next = [];
      for (const p of pieces) {
        const ov = overlapBox(p, a);
        if (ov.area <= 1e-7) { next.push(p); continue; }
        const bothCirculation = ACCESS_CIRC_KINDS.includes(p.kind) && ACCESS_CIRC_KINDS.includes(a.kind);
        const residualInvolved = p.kind === "residual" || a.kind === "residual";
        if (!bothCirculation && !residualInvolved) {
          const key = [p.kind, a.kind].sort().join("/") + `:${p.x.toFixed(1)}:${p.z.toFixed(1)}`;
          if (!conflictKeys.has(key)) { conflictKeys.add(key); conflicts.push({ a: p.kind, b: a.kind, area: ov.area }); }
        }
        next.push(...subtractRect(p, a));
      }
      pieces = next;
    }
    accepted.push(...pieces);
  }
  const overlays = clipped.filter((r) => r.overlay);
  const allocated = accepted.reduce((s, r) => s + area(r), 0);
  const footprint = volume.reduce((s, b) => s + b.w * b.d, 0);
  const filled = [...accepted];
  for (const b of volume) {
    let gaps = [{ ...b, kind: "residual", label: "unallocated" }];
    for (const r of accepted) gaps = gaps.flatMap((g) => subtractRect(g, r));
    filled.push(...gaps);
  }
  return { rects: [...filled, ...overlays], conflicts, coverageDelta: allocated - footprint };
}

function accessWidthForType(typology) {
  return typology === "gallery" ? MIN_GAL : MIN_CORR;
}

function apartmentAccessMetrics(rects, typology) {
  const kinds = typology === "gallery" ? ["gallery"] : typology === "core" ? ["corridor"] : ["corridor", "gallery", "core"];
  const circulation = rects.filter((r) => kinds.includes(r.kind) && !r.overlay);
  const required = accessWidthForType(typology);
  const links = rects.filter((r) => r.kind === "apt" && !r.overlay).map((apartment) => ({
    apartment,
    width: Math.max(0, ...circulation.map((c) => sharedEdgeMid(apartment, c)?.length || 0)),
  }));
  return { required, links, weak: links.filter((link) => link.width < required - 1e-9) };
}

function drawnStairPairs(rects) {
  const paths = rects.filter((r) => ACCESS_PATH_KINDS.includes(r.kind) && !r.overlay);
  const comp = paths.map(() => -1);
  let nComp = 0;
  for (let i = 0; i < paths.length; i++) {
    if (comp[i] >= 0) continue;
    const queue = [i]; comp[i] = nComp;
    while (queue.length) {
      const current = queue.pop();
      for (let j = 0; j < paths.length; j++) {
        if (comp[j] < 0 && circulationLinkMid(paths[current], paths[j])) { comp[j] = nComp; queue.push(j); }
      }
    }
    nComp++;
  }
  const stairs = rects.filter((r) => r.kind === "stair" && !r.overlay);
  const groups = new Map();
  stairs.forEach((s, si) => paths.forEach((p, pi) => {
    if (!sharedEdgeMid(s, p)) return;
    if (!groups.has(comp[pi])) groups.set(comp[pi], new Set());
    groups.get(comp[pi]).add(si);
  }));
  const pairs = [];
  for (const group of groups.values()) {
    const indices = [...group];
    for (let i = 0; i < indices.length; i++) for (let j = i + 1; j < indices.length; j++) {
      const a = stairs[indices[i]], b = stairs[indices[j]];
      pairs.push({ a, b, distance: Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.z + a.d / 2 - b.z - b.d / 2) });
    }
  }
  return pairs;
}

function deadEndRuleOk(deadEnd) {
  const landingStair = deadEnd.nearest <= STAIR_W / 2 + 1e-9;
  const oneApartmentException = deadEnd.servedApartments === 1 && deadEnd.nearest <= DEAD_END + 1e-9;
  return landingStair || oneApartmentException;
}

// Portiek has its own single-escape-route regime under Bbl art. 4.69(4).
// Do not apply the general corridor/gallery dead-end heuristic to that typology.
function deadEndsOkForType(deadEnds, typology) {
  return typology === "portiek" || deadEnds.every((deadEnd) => deadEndRuleOk(deadEnd));
}

function auditDrawnEscape(result, bars) {
  const normalized = normalizeAccessGeometry(result.rects, bars);
  result.rects = normalized.rects;
  const geo = coreEscapeTravel(result.rects);
  const type = result.typology;
  const twoStairs = type === "corridor" || type === "core";
  const liftRequired = type === "core" || result.checks.some((c) => c.label.startsWith("Lift present"));
  const fmt = (v) => Number.isFinite(v) ? v.toFixed(1) : "not connected";
  const patch = (prefix, props) => {
    const check = result.checks.find((c) => c.label.startsWith(prefix));
    if (check) Object.assign(check, props);
  };
  const systemsOk = geo.systems.length > 0 && geo.systems.every((s) => {
    if (type === "core") return s.apartments >= 2 && s.stairs === 2 && s.portaledStairs === 2 && s.directStairs === 0 && s.lifts === 1 && s.liftPortaled === 1;
    if (type === "corridor") return s.stairs >= 2 && s.portaledStairs === s.stairs && (!liftRequired || (s.lifts >= 1 && s.liftPortaled >= 1));
    if (type === "gallery") return s.stairs >= 1 && s.portaledStairs === s.stairs && (!liftRequired || (s.lifts >= 1 && s.liftPortaled >= 1));
    return s.stairs === 1 && (s.portaledStairs === 1 || s.directStairs === 1);
  });
  const routeValue = twoStairs ? geo.maxTravel : geo.maxNearest;
  const routesOk = geo.unconnected === 0 && routeValue <= MAX_TRAVEL + 1e-9;
  const deadOk = deadEndsOkForType(geo.deadEnds, type);
  const coveredEnds = geo.deadEnds.filter((d) => d.nearest <= STAIR_W / 2 + 1e-9).length;
  const exceptionEnds = geo.deadEnds.filter((d) => d.nearest > STAIR_W / 2 + 1e-9 && d.servedApartments === 1 && d.nearest <= DEAD_END + 1e-9).length;
  const portiekExceptionEnds = type === "portiek" ? geo.deadEnds.length : 0;
  const failedEnds = type === "portiek" ? 0 : geo.deadEnds.filter((d) => !deadEndRuleOk(d)).length;
  const maxDead = geo.deadEnds.length ? Math.max(...geo.deadEnds.map((d) => d.nearest)) : 0;
  const accessMetrics = apartmentAccessMetrics(result.rects, type);
  const accessWidthOk = accessMetrics.weak.length === 0;
  const stairPairs = drawnStairPairs(result.rects);
  const closeStairPairs = stairPairs.filter((pair) => pair.distance < MIN_STAIR_GAP - 1e-9);
  const stairSpacingOk = type === "core" || closeStairPairs.length === 0;
  const minStairPair = stairPairs.length ? Math.min(...stairPairs.map((pair) => pair.distance)) : null;

  if (type === "corridor") {
    patch("Escape travel ≤", { ok: geo.unconnected === 0 && geo.maxNearest <= MAX_TRAVEL + 1e-9,
      detail: `longest ${fmt(geo.maxNearest)} m through the drawn circulation` });
    patch("Second escape direction", { ok: geo.unconnected === 0 && geo.maxTravel <= MAX_TRAVEL + 1e-9,
      detail: geo.maxTravel === Infinity ? "not everywhere on the drawn network" : `2nd stair ≤ ${fmt(geo.maxTravel)} m on the drawn network` });
    patch("No dead ends", { label: "Dead ends: landing stair or one-apartment exception", ok: deadOk,
      detail: `${coveredEnds} landing · ${exceptionEnds} one-apartment · ${failedEnds} failed` });
  } else if (type === "gallery") {
    patch("Escape travel ≤", { ok: geo.unconnected === 0 && geo.maxNearest <= MAX_TRAVEL + 1e-9,
      detail: `longest ${fmt(geo.maxNearest)} m through the drawn gallery` });
    patch("Every gallery dead end", { label: "Dead ends: landing stair or one-apartment exception", ok: deadOk,
      detail: `${coveredEnds} landing · ${exceptionEnds} one-apartment · ${failedEnds} failed` });
  } else if (type === "portiek") {
    patch("Single escape route", { ok: routesOk, detail: `longest ${fmt(geo.maxNearest)} m on the drawn network` });
    patch("One stair per wing", { ok: systemsOk, detail: `${geo.systems.length} drawn circulation systems, each with one accessible stair` });
  } else if (type === "core") {
    const ring = coreRingGeometryOk(result.rects, bars);
    patch("Continuous central corridor ring", { ok: ring.ok,
      detail: ring.ok ? `${ring.reports.length} centered four-segment ring${ring.reports.length === 1 ? "" : "s"} · all apartments open onto the loop` : "broken loop, off-center core or apartment without a direct ring door" });
    patch("Escape travel to both stairs", { ok: routesOk,
      detail: Number.isFinite(geo.maxTravel) ? `longest second-stair route ${fmt(geo.maxTravel)} m through the drawn core` : "disconnected door or missing second stair" });
    patch("Two core stairs", { ok: systemsOk, detail: `${geo.systems.map((s) => `${s.portaledStairs}/${s.stairs}`).join(", ") || "0/0"} portaled stairs per drawn system` });
    patch("One lift with lobby", { ok: systemsOk, detail: `${geo.systems.map((s) => `${s.liftPortaled}/${s.lifts}`).join(", ") || "0/0"} lifts with lobby per drawn system` });
    patch("Core circulation dead ends", { label: "Dead ends: landing stair or one-apartment exception", ok: deadOk,
      detail: `${coveredEnds} landing · ${exceptionEnds} one-apartment · ${failedEnds} failed` });
  }
  if (liftRequired && type !== "core") {
    patch("Lift present", { ok: systemsOk,
      detail: `${geo.systems.map((s) => `${s.liftPortaled}/${s.lifts}`).join(", ") || "0/0"} lifts with a connected lobby per drawn system` });
  }
  result.checks.push(
    { label: `Apartment door widths ≥ ${accessMetrics.required} m`, ok: accessWidthOk,
      detail: `${accessMetrics.weak.length}/${accessMetrics.links.length} below minimum${accessMetrics.links.length ? ` · smallest ${Math.min(...accessMetrics.links.map((link) => link.width)).toFixed(1)} m` : ""}` },
    { label: `Stair spacing ≥ ${MIN_STAIR_GAP} m within connected systems (core excepted)`, ok: stairSpacingOk,
      detail: type === "core"
        ? `core exception · closest pair ${minStairPair === null ? "n/a" : `${minStairPair.toFixed(1)} m`}`
        : closeStairPairs.length ? `${closeStairPairs.length} close pairs · closest ${minStairPair.toFixed(1)} m` : `closest pair ${minStairPair === null ? "n/a" : `${minStairPair.toFixed(1)} m`}` },
    { label: type === "portiek" ? "Drawn dead-end rule (portiek exception)" : "Drawn dead-end rule", ok: deadOk,
      detail: type === "portiek"
        ? `${portiekExceptionEnds} dead end${portiekExceptionEnds === 1 ? "" : "s"} accepted under the portiek exception · single-route travel still checked`
        : `${coveredEnds} landing · ${exceptionEnds} one-apartment · ${failedEnds} failed` },
    { label: "Drawn circulation systems, stairs and lifts", ok: systemsOk,
      detail: `${geo.systems.length} connected system${geo.systems.length === 1 ? "" : "s"} audited on the drawn geometry` },
    { label: "Access geometry without overlaps", ok: normalized.conflicts.length === 0,
      detail: normalized.conflicts.length ? `${normalized.conflicts.length} shaft, portal, apartment or circulation conflicts` : "no double-counted access geometry" },
    { label: "Footprint fully allocated", ok: Math.abs(normalized.coverageDelta) <= 0.1,
      detail: Math.abs(normalized.coverageDelta) <= 0.1 ? "drawn rectangles cover the volume once" : `${normalized.coverageDelta.toFixed(1)} m² gap or double count after union` }
  );
  return geo;
}

function auditSharedAccess(result, bars, groundRequired = true) {
  const upperGeo = auditDrawnEscape(result, bars);
  const upper = auditCirculation(result.rects, bars);
  const twoStairs = result.typology === "corridor" || result.typology === "core";
  const upperRoutesOk = upperGeo.unconnected === 0 && (twoStairs ? upperGeo.maxTravel : upperGeo.maxNearest) <= MAX_TRAVEL + 1e-9;
  if (!groundRequired) {
    const upperOk = upper.apartments > 0 && upper.unconnected === 0 && upperRoutesOk;
    result.checks.push({ label: "Apartment doors connected to circulation", ok: upperOk,
      detail: `${upper.apartments} doors · ${upper.unconnected} unconnected on this upper band` });
    result.feasible = upper.apartments > 0 && upperOk && result.checks.every((c) => c.info || c.ok);
    return result;
  }
  const groundPlan = makeGroundEntrance(result.rects, bars, result.typology);
  const ground = auditCirculation(groundPlan.rects, bars);
  const groundGeo = coreEscapeTravel(groundPlan.rects);
  const groundRouteValue = twoStairs ? groundGeo.maxTravel : groundGeo.maxNearest;
  const groundDeadOk = deadEndsOkForType(groundGeo.deadEnds, result.typology);
  const groundAccessMetrics = apartmentAccessMetrics(groundPlan.rects, result.typology);
  const groundWidthOk = groundAccessMetrics.weak.length === 0;
  const groundCloseStairPairs = drawnStairPairs(groundPlan.rects).filter((pair) => pair.distance < MIN_STAIR_GAP - 1e-9);
  const groundStairSpacingOk = result.typology === "core" || groundCloseStairPairs.length === 0;
  const groundRingOk = result.typology !== "core" || coreRingGeometryOk(groundPlan.rects, bars).ok;
  const groundRoutesOk = groundGeo.unconnected === 0 && groundRouteValue <= MAX_TRAVEL + 1e-9 && groundDeadOk && groundRingOk && groundStairSpacingOk;
  const accessOk = upper.apartments > 0 && upper.unconnected === 0 && ground.unconnected === 0 && upperRoutesOk && groundWidthOk;
  const entranceCount = ground.components.filter((c) => c.entrance).length;
  const entranceOk = ground.components.length > 0 && entranceCount === ground.components.length && groundPlan.missing === 0;
  const upperAccess = result.rects.filter((r) => ACCESS_PATH_KINDS.includes(r.kind) || r.kind === "stair" || r.kind === "lift");
  const entranceMinWidth = accessWidthForType(result.typology);
  const entranceLinkWidth = (e) => Math.max(0, ...groundPlan.rects.filter((r) =>
    ACCESS_CIRC_KINDS.includes(r.kind) && r.kind !== "entrance").map((r) => sharedEdgeMid(e, r)?.length || 0));
  groundPlan.entrances.forEach((e) => {
    e.measuredApartmentHits = result.rects.filter((r) => r.kind === "apt" && overlapBox(r, e).area > 1e-9).length;
    const members = ground.components.find((c) => c.members.some((r) => r.kind === "entrance" &&
      Math.abs(r.x - e.x) < 1e-6 && Math.abs(r.z - e.z) < 1e-6 && Math.abs(r.w - e.w) < 1e-6 && Math.abs(r.d - e.d) < 1e-6))?.members || [];
    const componentBars = bars.filter((bar) => members.some((m) => overlapBox(m, bar).area > 0.05));
    const stairs = result.rects.filter((r) => r.kind === "stair" && componentBars.some((bar) => overlapBox(r, bar).area > 0.05));
    const pc = { x: e.x + e.w / 2, z: e.z + e.d / 2 };
    e.measuredStairDistance = stairs.length ? Math.min(...stairs.map((s) =>
      Math.hypot(pc.x - s.x - s.w / 2, pc.z - s.z - s.d / 2))) : Infinity;
  });
  const entranceStripOk = groundPlan.entrances.length > 0 && groundPlan.entrances.every((e) =>
    hasWindow(e, bars) && upperAccess.every((r) => overlapBox(e, r).area <= 0.01) && entranceLinkWidth(e) >= entranceMinWidth - 1e-9);
  const entranceImpactOk = groundPlan.entrances.length > 0 && groundPlan.entrances.every((e) =>
    e.apartmentHits <= 1 && e.measuredApartmentHits <= 1);
  const entranceStairOk = groundPlan.entrances.length > 0 && groundPlan.entrances.every((e) =>
    Number.isFinite(e.measuredStairDistance) && e.measuredStairDistance <= MAX_ENTRANCE_STAIR + 1e-9);
  const singleApartmentEntrances = groundPlan.entrances.filter((e) => e.measuredApartmentHits <= 1).length;
  const stairDistances = groundPlan.entrances.map((e) => e.measuredStairDistance).filter(Number.isFinite);
  const averageStairDistance = stairDistances.length
    ? stairDistances.reduce((sum, distance) => sum + distance, 0) / stairDistances.length : null;
  result.groundRects = groundPlan.rects;
  result.checks.push(
    { label: "Apartment doors connected to circulation", ok: accessOk,
      detail: `${upper.apartments} upper doors · ${upper.unconnected} upper and ${ground.unconnected} ground unconnected` },
    { label: `Ground apartment door widths ≥ ${groundAccessMetrics.required} m`, ok: groundWidthOk,
      detail: `${groundAccessMetrics.weak.length}/${groundAccessMetrics.links.length} below minimum` },
    { label: "Ground-floor stair spacing", ok: groundStairSpacingOk,
      detail: result.typology === "core" ? "core exception" : `${groundCloseStairPairs.length} close pairs` },
    { label: "Ground-floor exterior entrance per circulation system", ok: entranceOk,
      detail: `${entranceCount}/${ground.components.length} systems with an entrance between circulation and facade` },
    { label: "Entrances outside circulation in facade strips", ok: entranceStripOk,
      detail: `${groundPlan.entrances.length} facade-strip candidates · connection ≥ ${entranceMinWidth} m · no circulation area consumed` },
    { label: "Entrances affect at most one apartment", ok: entranceImpactOk,
      detail: `${singleApartmentEntrances}/${groundPlan.entrances.length} within the one-apartment limit` },
    { label: `Entrance to nearest stair ≤ ${MAX_ENTRANCE_STAIR} m`, ok: entranceStairOk,
      detail: groundPlan.entrances.length ? `longest ${Math.max(...groundPlan.entrances.map((e) => e.measuredStairDistance)).toFixed(1)} m` : "no entrance placed" },
    { label: "Ground entrance apartment impact and stair proximity", info: true,
      detail: groundPlan.entrances.length
        ? `${singleApartmentEntrances}/${groundPlan.entrances.length} affect at most one apartment · average nearest stair ${averageStairDistance === null ? "not available" : `${averageStairDistance.toFixed(1)} m`}`
        : "no entrance placed" },
    { label: "Ground-floor drawn escape routes", ok: groundRoutesOk,
      detail: `longest ${Number.isFinite(groundRouteValue) ? groundRouteValue.toFixed(1) : "not connected"} m · ${groundGeo.unconnected} unconnected doors${result.typology === "portiek" ? " · portiek dead-end exception applied" : ""}` }
  );
  result.feasible = upper.apartments > 0 && accessOk && entranceOk && entranceStripOk && entranceImpactOk && entranceStairOk && groundRoutesOk && result.checks.every((c) => c.info || c.ok);
  result.note += ` Ground floor: ${groundPlan.entrances.length} exterior entrance${groundPlan.entrances.length === 1 ? "" : "s"} placed in the facade strips, limited to one affected apartment and ${MAX_ENTRANCE_STAIR} m from the nearest associated stair, without taking circulation area; upper floors are unchanged.`;
  return result;
}

// Measure escape routes on the drawn rectangles, not on a separate planning
// graph. Feature points sit at real shared edges, apartment doors, stair
// portals and circulation endpoints. Straight segments between feature points
// stay inside each convex rectangle, so disconnected corners and missing
// landing stairs cannot be hidden by a centre-point estimate.
function coreEscapeTravel(rects) {
  const nodes = [], nodeKeys = new Map();
  const node = (p) => {
    const key = `${p.x.toFixed(2)}:${p.z.toFixed(2)}`;
    if (nodeKeys.has(key)) return nodeKeys.get(key);
    const n = nodes.length;
    nodes.push({ x: p.x, z: p.z, adj: [] });
    nodeKeys.set(key, n);
    return n;
  };
  const addEdge = (a, b) => {
    if (a === b) return;
    const w = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].z - nodes[b].z);
    if (w <= 1e-9) return;
    nodes[a].adj.push({ to: b, w }); nodes[b].adj.push({ to: a, w });
  };
  const center = (r) => ({ x: r.x + r.w / 2, z: r.z + r.d / 2 });
  const onBoundary = (p, r) => {
    const eps = 0.08;
    const inside = p.x >= r.x - eps && p.x <= r.x + r.w + eps && p.z >= r.z - eps && p.z <= r.z + r.d + eps;
    return inside && (Math.abs(p.x - r.x) <= eps || Math.abs(p.x - r.x - r.w) <= eps ||
      Math.abs(p.z - r.z) <= eps || Math.abs(p.z - r.z - r.d) <= eps);
  };
  const pathRects = rects.filter((r) => ACCESS_PATH_KINDS.includes(r.kind) && !r.overlay);
  const local = pathRects.map(() => new Set());
  const addLocal = (ri, p) => { const n = node(p); local[ri].add(n); return n; };
  pathRects.forEach((r, ri) => addLocal(ri, center(r)));
  for (let i = 0; i < pathRects.length; i++) {
    for (let j = i + 1; j < pathRects.length; j++) {
      const mid = circulationLinkMid(pathRects[i], pathRects[j]);
      if (mid) { addLocal(i, mid); addLocal(j, mid); }
    }
  }

  const stairs = rects.filter((r) => r.kind === "stair" && !r.overlay);
  const targets = [], targetKeys = new Set(), portaled = new Set(), direct = new Set();
  const landingTargets = [], landingKeys = new Set();
  const addTarget = (si, ri, p) => {
    const n = addLocal(ri, p), key = `${si}:${n}`;
    if (!targetKeys.has(key)) { targetKeys.add(key); targets.push({ stair: si, rect: ri, node: n }); }
  };
  const addLanding = (si, ri, p) => {
    const r = pathRects[ri];
    const projected = r.w >= r.d
      ? { x: Math.max(r.x, Math.min(r.x + r.w, p.x)), z: r.z + r.d / 2 }
      : { x: r.x + r.w / 2, z: Math.max(r.z, Math.min(r.z + r.d, p.z)) };
    const n = addLocal(ri, projected), key = `${si}:${n}`;
    if (!landingKeys.has(key)) { landingKeys.add(key); landingTargets.push({ stair: si, rect: ri, node: n }); }
  };
  stairs.forEach((s, si) => {
    pathRects.forEach((p, pi) => {
      const mid = sharedEdgeMid(s, p);
      if (!mid) return;
      if (p.kind === "portal") {
        addTarget(si, pi, mid); portaled.add(si);
        pathRects.forEach((c, ci) => {
          if (!ACCESS_CIRC_KINDS.includes(c.kind)) return;
          const landing = sharedEdgeMid(p, c);
          if (landing) addLanding(si, ci, landing);
        });
      }
      if (ACCESS_CIRC_KINDS.includes(p.kind)) { addTarget(si, pi, mid); addLanding(si, pi, mid); direct.add(si); }
    });
  });

  const lifts = rects.filter((r) => r.kind === "lift" && !r.overlay);
  const liftLinks = lifts.map((l) => pathRects.map((p, pi) => ({ p, pi }))
    .filter(({ p }) => p.kind === "lobby" && sharedEdgeMid(l, p)).map(({ pi }) => pi));
  const liftPortaled = liftLinks.some((links) => links.length > 0);
  const apartments = rects.filter((r) => r.kind === "apt");
  const doorNodes = apartments.map((a) => {
    const doors = [];
    pathRects.forEach((c, ci) => {
      if (["portal", "lobby"].includes(c.kind)) return;
      const mid = sharedEdgeMid(a, c);
      if (mid) doors.push(addLocal(ci, mid));
    });
    return doors;
  });

  // Only the short-edge midpoints of elongated circulation rectangles are
  // candidate dead ends. Long open gallery edges and apartment door leaves
  // are not circulation dead ends. A endpoint joined to another path rectangle
  // is a junction, not a dead end.
  const deadNodes = [];
  pathRects.forEach((r, ri) => {
    if (!ACCESS_CIRC_KINDS.includes(r.kind) || r.kind === "entrance") return;
    const horizontal = r.w >= r.d, long = horizontal ? r.w : r.d, short = horizontal ? r.d : r.w;
    if (long < 2 || long < short * 1.5) return;
    const ends = horizontal
      ? [{ x: r.x, z: r.z + r.d / 2 }, { x: r.x + r.w, z: r.z + r.d / 2 }]
      : [{ x: r.x + r.w / 2, z: r.z }, { x: r.x + r.w / 2, z: r.z + r.d }];
    for (const p of ends) {
      const joined = pathRects.some((q, qi) => qi !== ri && circulationLinkMid(r, q) &&
        (onBoundary(p, q) || circulationJoinCoversEnd(r, q, p)));
      if (!joined) deadNodes.push({ rect: ri, node: addLocal(ri, p), x: p.x, z: p.z });
    }
  });

  // Complete graphs inside each convex rectangle allow a door near one end to
  // reach a stair near the same end directly, without detouring via its centre.
  local.forEach((set) => {
    const list = [...set];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) addEdge(list[i], list[j]);
  });
  const dijkstra = (src) => {
    const d = nodes.map(() => Infinity), used = new Set();
    d[src] = 0;
    for (;;) {
      let u = -1, best = Infinity;
      for (let i = 0; i < nodes.length; i++) if (!used.has(i) && d[i] < best) { best = d[i]; u = i; }
      if (u < 0) break;
      used.add(u);
      for (const e of nodes[u].adj) if (d[e.to] > best + e.w) d[e.to] = best + e.w;
    }
    return d;
  };
  const targetDists = targets.map((t) => dijkstra(t.node));
  const landingDists = landingTargets.map((t) => dijkstra(t.node));
  let maxTravel = 0, maxNearest = 0, unconnected = 0;
  apartments.forEach((a, ai) => {
    const byStair = stairs.map((s, si) => {
      let best = Infinity;
      targets.forEach((t, ti) => {
        if (t.stair !== si) return;
        doorNodes[ai].forEach((d) => { best = Math.min(best, targetDists[ti][d]); });
      });
      return best;
    }).sort((a, b) => a - b);
    if (!doorNodes[ai].length || !Number.isFinite(byStair[0])) unconnected++;
    maxNearest = Math.max(maxNearest, byStair[0] ?? Infinity);
    maxTravel = Math.max(maxTravel, byStair[1] ?? Infinity);
  });
  const deadEnds = deadNodes.map((d) => ({
    ...d, nearest: landingTargets.length ? Math.min(...landingTargets.map((t, ti) => landingDists[ti][d.node])) : Infinity,
  }));

  // Actual path components, including portals and lobbies, with their stairs,
  // lifts, apartments and dead ends. These counts drive the hard checks.
  const compOf = pathRects.map(() => -1);
  let nComp = 0;
  for (let i = 0; i < pathRects.length; i++) {
    if (compOf[i] >= 0) continue;
    const queue = [i]; compOf[i] = nComp;
    while (queue.length) {
      const current = queue.pop();
      for (let j = 0; j < pathRects.length; j++) {
        if (compOf[j] < 0 && circulationLinkMid(pathRects[current], pathRects[j])) { compOf[j] = nComp; queue.push(j); }
      }
    }
    nComp++;
  }
  deadEnds.forEach((d) => {
    const direct = apartments.filter((a) => sharedEdgeMid(a, pathRects[d.rect])).length;
    if (direct > 0) { d.servedApartments = direct; return; }
    const members = pathRects.filter((r, i) => compOf[i] === compOf[d.rect] && ACCESS_CIRC_KINDS.includes(r.kind));
    d.servedApartments = apartments.filter((a) => members.some((m) => sharedEdgeMid(a, m))).length;
  });
  const systems = [];
  for (let c = 0; c < nComp; c++) {
    const indices = pathRects.map((r, i) => i).filter((i) => compOf[i] === c);
    const members = indices.map((i) => pathRects[i]);
    if (!members.some((r) => ACCESS_CIRC_KINDS.includes(r.kind))) continue;
    const stairSet = new Set(targets.filter((t) => compOf[t.rect] === c).map((t) => t.stair));
    const portaledSet = new Set([...stairSet].filter((si) => portaled.has(si)));
    const directSet = new Set([...stairSet].filter((si) => direct.has(si)));
    const liftSet = new Set(), liftPortaledSet = new Set();
    liftLinks.forEach((links, li) => {
      if (links.some((pi) => compOf[pi] === c)) { liftSet.add(li); liftPortaledSet.add(li); }
    });
    const systemDeadEnds = deadEnds.filter((d) => compOf[d.rect] === c);
    systems.push({
      stairs: stairSet.size, portaledStairs: portaledSet.size, directStairs: directSet.size,
      lifts: liftSet.size, liftPortaled: liftPortaledSet.size,
      apartments: apartments.filter((a) => members.some((m) => ACCESS_CIRC_KINDS.includes(m.kind) && sharedEdgeMid(a, m))).length,
      deadEnds: systemDeadEnds.length,
      deadEndsWithStair: systemDeadEnds.filter((d) => d.nearest <= STAIR_W / 2 + 1e-9).length,
      maxDeadEndStair: systemDeadEnds.length ? Math.max(...systemDeadEnds.map((d) => d.nearest)) : 0,
    });
  }
  return { maxTravel, maxNearest, unconnected, stairCount: stairs.length,
    portaledStairs: portaled.size, directStairs: direct.size,
    liftCount: lifts.length, liftPortaled, deadEnds, systems,
    ok: stairs.length === 2 && portaled.size === 2 && lifts.length === 1 && liftPortaled && unconnected === 0 && maxTravel <= MAX_TRAVEL + 1e-9 };
}

// Per-wing floor count: a bar can carry its own `floors` (split-level
// volumes); otherwise the global floorsN applies.
function floorsOf(bar, floorsN) {
  return Math.max(1, Math.round(bar.floors ?? floorsN));
}
function maxFloors(bars, floorsN) {
  return Math.max(...bars.map((b) => floorsOf(b, floorsN)));
}

// Join collinear wings that share a full edge into one larger wing.
// Wings with different floor counts are never merged (split-level volumes).
function mergeBars(bars) {
  const list = bars.map((b) => ({ ...b }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < list.length && !merged; i++) {
      for (let j = i + 1; j < list.length && !merged; j++) {
        const a = list[i], b = list[j];
        if ((a.floors ?? 0) !== (b.floors ?? 0)) continue;
        const keepFloors = a.floors !== undefined ? { floors: a.floors } : {};
        if (Math.abs(a.z - b.z) < 1e-6 && Math.abs(a.d - b.d) < 1e-6 &&
            (Math.abs(a.x + a.w - b.x) < 1e-6 || Math.abs(b.x + b.w - a.x) < 1e-6)) {
          list[i] = { x: Math.min(a.x, b.x), z: a.z, w: a.w + b.w, d: a.d, ...keepFloors };
          list.splice(j, 1); merged = true;
        } else if (Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.w - b.w) < 1e-6 &&
            (Math.abs(a.z + a.d - b.z) < 1e-6 || Math.abs(b.z + b.d - a.z) < 1e-6)) {
          list[i] = { x: a.x, z: Math.min(a.z, b.z), w: a.w, d: a.d + b.d, ...keepFloors };
          list.splice(j, 1); merged = true;
        }
      }
    }
  }
  return list;
}

// Window judgment: an apartment is valid only if at least ONE of its four
// sides lies completely along an exterior edge of the volume. A side that is
// even partially covered by another wing does not count, and interior sides
// (corridor, neighbouring units, core) never count.
function sideFullyExterior(r, bars, side) {
  const eps = 0.05;
  const len = side === "minZ" || side === "maxZ" ? r.w : r.d;
  const N = Math.min(40, Math.max(4, Math.ceil(len / 0.5)));
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N;
    let px, pz;
    if (side === "minZ") { px = r.x + t * r.w; pz = r.z - eps; }
    else if (side === "maxZ") { px = r.x + t * r.w; pz = r.z + r.d + eps; }
    else if (side === "minX") { pz = r.z + t * r.d; px = r.x - eps; }
    else { pz = r.z + t * r.d; px = r.x + r.w + eps; }
    // The sample point must lie outside ALL wings, including its own.
    for (const b of bars) {
      if (px > b.x + 1e-9 && px < b.x + b.w - 1e-9 && pz > b.z + 1e-9 && pz < b.z + b.d - 1e-9) return false;
    }
  }
  return true;
}
function hasWindow(r, bars) {
  return sideFullyExterior(r, bars, "minZ") || sideFullyExterior(r, bars, "maxZ") ||
    sideFullyExterior(r, bars, "minX") || sideFullyExterior(r, bars, "maxX");
}
// Daylight preference (advisory, not a hard norm): at least one of the
// apartment's LONGEST sides should be 100% exterior, so the main window
// wall can be fully glazed. Square units count any fully exterior side.
function longestSideExterior(r, bars) {
  const maxLen = Math.max(r.w, r.d);
  const isLong = (len) => Math.abs(len - maxLen) <= 1e-6;
  if (isLong(r.w) && (sideFullyExterior(r, bars, "minZ") || sideFullyExterior(r, bars, "maxZ"))) return true;
  if (isLong(r.d) && (sideFullyExterior(r, bars, "minX") || sideFullyExterior(r, bars, "maxX"))) return true;
  return false;
}
function daylightRatio(rects, bars) {
  const apts = rects.filter((r) => r.kind === "apt");
  if (!apts.length) return 0;
  return apts.filter((r) => longestSideExterior(r, bars)).length / apts.length;
}

const TYPE_LABEL = {
  rowhouses: "Individual rowhouses",
  corridor: "Corridor access (gang)",
  portiek: "Portico access (portiek)",
  gallery: "Gallery access (galerij)",
  core: "Central access core",
};

function genTypology(type, bars, floorsN, rand, modular, fixedAccess, endApts = true, endRand = rand, program = null, settings = {}) {
  const liftRequired = (maxFloors(bars, floorsN) - 1) * FLOOR_H > 10;
  const liftEnabled = settings.liftEnabled !== false;
  const needLift = type === "core" || ((type === "corridor" || type === "gallery") && (liftRequired || liftEnabled));
  const typologySettings = { ...settings, liftRequired, liftEnabled, needLift };
  const fixed = fixedAccess && fixedAccess.kind === type ? fixedAccess : null;
  if (type === "corridor") return auditSharedAccess(genCorridorJoined(bars, floorsN, rand, modular, needLift, fixed, endApts, endRand, program, typologySettings), bars, !fixed);
  if (type === "portiek") return auditSharedAccess(genPortiek(bars, floorsN, rand, modular, fixed, program, typologySettings), bars, !fixed);
  if (type === "gallery") return auditSharedAccess(genGalleryJoined(bars, floorsN, rand, modular, needLift, fixed, endApts, endRand, program, typologySettings), bars, !fixed);
  const nFloors = Math.max(...bars.map((b) => type === "rowhouses" ? Math.max(1, Math.min(floorsOf(b, floorsN), 3)) : floorsOf(b, floorsN)));
  let rects = [], feasible = true, maxTravel = 0, minDepth = Infinity, apts = 0, minCommW = Infinity;
  let maxDeadEnd = 0, coreAccessOk = true, coreRingOk = true, coreStairTotal = 0, corePortaledTotal = 0;
  let coreLiftTotal = 0, coreLiftPortaledTotal = 0;
  const coreAccess = [];
  const rowAccess = [];
  bars.forEach((bar, bi) => {
    const horizontal = bar.w >= bar.d;
    const uLen = horizontal ? bar.w : bar.d;
    const vLen = horizontal ? bar.d : bar.w;
    let res;
    const fixedW = fixed && fixed.wings ? fixed.wings.find((w) => w.bar === bi) : null;
    if (type === "rowhouses") {
      res = rowBar(uLen, vLen, rand, modular, program, typologySettings, bar, horizontal, fixedW);
      if (Number.isFinite(res.minDepth) && res.minDepth > 0) rowAccess.push({ bar: bi, depth: res.minDepth });
    } else {
      res = coreBar(uLen, vLen, rand, modular, fixedW, program, typologySettings, bar, horizontal);
      maxDeadEnd = Math.max(maxDeadEnd, res.maxDeadEnd);
      coreAccessOk = coreAccessOk && res.accessOk === true;
      coreRingOk = coreRingOk && res.ringOk === true && res.exteriorAccessOk === true;
      coreStairTotal += res.stairCount || 0;
      corePortaledTotal += res.portaledStairs || 0;
      coreLiftTotal += res.liftCount || 0;
      coreLiftPortaledTotal += res.liftPortaled ? 1 : 0;
      if (res.access) coreAccess.push({ bar: bi, ...res.access });
    }
    if (!res.feasible) feasible = false;
    maxTravel = Math.max(maxTravel, res.maxTravel);
    minDepth = Math.min(minDepth, res.minDepth);
    if (res.corrW !== undefined) minCommW = Math.min(minCommW, res.corrW);
    if (res.galW !== undefined) minCommW = Math.min(minCommW, res.galW);
    rects = rects.concat(mapRects(bar, horizontal, res.rects));
  });
  // Units without a fully exterior side have no window surface:
  // convert them to structure instead of drawing impossible apartments.
  let removed = 0;
  rects = rects.map((r) => {
    if (r.kind !== "apt") return r;
    if (!hasWindow(r, bars)) {
      removed++;
      return { ...r, kind: "residual", label: "no window" };
    }
    return r;
  });
  apts = rects.filter((r) => r.kind === "apt").length;
  feasible = feasible && apts > 0;
  const wings = bars.length > 1 ? ` ${bars.length} wings, each with its own access.` : "";
  const depthNorm = depthNormFor(settings, modular, 5);

  let checks;
  if (type === "rowhouses") {
    const ownExits = rects.filter((r) => r.kind === "apt").every((r) => hasWindow(r, bars));
    checks = [
      { label: "Escape: own exterior exit per dwelling", ok: ownExits, detail: "ground and upper dwellings have individual exits; no shared lobby" },
      { label: "Lift not required (top floor ≤ 10 m)", ok: true, detail: `top floor ${round1((nFloors - 1) * FLOOR_H)} m` },
    ];
  } else if (type === "core") {
    checks = [
      { label: "Continuous central corridor ring", ok: coreRingOk,
        detail: "four connected corridor segments per core · every apartment opens onto the outer ring" },
      { label: `Escape travel to both stairs ≤ ${MAX_TRAVEL} m`, ok: coreAccessOk && maxTravel <= MAX_TRAVEL + 1e-9,
        detail: maxTravel === Infinity ? "disconnected door or missing second stair" : `longest second-stair route ${maxTravel.toFixed(1)} m through the core network` },
      { label: "Two core stairs, each with its own portal", ok: coreStairTotal === bars.length * 2 && corePortaledTotal === coreStairTotal,
        detail: `${corePortaledTotal}/${coreStairTotal} stairs with a connected portal` },
      { label: "One lift with lobby in each core", ok: coreLiftTotal === bars.length && coreLiftPortaledTotal === coreLiftTotal,
        detail: `${coreLiftPortaledTotal}/${coreLiftTotal} lifts with a connected lobby` },
      { label: `Core circulation dead ends ≤ ${DEAD_END} m`, ok: maxDeadEnd <= DEAD_END + 1e-9,
        detail: maxDeadEnd === Infinity ? "invalid core dimensions" : `longest drawn dead-end route ${round1(maxDeadEnd)} m` },
      { label: `Core circulation width ≥ ${MIN_CORR} m`, ok: Number.isFinite(minCommW) && minCommW >= MIN_CORR - 1e-9,
        detail: Number.isFinite(minCommW) ? `${round1(minCommW)} m clear ring circulation` : "no feasible core" },
      { label: `Apartment depth ≥ ${depthNorm} m${modular ? " (allowed depths)" : ""}`, ok: Number.isFinite(minDepth) && minDepth >= depthNorm - 1e-9,
        detail: Number.isFinite(minDepth) ? `${round1(minDepth)} m` : "no feasible apartment band" },
    ];
  }
  checks.push({
    label: "Daylight: ≥1 edge 100% exterior on every apartment",
    ok: true,
    detail: removed ? `${removed} unit${removed === 1 ? "" : "s"} without a fully exterior side → structure` : "all units have a fully exterior side",
  });
  const notes = {
    rowhouses: "Each house has its own exterior exit; no shared communication or lobby is needed.",
    corridor: "Double-loaded central corridor per wing, stairs at both ends and in between.",
    gallery: "Single-loaded open gallery per wing; stairs at both ends and in between.",
    core: "A centered service core with two opposite stairs, separate portals and one lift with lobby. Four corridor segments form a continuous ring, and every perimeter apartment opens directly onto that ring.",
  };
  const result = { typology: type, label: TYPE_LABEL[type], nFloors, rects, feasible, maxTravel, checks,
    note: notes[type] + wings,
    ...(type === "core" ? { access: { kind: "core", wings: coreAccess } } : {}),
    ...(type === "rowhouses" ? { access: { kind: "rowhouses", wings: rowAccess } } : {}) };
  if (type === "rowhouses") result.feasible = result.feasible && result.checks.every((c) => c.info || c.ok);
  return type === "core" ? auditSharedAccess(result, bars, !fixed) : result;
}

const GEN_TYPES = ["rowhouses", "corridor", "portiek", "gallery", "core"];

// ---------------------------------------------------------------------------
// Oriented wing geometry. Rectangles keep their local w/d dimensions and use
// x/z as the world position of their local origin. angle is degrees around
// that origin, so rigid transforms preserve areas, modules and escape distances.
// ---------------------------------------------------------------------------
function normalizedAngleDegrees(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  const angle = ((number % 360) + 360) % 360;
  return Math.abs(angle) <= 1e-9 || Math.abs(angle - 360) <= 1e-9 ? 0 : angle;
}
function hasOrientedBars(bars) {
  return bars.some((bar) => Math.abs(normalizedAngleDegrees(bar.angle)) > 1e-9);
}
function needsOrientedGeneration(bars) {
  // Connected axis-aligned presets retain the joined generator. The wing
  // editor marks origin edits explicitly, so positive disjoint or overlapping
  // custom origins also receive the oriented audit without changing legacy
  // axis-aligned generation for existing callers.
  return hasOrientedBars(bars) || bars.some((bar) => bar.forceOriented === true || bar.x < -1e-9 || bar.z < -1e-9);
}
function orientedPoint(rect, u, v) {
  const radians = normalizedAngleDegrees(rect.angle) * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  return { x: rect.x + u * cos - v * sin, z: rect.z + u * sin + v * cos };
}
function orientedCorners(rect) {
  return [orientedPoint(rect, 0, 0), orientedPoint(rect, rect.w, 0), orientedPoint(rect, rect.w, rect.d), orientedPoint(rect, 0, rect.d)];
}
function orientedCenter(rect) {
  return orientedPoint(rect, rect.w / 2, rect.d / 2);
}
function orientedBounds(rects) {
  const points = rects.flatMap((rect) => orientedCorners(rect));
  if (!points.length) return { minX: 0, minZ: 0, maxX: 0, maxZ: 0, W: 0, D: 0 };
  const minX = Math.min(...points.map((point) => point.x)), maxX = Math.max(...points.map((point) => point.x));
  const minZ = Math.min(...points.map((point) => point.z)), maxZ = Math.max(...points.map((point) => point.z));
  return { minX, minZ, maxX, maxZ, W: maxX - minX, D: maxZ - minZ };
}
function polygonSignedArea(points) {
  let sum = 0;
  for (let index = 0; index < points.length; index++) {
    const a = points[index], b = points[(index + 1) % points.length];
    sum += a.x * b.z - b.x * a.z;
  }
  return sum / 2;
}
function convexIntersectionPolygon(subject, clip) {
  if (subject.length < 3 || clip.length < 3) return [];
  const orientation = polygonSignedArea(clip) >= 0 ? 1 : -1;
  let output = subject.map((point) => ({ ...point }));
  for (let index = 0; index < clip.length && output.length; index++) {
    const a = clip[index], b = clip[(index + 1) % clip.length];
    const side = (point) => orientation * ((b.x - a.x) * (point.z - a.z) - (b.z - a.z) * (point.x - a.x));
    const input = output;
    output = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j], q = input[(j + 1) % input.length];
      const dp = side(p), dq = side(q);
      const pInside = dp >= -1e-9, qInside = dq >= -1e-9;
      if (pInside) output.push(p);
      if (pInside !== qInside && Math.abs(dp - dq) > 1e-12) {
        const t = dp / (dp - dq);
        output.push({ x: p.x + t * (q.x - p.x), z: p.z + t * (q.z - p.z) });
      }
    }
  }
  return output;
}
function orientedOverlapArea(a, b) {
  const intersection = convexIntersectionPolygon(orientedCorners(a), orientedCorners(b));
  return intersection.length >= 3 ? Math.abs(polygonSignedArea(intersection)) : 0;
}
function orientedPointInside(point, rect, tolerance = 1e-9) {
  const radians = normalizedAngleDegrees(rect.angle) * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const dx = point.x - rect.x, dz = point.z - rect.z;
  const u = dx * cos + dz * sin, v = -dx * sin + dz * cos;
  return u > tolerance && u < rect.w - tolerance && v > tolerance && v < rect.d - tolerance;
}

// Positive-length collinear edge contact. Centers must be on opposite sides,
// which prevents overlapping rectangles from acquiring a false door link.
function orientedSharedEdge(a, b) {
  const aCorners = orientedCorners(a), bCorners = orientedCorners(b);
  const aCenter = orientedCenter(a), bCenter = orientedCenter(b);
  let best = null;
  for (let i = 0; i < 4; i++) {
    const a0 = aCorners[i], a1 = aCorners[(i + 1) % 4];
    const dx = a1.x - a0.x, dz = a1.z - a0.z;
    const length = Math.hypot(dx, dz);
    if (length <= 0.05) continue;
    const sideA = dx * (aCenter.z - a0.z) - dz * (aCenter.x - a0.x);
    const sideB = dx * (bCenter.z - a0.z) - dz * (bCenter.x - a0.x);
    if (sideA * sideB >= -1e-7) continue;
    for (let j = 0; j < 4; j++) {
      const b0 = bCorners[j], b1 = bCorners[(j + 1) % 4];
      const ex = b1.x - b0.x, ez = b1.z - b0.z;
      const otherLength = Math.hypot(ex, ez);
      if (otherLength <= 0.05) continue;
      if (Math.abs(dx * ez - dz * ex) / (length * otherLength) > 1e-7) continue;
      if (Math.abs(dx * (b0.z - a0.z) - dz * (b0.x - a0.x)) / length > 0.05) continue;
      const length2 = length * length;
      const t0 = ((b0.x - a0.x) * dx + (b0.z - a0.z) * dz) / length2;
      const t1 = ((b1.x - a0.x) * dx + (b1.z - a0.z) * dz) / length2;
      const low = Math.max(0, Math.min(t0, t1)), high = Math.min(1, Math.max(t0, t1));
      const overlap = (high - low) * length;
      if (overlap <= 0.05 || (best && overlap <= best.length)) continue;
      const start = { x: a0.x + low * dx, z: a0.z + low * dz };
      const end = { x: a0.x + high * dx, z: a0.z + high * dz };
      best = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2, length: overlap, start, end };
    }
  }
  return best;
}
function orientedCirculationLink(a, b) {
  const aCenter = orientedCenter(a), bCenter = orientedCenter(b);
  const reach = (Math.hypot(a.w, a.d) + Math.hypot(b.w, b.d)) / 2 + 0.051;
  if (Math.hypot(aCenter.x - bCenter.x, aCenter.z - bCenter.z) > reach) return null;
  const shared = orientedSharedEdge(a, b);
  if (shared) return shared;
  const intersection = convexIntersectionPolygon(orientedCorners(a), orientedCorners(b));
  const overlap = intersection.length >= 3 ? Math.abs(polygonSignedArea(intersection)) : 0;
  if (overlap <= 0.01) return null;
  const center = intersection.reduce((sum, point) => ({ x: sum.x + point.x / intersection.length, z: sum.z + point.z / intersection.length }), { x: 0, z: 0 });
  return { ...center, length: Math.sqrt(overlap), overlap };
}
function orientedSideFullyExterior(rect, bars, edgeIndex) {
  const corners = orientedCorners(rect);
  const a = corners[edgeIndex], b = corners[(edgeIndex + 1) % 4];
  const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
  if (length <= 0.05) return false;
  // Corners are ordered with the interior on the left; outward is right.
  const outward = { x: dz / length, z: -dx / length };
  const samples = Math.min(40, Math.max(4, Math.ceil(length / 0.5)));
  for (let index = 0; index < samples; index++) {
    const t = (index + 0.5) / samples;
    const point = { x: a.x + t * dx + outward.x * 0.05, z: a.z + t * dz + outward.z * 0.05 };
    if (bars.some((bar) => orientedPointInside(point, bar))) return false;
  }
  return true;
}
function orientedHasWindow(rect, bars) {
  return [0, 1, 2, 3].some((edge) => orientedSideFullyExterior(rect, bars, edge));
}
function orientedLongestSideExterior(rect, bars) {
  const corners = orientedCorners(rect);
  const longest = Math.max(rect.w, rect.d);
  return [0, 1, 2, 3].some((edge) => {
    const a = corners[edge], b = corners[(edge + 1) % 4];
    return Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - longest) <= 1e-6 && orientedSideFullyExterior(rect, bars, edge);
  });
}
function transformOrientedRect(rect, wing, wingIndex) {
  const origin = orientedPoint(wing, rect.x, rect.z);
  return { ...rect, x: origin.x, z: origin.z, angle: normalizedAngleDegrees(wing.angle), wingIndex, localX: rect.x, localZ: rect.z };
}

const ORIENTED_ACCESS_KINDS = [...new Set([...ACCESS_PATH_KINDS, "stair", "lift"])];
function orientedAccessComponents(rects) {
  const nodes = rects.map((rect, index) => ({ rect, index })).filter(({ rect }) => !rect.overlay && ORIENTED_ACCESS_KINDS.includes(rect.kind) && Number.isInteger(rect.wingIndex));
  const seen = new Set(), components = [];
  for (const node of nodes) {
    if (seen.has(node.index)) continue;
    const queue = [node.index], members = [];
    seen.add(node.index);
    while (queue.length) {
      const current = queue.pop();
      const currentRect = rects[current];
      members.push(currentRect);
      for (const other of nodes) {
        if (seen.has(other.index)) continue;
        if (orientedCirculationLink(currentRect, other.rect)) {
          seen.add(other.index);
          queue.push(other.index);
        }
      }
    }
    components.push(members);
  }
  return components;
}
function orientedCrossWingAudit(floors, wingTypes) {
  const spacing = [], portiek = [];
  let connections = 0;
  floors.forEach((floor) => {
    orientedAccessComponents(floor.rects).forEach((members) => {
      const wingIndices = [...new Set(members.map((rect) => rect.wingIndex))];
      if (wingIndices.length < 2) return;
      connections++;
      const stairs = members.filter((rect) => rect.kind === "stair");
      for (let i = 0; i < stairs.length; i++) for (let j = i + 1; j < stairs.length; j++) {
        const a = stairs[i], b = stairs[j];
        if (a.wingIndex === b.wingIndex) continue;
        const typeA = wingTypes[a.wingIndex], typeB = wingTypes[b.wingIndex];
        const ac = orientedCenter(a), bc = orientedCenter(b);
        const distance = Math.hypot(ac.x - bc.x, ac.z - bc.z);
        if ((typeA === "portiek" || typeB === "portiek") && portiek.length < 20) {
          portiek.push({ level: floor.level, wings: [a.wingIndex + 1, b.wingIndex + 1] });
        }
        if (typeA !== "core" && typeB !== "core" && distance < MIN_STAIR_GAP - 1e-9 && spacing.length < 20) {
          spacing.push({ level: floor.level, wings: [a.wingIndex + 1, b.wingIndex + 1], distance });
        }
      }
    });
  });
  return { spacing, portiek, connections };
}
function orientedCoverageDeviations(floors) {
  const deviations = [];
  floors.forEach((floor) => {
    const wingIndices = [...new Set((floor.bars || []).map((bar) => bar.wingIndex))];
    wingIndices.forEach((wingIndex) => {
      const bars = (floor.bars || []).filter((bar) => bar.wingIndex === wingIndex);
      const expected = bars.reduce((sum, bar) => sum + bar.w * bar.d, 0);
      const actual = floor.rects.filter((rect) => rect.wingIndex === wingIndex && !rect.overlay).reduce((sum, rect) => sum + rect.w * rect.d, 0);
      if (Math.abs(actual - expected) > 0.2) deviations.push({ level: floor.level, wing: wingIndex + 1, expected, actual, delta: actual - expected });
    });
  });
  return deviations;
}
function orientedBarOverlaps(bars) {
  const overlaps = [];
  for (let i = 0; i < bars.length; i++) for (let j = i + 1; j < bars.length; j++) {
    const area = orientedOverlapArea(bars[i], bars[j]);
    if (area > 0.05) overlaps.push({ wings: [i + 1, j + 1], area });
  }
  return overlaps;
}

function evaluateOrientedStructuralAlignment(layout) {
  const parts = (layout.orientedDesignParts || []).filter((part) => part.design);
  if (!parts.length) return evaluateStructuralAlignment(layout);
  const weightOf = (part) => Math.max(1, Number(part.design.wallLength) || 0);
  const totalWeight = parts.reduce((sum, part) => sum + weightOf(part), 0);
  const weighted = (key) => parts.reduce((sum, part) => sum + (Number(part.design[key]) || 0) * weightOf(part), 0) / Math.max(1, totalWeight);
  const summed = (key) => parts.reduce((sum, part) => sum + (Number(part.design[key]) || 0), 0);
  return {
    planAlignment: weighted("planAlignment"), verticalAlignment: weighted("verticalAlignment"), alignmentScore: weighted("alignmentScore"),
    separatingAlignment: weighted("separatingAlignment"), exteriorAlignment: weighted("exteriorAlignment"), gridAlignment: weighted("gridAlignment"),
    verticalMatchedLength: summed("verticalMatchedLength"), verticalTotalLength: summed("verticalTotalLength"),
    verticalPairs: summed("verticalPairs"), splitLevelPairs: summed("splitLevelPairs"), wallRuns: summed("wallRuns"), wallLength: summed("wallLength"),
    oriented: true,
  };
}

function generateOrientedLayout(args, settings) {
  const { floorsN, typology, seed, modular, endApts, program, snapGrid, liftEnabled } = args;
  const systemId = settings.layoutSystem;
  const bars = args.bars.map((bar) => ({ ...bar, angle: normalizedAngleDegrees(bar.angle) }));
  const localResults = bars.map((wing, wingIndex) => {
    const localBar = { x: 0, z: 0, w: wing.w, d: wing.d, ...(wing.floors !== undefined ? { floors: wing.floors } : {}) };
    const local = generate({ ...args, bars: [localBar], seed: (Number(seed) + wingIndex * 104729) >>> 0, layoutSystem: systemId });
    evaluateLayoutDesign(local, program || DEFAULT_PROGRAM);
    return local;
  });
  const wingTypes = localResults.map((result) => result.typology);
  const levelCount = Math.max(...localResults.map((result) => result.floors.length));
  const floors = [];
  let removedForDaylight = 0, longOk = 0, apartmentUnits = 0;
  const COMM_KINDS = ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"];
  for (let level = 0; level < levelCount; level++) {
    const rects = [], floorBars = [];
    localResults.forEach((local, wingIndex) => {
      const source = local.floors[level];
      if (!source) return;
      source.bars.forEach((bar) => floorBars.push(transformOrientedRect(bar, bars[wingIndex], wingIndex)));
      source.rects.forEach((rect) => rects.push(transformOrientedRect(rect, bars[wingIndex], wingIndex)));
    });
    const audited = rects.map((rect) => {
      if (rect.kind !== "apt" || rect.overlay || orientedHasWindow(rect, floorBars)) return rect;
      removedForDaylight++;
      return { ...rect, kind: "residual", label: "no window" };
    });
    audited.forEach((rect) => {
      if (rect.kind !== "apt" || rect.overlay) return;
      apartmentUnits++;
      if (orientedLongestSideExterior(rect, floorBars)) longOk++;
    });
    const sum = (list) => list.reduce((total, rect) => total + area(rect), 0);
    const apartments = audited.filter((rect) => rect.kind === "apt");
    const circulation = audited.filter((rect) => COMM_KINDS.includes(rect.kind) && !rect.overlay);
    const residual = audited.filter((rect) => rect.kind === "residual");
    floors.push({ level, rects: audited, bars: floorBars, apts: apartments.length, aptArea: sum(apartments), commArea: sum(circulation), otherArea: sum(residual) });
  }

  const overlaps = orientedBarOverlaps(bars);
  const coverage = orientedCoverageDeviations(floors);
  const crossWing = orientedCrossWingAudit(floors, wingTypes);
  const checks = [];
  localResults.forEach((local, wingIndex) => {
    const failed = local.checks.filter((check) => !check.info && !check.ok);
    failed.forEach((check) => checks.push({ ...check, label: `Wing ${wingIndex + 1}: ${check.label}` }));
    if (!local.feasible && !failed.length) checks.push({ label: `Wing ${wingIndex + 1}: local feasibility`, ok: false, detail: "The local generator rejected this wing without a recorded check." });
    checks.push({ label: `Wing ${wingIndex + 1} local hard checks`, info: true, ok: true,
      detail: failed.length ? `${failed.length} failed · ${local.checks.filter((check) => !check.info && check.ok).length} passed` : `all ${local.checks.filter((check) => !check.info).length} passed · ${local.aptCount} apartments` });
  });
  const globalChecks = [
    { label: "Oriented wings do not overlap", ok: overlaps.length === 0,
      detail: overlaps.length ? overlaps.map((overlap) => `wings ${overlap.wings.join("/")}: ${round1(overlap.area)} m²`).join(" · ") : `${bars.length} wing footprints have no positive-area overlap` },
    { label: "Oriented footprint fully allocated", ok: coverage.length === 0,
      detail: coverage.length ? coverage.slice(0, 8).map((item) => `L${item.level} wing ${item.wing}: ${round1(item.delta)} m²`).join(" · ") : "every rotated wing reconciles its drawn area on every level" },
    { label: "Cross-wing stair spacing ≥ 15 m within connected systems", ok: crossWing.spacing.length === 0,
      detail: crossWing.spacing.length ? crossWing.spacing.map((item) => `L${item.level} wings ${item.wings.join("/")}: ${round1(item.distance)} m`).join(" · ") : `${crossWing.connections} connected cross-wing level system${crossWing.connections === 1 ? "" : "s"} checked` },
    ...(!wingTypes.includes("portiek") ? [] : [{ label: "Portiek wings remain disconnected", ok: crossWing.portiek.length === 0,
      detail: crossWing.portiek.length ? crossWing.portiek.map((item) => `L${item.level} wings ${item.wings.join("/")}`).join(" · ") : "no shared access geometry between portiek wings" }]),
    { label: "Apartments remain after oriented daylight audit", ok: floors.some((floor) => floor.apts > 0),
      detail: `${removedForDaylight} apartment${removedForDaylight === 1 ? "" : "s"} without a fully exterior side changed to residual` },
  ];
  if (systemId === "supplier") {
    const apartments = floors.flatMap((floor) => floor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay));
    const audit = supplierDimensionAudit(apartments, settings);
    globalChecks.push({ label: "Exact supplier modules and depths after rotation", ok: audit.ok,
      detail: `${audit.apartmentCount} apartments · ${audit.moduleCount} modules · ${audit.missingModules} missing · ${audit.badWidths} invalid widths · ${audit.badDepths} invalid depths` });
  }
  checks.push(...globalChecks);
  checks.push({ label: "Oriented daylight (advisory): longest side 100% exterior", info: true, ok: true,
    detail: `${longOk} of ${apartmentUnits} units (${apartmentUnits ? Math.round(longOk * 100 / apartmentUnits) : 0}%)` });
  checks.push({ label: "Arbitrary-angle geometry audit", info: true, ok: true,
    detail: `${bars.length} wings at ${bars.map((bar) => `${round1(bar.angle)}°`).join(", ")} · ${crossWing.connections} cross-wing access connections · rigid transforms preserve local dimensions` });

  const aptTotal = floors.reduce((sum, floor) => sum + floor.aptArea, 0);
  const commTotal = floors.reduce((sum, floor) => sum + floor.commArea, 0);
  const otherTotal = floors.reduce((sum, floor) => sum + floor.otherArea, 0);
  const aptCount = floors.reduce((sum, floor) => sum + floor.apts, 0);
  const topFloorM = Math.max(...localResults.map((result) => result.topFloorM));
  const mandatoryReasons = [...new Set(localResults.filter((result) => result.liftMandatory).map((result) => result.liftMandatoryReason || (result.typology === "core" ? "central core layouts always need one" : `the top floor is ${round1(result.topFloorM)} m, above 10 m`)))];
  const sameType = wingTypes.every((type) => type === wingTypes[0]);
  const bounds = orientedBounds(bars);
  const feasible = localResults.every((result) => result.feasible) && checks.every((check) => check.info || check.ok) && aptCount > 0;
  return {
    typology: sameType ? wingTypes[0] : "mixed",
    label: sameType ? `${TYPE_LABEL[wingTypes[0]] || wingTypes[0]} · oriented wings` : "Mixed access · oriented wings",
    seed: Number(seed) >>> 0, bars, W: bounds.W, D: bounds.D, modular, snapGrid, liftEnabled, floors,
    footprintArea: bars.reduce((sum, bar) => sum + bar.w * bar.d, 0),
    topFloorM, liftMandatory: mandatoryReasons.length > 0, liftMandatoryReason: mandatoryReasons.join(" · "),
    liftCount: Math.max(0, ...floors.map((floor) => floor.rects.filter((rect) => rect.kind === "lift" && !rect.overlay).length)),
    ...layoutSystemMetadata(settings), ...(endApts ? { endApts: true } : {}),
    rects: floors[0]?.rects || [], groundRects: floors[0]?.rects || [], checks, feasible,
    note: `${bars.length} independently generated oriented wings · angles ${bars.map((bar) => `${round1(bar.angle)}°`).join(", ")}. Local access, escape, entrance and module checks are preserved by rigid rotation. Cross-wing contacts are audited for daylight, coverage, stair spacing and portiek separation. Positive-area overlaps fail with a measured reason; angled connectors, mitered joints and polygon unions are not generated automatically.`,
    maxTravel: Math.max(...localResults.map((result) => result.maxTravel)),
    access: { kind: "oriented", wings: localResults.map((result, wingIndex) => ({ bar: wingIndex, angle: bars[wingIndex].angle, typology: result.typology, access: result.access })) },
    oriented: true, orientedDesignParts: localResults.map((result) => ({ design: result.design })),
    nFloors: floors.length, aptCount, aptTotal, commTotal, otherTotal,
    daylightLongest: apartmentUnits ? longOk / apartmentUnits : 0,
    efficiency: aptTotal / Math.max(1, aptTotal + commTotal + otherTotal),
  };
}

// ---------------------------------------------------------------------------
// Top-level generate()
// ---------------------------------------------------------------------------
function generate({ bars, floorsN, typology, seed, modular, endApts = true, program = null, snapGrid = true, liftEnabled = true,
  layoutSystem = null, gridSize = DEFAULT_GRID, allowedWidths = null, allowedDepths = null, preferredWidths = null }) {
  const systemId = layoutSystem || (modular ? "legacy" : "free");
  const settings = {
    snapGrid, liftEnabled, layoutSystem: systemId, gridSize: gridSizeFor({ gridSize }),
    allowedWidths: normalizedDimensions(allowedWidths), allowedDepths: normalizedDimensions(allowedDepths),
    preferredWidths: normalizedDimensions(preferredWidths),
  };
  if (needsOrientedGeneration(bars)) {
    return generateOrientedLayout({ bars, floorsN, typology, seed, modular, endApts, program, snapGrid, liftEnabled,
      layoutSystem: systemId, gridSize: settings.gridSize, allowedWidths: settings.allowedWidths,
      allowedDepths: settings.allowedDepths, preferredWidths: settings.preferredWidths }, settings);
  }
  const rand = mulberry32(seed);
  const endRand = mulberry32(((seed >>> 0) ^ 0x85ebca6b) >>> 0);
  bars = mergeBars(bars);
  const footprintArea = bars.reduce((s, b) => s + b.w * b.d, 0);
  const barFloors = bars.map((b) => floorsOf(b, floorsN));
  const avgFloors = barFloors.reduce((s, f) => s + f, 0) / Math.max(1, bars.length);
  let best;
  if (typology === "auto") {
    const optionalLiftOff = settings.liftEnabled === false && (maxFloors(bars, floorsN) - 1) * FLOOR_H <= 10;
    const types = GEN_TYPES.filter((type) => !(optionalLiftOff && type === "core"));
    const candidates = types.map((t) => genTypology(t, bars, floorsN, rand, modular, undefined, endApts, endRand, program, settings));
    const feasible = candidates.filter((c) => c.feasible);
    const pool = feasible.length ? feasible : candidates;
    let bestScore = -Infinity;
    let bestMeta = null;
    for (const c of pool) {
      const aptA = c.rects.filter((r) => r.kind === "apt").reduce((s, r) => s + area(r), 0);
      const commA = c.rects.filter((r) => ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"].includes(r.kind) && !r.overlay).reduce((s, r) => s + area(r), 0);
      const otherA = c.rects.filter((r) => r.kind === "residual").reduce((s, r) => s + area(r), 0);
      const eff = aptA / Math.max(1, aptA + commA + otherA);
      const effFloors = c.typology === "rowhouses" ? Math.max(1, Math.min(avgFloors, 3)) : avgFloors;
      const aptsTotal = c.rects.filter((r) => r.kind === "apt").length * effFloors;
      const utilization = (aptA * effFloors) / Math.max(1, footprintArea * avgFloors);
      const supplierAudit = systemId === "supplier"
        ? supplierDimensionAudit([...(c.groundRects || []), ...c.rects], settings)
        : { ok: true };
      const candidateFeasible = c.feasible && supplierAudit.ok;
      const failedChecks = c.checks.filter((check) => !check.info && !check.ok).length + (supplierAudit.ok ? 0 : 1);
      if (program) {
        // Auto uses the same soft objectives as the outer candidate search.
        // This full-volume preview chooses the typology; the final layout is
        // scored again on every drawn level, including split-level bands.
        const previewFloors = Array.from({ length: Math.max(1, c.nFloors || floorsN) }, (_, level) => ({
          level,
          bars,
          rects: level === 0 && c.groundRects ? c.groundRects : c.rects,
        }));
        const design = evaluateLayoutDesign({ ...c, ...layoutSystemMetadata(settings), bars, floors: previewFloors }, program);
        const better = !bestMeta ||
          Number(candidateFeasible) > Number(bestMeta.feasible) ||
          (candidateFeasible === bestMeta.feasible && failedChecks < bestMeta.failedChecks) ||
          (candidateFeasible === bestMeta.feasible && failedChecks === bestMeta.failedChecks && design.totalScore > bestMeta.totalScore) ||
          (candidateFeasible === bestMeta.feasible && failedChecks === bestMeta.failedChecks && design.totalScore === bestMeta.totalScore && eff > bestMeta.efficiency);
        if (better) {
          best = c;
          bestMeta = { feasible: candidateFeasible, failedChecks, totalScore: design.totalScore, efficiency: eff };
        }
      } else {
        const score = (candidateFeasible ? 0 : -1000000) + 0.6 * utilization + 0.4 * eff + 0.004 * aptsTotal + 0.05 * daylightRatio(c.rects, bars) + rand() * 0.02;
        if (score > bestScore) { bestScore = score; best = c; }
      }
    }
  } else {
    best = genTypology(typology, bars, floorsN, rand, modular, undefined, endApts, endRand, program, settings);
  }

  // Level bands: consecutive levels with the same active wings. Band 0 is
  // the full volume (already generated as `best`). Higher bands are
  // REGENERATED for the remaining wings only, so units that gain a fully
  // exterior side above a lower wing become real apartments again instead
  // of trimmed copies of the lower floors.
  const effBarFloors = bars.map((b, i) => best.typology === "rowhouses" ? Math.max(1, Math.min(barFloors[i], 3)) : barFloors[i]);
  const nFloors = Math.max(...effBarFloors);
  const bands = [];
  for (let i = 0; i < nFloors; i++) {
    const active = bars.map((b, bi) => effBarFloors[bi] > i ? bi : -1).filter((bi) => bi >= 0);
    const key = active.join(",");
    const last = bands[bands.length - 1];
    if (last && last.key === key) last.levels.push(i);
    else bands.push({ key, active, levels: [i] });
  }
  const split = bands.length > 1;
  bands.forEach((band, k) => {
    band.bars = band.active.map((i) => bars[i]);
    if (k === 0) { band.result = best; return; }
    // Vertical continuity: remap the lower band's access shafts (stairs,
    // portals, lift, lobby) to this band's wing subset and keep them fixed.
    let fixed;
    if (best.access) {
      const local = new Map(band.active.map((full, li) => [full, li]));
      const remap = (e) => ({ ...e, bar: local.get(e.bar) });
      fixed = best.access.kind === "corridor"
        ? {
            kind: "corridor",
            stairs: best.access.stairs.filter((s) => local.has(s.bar)).map(remap),
            moduleDepths: (best.access.moduleDepths || []).filter((entry) => local.has(entry.bar)).map(remap),
          }
        : { kind: best.access.kind, wings: best.access.wings.filter((w) => local.has(w.bar)).map(remap) };
      if (fixed.kind === "corridor" && best.access.endZones) {
        fixed.endZones = best.access.endZones.filter((d) => local.has(d.bar)).map(remap);
      }
    }
    const lowerBand = bands[k - 1];
    const lowerLevel = lowerBand.levels[lowerBand.levels.length - 1];
    const lowerFloor = {
      level: lowerLevel,
      rects: lowerLevel === 0 && lowerBand.result.groundRects ? lowerBand.result.groundRects : lowerBand.result.rects,
      bars: lowerBand.bars,
    };
    const upperOptions = Array.from({ length: SPLIT_LEVEL_CANDIDATES }, (_, attempt) => {
      const optionSeed = (seed + k * 7919 + attempt * 104729) >>> 0;
      const optionEndRand = mulberry32((optionSeed ^ 0x85ebca6b) >>> 0);
      const result = genTypology(best.typology, band.bars, floorsN, mulberry32(optionSeed), modular, fixed, endApts, optionEndRand, program, settings);
      const upperFloor = { level: band.levels[0], rects: result.rects, bars: band.bars };
      const vertical = verticalWallAlignment(lowerFloor, upperFloor);
      const supplierAudit = systemId === "supplier"
        ? supplierDimensionAudit(result.rects, settings)
        : { ok: true };
      const failedChecks = result.checks.filter((check) => !check.info && !check.ok).length + (supplierAudit.ok ? 0 : 1);
      const feasible = result.feasible && supplierAudit.ok && result.checks.every((check) => check.info || check.ok);
      let designScore = 0;
      if (program) {
        designScore = evaluateLayoutDesign({ ...result, ...layoutSystemMetadata(settings), bars: band.bars, floors: [lowerFloor, upperFloor] }, program).totalScore;
      }
      return { result, vertical, failedChecks, feasible, designScore, attempt };
    });
    upperOptions.sort((a, b) =>
      Number(b.feasible) - Number(a.feasible) ||
      a.failedChecks - b.failedChecks ||
      b.vertical.score - a.vertical.score ||
      b.designScore - a.designScore ||
      a.attempt - b.attempt
    );
    band.result = upperOptions[0].result;
    band.result.upperWallAlignment = upperOptions[0].vertical.score;
  });
  const COMM_KINDS = ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"];
  const floors = [];
  bands.forEach((band) => {
    const sum = (list) => list.reduce((s, r) => s + area(r), 0);
    for (const i of band.levels) {
      const rects = i === 0 && band.result.groundRects ? band.result.groundRects : band.result.rects;
      const aR = rects.filter((r) => r.kind === "apt");
      const cR = rects.filter((r) => COMM_KINDS.includes(r.kind) && !r.overlay);
      const oR = rects.filter((r) => r.kind === "residual");
      floors.push({ level: i, rects, bars: band.bars, apts: aR.length, aptArea: sum(aR), commArea: sum(cR), otherArea: sum(oR) });
    }
  });
  // Checks per band, prefixed with their level range on split volumes.
  const checks = [];
  bands.forEach((band) => {
    const prefix = split ? `L${band.levels[0]}–${band.levels[band.levels.length - 1]}: ` : "";
    band.result.checks.forEach((c) => checks.push({ ...c, label: prefix + c.label }));
  });
  // Advisory daylight metric per band, judged against the wings actually
  // present there (each band counted once, not once per level).
  let longOk = 0, aptUnits = 0;
  bands.forEach((band) => {
    const sets = [];
    if (band.levels.includes(0) && band.result.groundRects) sets.push(band.result.groundRects);
    if (band.levels.some((i) => i > 0) || !band.result.groundRects) sets.push(band.result.rects);
    sets.forEach((rects) => rects.forEach((r) => {
      if (r.kind !== "apt") return;
      aptUnits++;
      if (longestSideExterior(r, band.bars)) longOk++;
    }));
  });
  const longRatio = aptUnits ? longOk / aptUnits : 0;
  checks.push({
    label: "Daylight (advisory): one of the longest sides 100% exterior",
    ok: true, info: true,
    detail: `${longOk} of ${aptUnits} units (${Math.round(longRatio * 100)}%)`,
  });
  const aptTotal = floors.reduce((s, f) => s + f.aptArea, 0);
  const commTotal = floors.reduce((s, f) => s + f.commArea, 0);
  const otherTotal = floors.reduce((s, f) => s + f.otherArea, 0);
  const aptCount = floors.reduce((s, f) => s + f.apts, 0);
  const exactSupplier = systemId === "supplier";
  let supplierDimensionsOk = true;
  if (exactSupplier) {
    const apartmentRects = floors.flatMap((floor) => floor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay));
    const audit = supplierDimensionAudit(apartmentRects, settings);
    supplierDimensionsOk = audit.ok;
    checks.push({
      label: "Exact supplier modules and depths",
      ok: supplierDimensionsOk,
      detail: audit.apartmentCount
        ? `${audit.apartmentCount} apartments · ${audit.moduleCount} modules (${audit.joinedCount} joined) · ${audit.missingModules} missing module data · ${audit.badWidths} invalid module groups · ${audit.badDepths} depth deviations`
        : "no apartments drawn",
    });
  }
  const W = round1(Math.max(...bars.map((b) => b.x + b.w)));
  const D = round1(Math.max(...bars.map((b) => b.z + b.d)));
  const topFloorM = (maxFloors(bars, floorsN) - 1) * FLOOR_H;
  const liftMandatory = best.typology === "core" || (["corridor", "gallery"].includes(best.typology) && topFloorM > 10);
  const liftCount = Math.max(0, ...floors.map((floor) => floor.rects.filter((rect) => rect.kind === "lift" && !rect.overlay).length));
  return {
    ...best, seed, bars, W, D, modular, snapGrid, liftEnabled, floors, footprintArea,
    topFloorM, liftMandatory, liftCount,
    liftMandatoryReason: liftMandatory ? (best.typology === "core" ? "central core layouts always need one" : `the top floor is ${round1(topFloorM)} m, above 10 m`) : "",
    layoutSystem: systemId, gridSize: settings.gridSize,
    allowedWidths: settings.allowedWidths, allowedDepths: settings.allowedDepths, preferredWidths: settings.preferredWidths,
    ...(endApts ? { endApts: true } : {}),
    rects: floors[0].rects,
    checks, nFloors,
    feasible: supplierDimensionsOk && bands.every((b) => b.result.feasible && b.result.checks.every((c) => c.info || c.ok)),
    label: split ? `${best.label} (split-level)` : best.label,
    note: split ? bands.map((b) => `L${b.levels[0]}–${b.levels[b.levels.length - 1]}: ${b.result.note}`).join(" ") : best.note,
    maxTravel: Math.max(...bands.map((b) => b.result.maxTravel)),
    aptCount,
    aptTotal, commTotal, otherTotal,
    daylightLongest: longRatio,
    efficiency: aptTotal / Math.max(1, aptTotal + commTotal + otherTotal),
  };
}

// ---------------------------------------------------------------------------
// Program, structural alignment and repetition metrics. These are soft design
// scores used to rank feasible candidates, never substitutes for hard checks.
// ---------------------------------------------------------------------------
function normalizeProgram(program) {
  const source = Array.isArray(program) && program.length ? program : DEFAULT_PROGRAM;
  const categories = source.map((category, index) => ({
    id: String(category.id || `type-${index + 1}`),
    name: String(category.name || `Type ${index + 1}`),
    idealArea: Number(category.idealArea),
    share: Math.max(0, Number(category.share) || 0),
  })).filter((category) => category.idealArea > 0);
  const total = categories.reduce((sum, category) => sum + category.share, 0);
  if (!categories.length || !(total > 0)) throw new Error("Add at least one apartment type with an ideal area and a positive target share.");
  return categories.map((category) => ({ ...category, share: category.share * 100 / total }));
}

function nearestProgramCategory(apartmentArea, categories) {
  let best = categories[0];
  let bestDistance = Infinity;
  categories.forEach((category) => {
    const distance = Math.abs(apartmentArea - category.idealArea);
    if (distance < bestDistance - 1e-9) { best = category; bestDistance = distance; }
  });
  return best;
}

function evaluateProgramFit(layout, categories) {
  const rows = categories.map((category) => ({ ...category, count: 0, areaSum: 0, actualShare: 0, avgArea: 0, moduleCount: 0, joinedCount: 0, avgModules: 0 }));
  let totalApartments = 0;
  let sizeScoreSum = 0;
  layout.floors.forEach((floor) => floor.rects.forEach((rect) => {
    if (rect.kind !== "apt") return;
    const apartmentArea = area(rect);
    const category = nearestProgramCategory(apartmentArea, categories);
    const row = rows.find((candidate) => candidate.id === category.id);
    rect.programCategory = category.name;
    rect.programCategoryId = category.id;
    row.count++;
    row.areaSum += apartmentArea;
    const moduleCount = rect.moduleCount || rect.moduleWidths?.length || 0;
    row.moduleCount += moduleCount;
    if (moduleCount > 1) row.joinedCount++;
    totalApartments++;
    sizeScoreSum += Math.min(apartmentArea / category.idealArea, category.idealArea / apartmentArea);
  }));
  rows.forEach((row) => {
    row.actualShare = totalApartments ? row.count * 100 / totalApartments : 0;
    row.avgArea = row.count ? row.areaSum / row.count : 0;
    row.avgModules = row.count ? row.moduleCount / row.count : 0;
  });
  const shareDeviation = rows.reduce((sum, row) => sum + Math.abs(row.actualShare - row.share), 0);
  const mixScore = totalApartments ? Math.max(0, 1 - shareDeviation / 200) : 0;
  const sizeScore = totalApartments ? sizeScoreSum / totalApartments : 0;
  return { rows, totalApartments, mixScore, sizeScore, programScore: 0.6 * mixScore + 0.4 * sizeScore };
}

function mergeWallRuns(runs) {
  const groups = new Map();
  runs.forEach((run) => {
    const key = `${run.level}|${run.axis}|${run.kind}|${run.at.toFixed(2)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(run);
  });
  const merged = [];
  groups.forEach((group) => {
    group.sort((a, b) => a.from - b.from);
    let current = null;
    group.forEach((run) => {
      if (current && run.from <= current.to + 0.05) {
        current.to = Math.max(current.to, run.to);
        current.length = current.to - current.from;
      } else {
        if (current) merged.push(current);
        current = { ...run };
      }
    });
    if (current) merged.push(current);
  });
  return merged;
}

function wallRunsForFloor(floor) {
  const apartments = floor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay);
  const runs = [];
  for (let i = 0; i < apartments.length; i++) {
    for (let j = i + 1; j < apartments.length; j++) {
      const a = apartments[i], b = apartments[j];
      const shared = sharedEdgeMid(a, b);
      if (!shared) continue;
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oz = Math.min(a.z + a.d, b.z + b.d) - Math.max(a.z, b.z);
      if (oz > 0.05 && (Math.abs(a.x + a.w - b.x) <= 0.05 || Math.abs(b.x + b.w - a.x) <= 0.05)) {
        runs.push({ level: floor.level, axis: "x", at: shared.x, from: Math.max(a.z, b.z), to: Math.min(a.z + a.d, b.z + b.d), kind: "separating" });
      } else if (ox > 0.05) {
        runs.push({ level: floor.level, axis: "z", at: shared.z, from: Math.max(a.x, b.x), to: Math.min(a.x + a.w, b.x + b.w), kind: "separating" });
      }
    }
  }
  apartments.forEach((rect) => {
    const sides = [
      { side: "minX", axis: "x", at: rect.x, from: rect.z, to: rect.z + rect.d },
      { side: "maxX", axis: "x", at: rect.x + rect.w, from: rect.z, to: rect.z + rect.d },
      { side: "minZ", axis: "z", at: rect.z, from: rect.x, to: rect.x + rect.w },
      { side: "maxZ", axis: "z", at: rect.z + rect.d, from: rect.x, to: rect.x + rect.w },
    ];
    sides.forEach((edge) => {
      if (sideFullyExterior(rect, floor.bars, edge.side)) runs.push({ level: floor.level, axis: edge.axis, at: edge.at, from: edge.from, to: edge.to, kind: "exterior" });
    });
  });
  return mergeWallRuns(runs.map((run) => ({ ...run, length: run.to - run.from })));
}

function intervalOverlap(a, b) {
  return Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from));
}

// Compare an upper floor with the immediately lower floor in world coordinates.
// Runs above a lower roof are excluded when no lower apartment supports them.
function verticalWallAlignment(lowerFloor, upperFloor, lowerRuns = null, upperRuns = null) {
  const below = lowerRuns || wallRunsForFloor(lowerFloor);
  const above = upperRuns || wallRunsForFloor(upperFloor);
  const lowerApartments = lowerFloor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay);
  let matchedLength = 0, totalLength = 0, supportedRuns = 0;
  const matches = above.map((run) => {
    const middle = (run.from + run.to) / 2;
    const point = run.axis === "x" ? { x: run.at, z: middle } : { x: middle, z: run.at };
    const supported = lowerApartments.some((rect) =>
      point.x >= rect.x - 0.05 && point.x <= rect.x + rect.w + 0.05 &&
      point.z >= rect.z - 0.05 && point.z <= rect.z + rect.d + 0.05
    );
    if (!supported) return { supported: false, match: false };
    supportedRuns++;
    totalLength += run.length;
    const match = below.some((other) => other.axis === run.axis &&
      Math.abs(other.at - run.at) <= WALL_ALIGN_TOLERANCE && intervalOverlap(run, other) > 0.05);
    if (match) matchedLength += run.length;
    return { supported: true, match };
  });
  return {
    score: totalLength ? matchedLength / totalLength : 0,
    matchedLength, totalLength, supportedRuns,
    matches,
  };
}

function evaluateStructuralAlignment(layout) {
  const gridSize = gridSizeFor(layout);
  const floorData = layout.floors.map((floor) => ({ floor, runs: wallRunsForFloor(floor) }));
  const runs = floorData.flatMap((data) => data.runs);
  const comparisons = floorData.map((data, index) => index > 0
    ? verticalWallAlignment(floorData[index - 1].floor, data.floor, floorData[index - 1].runs, data.runs)
    : null);
  const totalLength = runs.reduce((sum, run) => sum + run.length, 0);
  let planAligned = 0, gridAligned = 0;
  const kindAligned = { separating: 0, exterior: 0 };
  floorData.forEach((data, floorIndex) => {
    data.runs.forEach((run, runIndex) => {
      const planMatch = data.runs.some((other, otherIndex) => {
        if (otherIndex === runIndex || other.axis !== run.axis || Math.abs(other.at - run.at) > WALL_ALIGN_TOLERANCE) return false;
        const gap = Math.max(run.from - other.to, other.from - run.to);
        return gap > 0.05;
      });
      const verticalMatch = comparisons[floorIndex]?.matches[runIndex]?.match === true;
      if (planMatch) planAligned += run.length;
      if (planMatch || verticalMatch) kindAligned[run.kind] += run.length;
      if (run.kind === "separating") {
        const gridDistance = Math.abs(run.at / gridSize - Math.round(run.at / gridSize)) * gridSize;
        if (gridDistance <= WALL_ALIGN_TOLERANCE) gridAligned += run.length;
      }
    });
  });
  const verticalAligned = comparisons.reduce((sum, comparison) => sum + (comparison?.matchedLength || 0), 0);
  const verticalTotal = comparisons.reduce((sum, comparison) => sum + (comparison?.totalLength || 0), 0);
  const planAlignment = totalLength ? planAligned / totalLength : 0;
  const verticalAlignment = verticalTotal ? verticalAligned / verticalTotal : 0;
  const kindTotal = (kind) => runs.filter((run) => run.kind === kind).reduce((sum, run) => sum + run.length, 0);
  const separatingTotal = kindTotal("separating"), exteriorTotal = kindTotal("exterior");
  return {
    planAlignment, verticalAlignment,
    alignmentScore: 0.55 * planAlignment + 0.45 * verticalAlignment,
    separatingAlignment: separatingTotal ? kindAligned.separating / separatingTotal : 0,
    exteriorAlignment: exteriorTotal ? kindAligned.exterior / exteriorTotal : 0,
    gridAlignment: separatingTotal ? gridAligned / separatingTotal : 0,
    verticalMatchedLength: verticalAligned,
    verticalTotalLength: verticalTotal,
    verticalPairs: comparisons.filter((comparison) => comparison && comparison.totalLength > 0).length,
    splitLevelPairs: comparisons.filter((comparison, index) => index > 0 && comparison && comparison.totalLength > 0 &&
      JSON.stringify(floorData[index].floor.bars) !== JSON.stringify(floorData[index - 1].floor.bars)).length,
    wallRuns: runs.length, wallLength: totalLength,
  };
}

function apartmentFrontage(rect) {
  if (rect.facade === "x") return rect.w;
  if (rect.facade === "z") return rect.d;
  return Math.min(rect.w, rect.d);
}

function apartmentDepth(rect) {
  if (rect.facade === "x") return rect.d;
  if (rect.facade === "z") return rect.w;
  return Math.max(rect.w, rect.d);
}

function supplierDimensionAudit(rects, settings) {
  const apartments = rects.filter((rect) => rect.kind === "apt" && !rect.overlay);
  const allowedWidths = normalizedDimensions(settings.allowedWidths);
  const allowedDepths = normalizedDimensions(settings.allowedDepths);
  const matches = (value, allowed) => allowed.some((dimension) => Math.abs(value - dimension) <= 0.051);
  const missingModules = apartments.filter((rect) => !rect.moduleWidths?.length).length;
  const badWidths = apartments.filter((rect) => {
    if (!rect.moduleWidths?.length) return false;
    const frontage = apartmentFrontage(rect);
    return rect.moduleWidths.some((width) => !matches(width, allowedWidths)) || Math.abs(sumDimensions(rect.moduleWidths) - frontage) > 0.051;
  }).length;
  const badDepths = apartments.filter((rect) => !matches(apartmentDepth(rect), allowedDepths)).length;
  const moduleCount = apartments.reduce((sum, rect) => sum + (rect.moduleCount || rect.moduleWidths?.length || 0), 0);
  const joinedCount = apartments.filter((rect) => (rect.moduleCount || rect.moduleWidths?.length || 0) > 1).length;
  return {
    ok: allowedWidths.length > 0 && allowedDepths.length > 0 && apartments.length > 0 && missingModules === 0 && badWidths === 0 && badDepths === 0,
    apartmentCount: apartments.length, badWidths, badDepths, missingModules, moduleCount, joinedCount,
  };
}

function dimensionAdherence(values, allowed) {
  if (!values.length || !allowed.length) return null;
  return values.filter((value) => allowed.some((dimension) => Math.abs(value - dimension) <= 0.051)).length / values.length;
}

function evaluateRepetition(layout, categoryCount) {
  const apartments = layout.floors.flatMap((floor) => floor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay));
  const values = apartments.map((rect) => apartmentFrontage(rect)).filter((value) => value > 0);
  const depths = apartments.map((rect) => apartmentDepth(rect)).filter((value) => value > 0);
  const allowedWidths = normalizedDimensions(layout.allowedWidths);
  const allowedDepths = normalizedDimensions(layout.allowedDepths);
  const preferredWidths = normalizedDimensions(layout.preferredWidths);
  const moduleValues = layout.layoutSystem === "supplier"
    ? apartments.flatMap((rect) => rect.moduleWidths?.length ? rect.moduleWidths : [apartmentFrontage(rect)])
    : values;
  const moduleCount = apartments.reduce((sum, rect) => sum + (rect.moduleCount || rect.moduleWidths?.length || 0), 0);
  const joinedCount = apartments.filter((rect) => (rect.moduleCount || rect.moduleWidths?.length || 0) > 1).length;
  const widthAdherence = dimensionAdherence(moduleValues, allowedWidths);
  const depthAdherence = dimensionAdherence(depths, allowedDepths);
  const preferredWidthScore = values.length && preferredWidths.length
    ? values.reduce((sum, value) => {
        const distance = Math.min(...preferredWidths.map((width) => Math.abs(value - width)));
        return sum + 1 / (1 + distance / 0.6);
      }, 0) / values.length
    : null;
  if (!values.length) return {
    repetitionScore: 0, uniqueFrontages: 0, clusters: [], dominantShare: 0, meanDeviation: 0,
    widthAdherence, depthAdherence, preferredWidthScore, moduleCount, joinedCount,
  };
  values.sort((a, b) => a - b);
  const clusters = [];
  values.forEach((value) => {
    const current = clusters[clusters.length - 1];
    if (current && Math.abs(value - current.mean) <= FRONTAGE_CLUSTER_TOLERANCE) {
      current.values.push(value);
      current.mean = current.values.reduce((sum, item) => sum + item, 0) / current.values.length;
    } else clusters.push({ values: [value], mean: value });
  });
  const allowedClusters = Math.max(3, categoryCount);
  const varietyScore = 1 / (1 + Math.max(0, clusters.length - allowedClusters) * 0.18);
  const meanDeviation = clusters.reduce((sum, cluster) => {
    const deviation = cluster.values.reduce((inner, value) => inner + Math.abs(value - cluster.mean), 0) / cluster.values.length;
    return sum + deviation * cluster.values.length;
  }, 0) / values.length;
  const precisionScore = Math.max(0, 1 - meanDeviation / 0.5);
  const dominantShare = Math.max(...clusters.map((cluster) => cluster.values.length)) / values.length;
  const repetitionScore = preferredWidthScore === null
    ? 0.65 * varietyScore + 0.35 * precisionScore
    : 0.55 * varietyScore + 0.25 * precisionScore + 0.20 * preferredWidthScore;
  return {
    repetitionScore,
    uniqueFrontages: clusters.length,
    dominantShare, meanDeviation,
    widthAdherence, depthAdherence, preferredWidthScore, moduleCount, joinedCount,
    clusters: clusters.map((cluster) => ({
      min: Math.min(...cluster.values), max: Math.max(...cluster.values),
      mean: cluster.mean, count: cluster.values.length,
    })),
  };
}

function evaluateLayoutDesign(layout, program) {
  const categories = normalizeProgram(program);
  const programFit = evaluateProgramFit(layout, categories);
  const structure = layout.orientedDesignParts ? evaluateOrientedStructuralAlignment(layout) : evaluateStructuralAlignment(layout);
  const repetition = evaluateRepetition(layout, categories.length);
  const totalScore = 100 * (
    DESIGN_WEIGHTS.program * programFit.programScore +
    DESIGN_WEIGHTS.alignment * structure.alignmentScore +
    DESIGN_WEIGHTS.repetition * repetition.repetitionScore
  );
  layout.program = categories;
  layout.design = { ...programFit, ...structure, ...repetition, totalScore };
  return layout.design;
}

function generateDesignCandidates({ bars, floorsN, typology, baseSeed, modular, endApts = true, program = DEFAULT_PROGRAM, count = 12, snapGrid = true, liftEnabled = true,
  layoutSystem = null, gridSize = DEFAULT_GRID, allowedWidths = null, allowedDepths = null, preferredWidths = null }) {
  const categories = normalizeProgram(program);
  const candidateCount = Math.max(1, Math.min(64, Math.round(Number(count) || 1)));
  const base = Number(baseSeed) >>> 0;
  const pool = [];
  for (let index = 0; index < candidateCount; index++) {
    const seed = (base + index * 7919) >>> 0;
    const layout = generate({ bars, floorsN, typology, seed, modular, endApts, program: categories, snapGrid, liftEnabled,
      layoutSystem, gridSize, allowedWidths, allowedDepths, preferredWidths });
    evaluateLayoutDesign(layout, categories);
    pool.push(layout);
  }
  const ranked = pool.map((layout) => ({
    layout,
    failedChecks: layout.checks.filter((check) => !check.info && !check.ok).length,
  })).sort((a, b) =>
    Number(b.layout.feasible) - Number(a.layout.feasible) ||
    a.failedChecks - b.failedChecks ||
    b.layout.design.totalScore - a.layout.design.totalScore ||
    b.layout.efficiency - a.layout.efficiency ||
    a.layout.seed - b.layout.seed
  );
  const summaries = ranked.map((entry, index) => ({
    rank: index + 1,
    seed: entry.layout.seed,
    typology: entry.layout.typology,
    label: entry.layout.label,
    feasible: entry.layout.feasible,
    failedChecks: entry.failedChecks,
    failureReasons: entry.layout.checks.filter((check) => !check.info && !check.ok).map((check) => ({ label: check.label, detail: check.detail })),
    aptCount: entry.layout.aptCount,
    efficiency: entry.layout.efficiency,
    totalScore: entry.layout.design.totalScore,
    programScore: entry.layout.design.programScore,
    mixScore: entry.layout.design.mixScore,
    sizeScore: entry.layout.design.sizeScore,
    alignmentScore: entry.layout.design.alignmentScore,
    repetitionScore: entry.layout.design.repetitionScore,
  }));
  const search = {
    baseSeed: base,
    candidateCount,
    feasibleCount: pool.filter((layout) => layout.feasible).length,
    endApts,
    snapGrid,
    liftEnabled,
    layoutSystem: pool[0]?.layoutSystem || layoutSystem || (modular ? "legacy" : "free"),
    gridSize: pool[0]?.gridSize || gridSize,
    allowedWidths: pool[0]?.allowedWidths || [],
    allowedDepths: pool[0]?.allowedDepths || [],
    preferredWidths: pool[0]?.preferredWidths || [],
  };
  pool.forEach((layout) => { layout.candidateSummaries = summaries; layout.search = search; });
  return { best: ranked[0].layout, pool, summaries, search };
}

// ---------------------------------------------------------------------------
// SVG floorplan
// ---------------------------------------------------------------------------
function ModuleBoundaries({ rect, fs }) {
  if (rect.kind !== "apt" || !rect.moduleWidths?.length || rect.moduleWidths.length < 2 || !["x", "z"].includes(rect.facade)) return null;
  let offset = 0;
  return rect.moduleWidths.slice(0, -1).map((width, index) => {
    offset += width;
    const line = rect.facade === "x"
      ? { x1: offset, y1: 0, x2: offset, y2: rect.d }
      : { x1: 0, y1: offset, x2: rect.w, y2: offset };
    return <line key={`module-${index}`} {...line} stroke="#92400e" strokeWidth={fs * 0.07} strokeDasharray={`${fs * 0.16} ${fs * 0.12}`} />;
  });
}

function PlanSVG({ floor, W, D, bars, exactModules }) {
  const bounds = orientedBounds([...bars, ...floor.rects]);
  const planW = bounds.W || W, planD = bounds.D || D;
  const pad = Math.max(planW, planD) * 0.04;
  const fs = Math.max(planW, planD) * 0.032;
  return (
    <svg viewBox={`${bounds.minX - pad} ${bounds.minZ - pad} ${planW + 2 * pad} ${planD + 2 * pad}`} className="w-full h-auto bg-white rounded-lg" role="img" aria-label={exactModules ? "Floorplan with dashed supplier module boundaries" : "Floorplan"}>
      {bars.map((b, i) => (
        <g key={`base${i}`} transform={`translate(${b.x} ${b.z}) rotate(${normalizedAngleDegrees(b.angle)})`}>
          <rect x={0} y={0} width={b.w} height={b.d} fill="#f8fafc" stroke="#0f172a" strokeWidth={fs * 0.12} />
        </g>
      ))}
      {floor.rects.map((r, i) => {
        const st = KIND_STYLE[r.kind] || KIND_STYLE.residual;
        const rawName = r.kind === "apt" ? (r.programCategory || r.label || "Apartment") : "";
        const apartmentName = rawName.length > 18 ? `${rawName.slice(0, 17)}…` : rawName;
        const areaLabel = `${Math.round(area(r))} m²`;
        const moduleLabel = exactModules && r.kind === "apt" && r.moduleCount ? `${r.moduleCount} module${r.moduleCount === 1 ? "" : "s"}` : "";
        const labelSize = r.kind === "apt" ? Math.min(
          fs,
          r.w / Math.max(4, apartmentName.length * 0.58, areaLabel.length * 0.58, moduleLabel.length * 0.58),
          r.d / (moduleLabel ? 4.2 : 3.4)
        ) : fs;
        const showLabel = r.kind === "apt" ? labelSize >= fs * 0.28 : Boolean(r.label);
        return (
          <g key={i} transform={`translate(${r.x} ${r.z}) rotate(${normalizedAngleDegrees(r.angle)})`}>
            <rect x={0} y={0} width={r.w} height={r.d}
              fill={st.fill} stroke={st.stroke} strokeWidth={fs * 0.08}
              strokeDasharray={r.kind === "residual" ? `${fs * 0.3} ${fs * 0.2}` : exactModules && r.kind === "apt" ? `${fs * 0.18} ${fs * 0.12}` : undefined} />
            {exactModules && <ModuleBoundaries rect={r} fs={fs} />}
            {showLabel && (r.kind === "apt" ? (
              <text x={r.w / 2} y={r.d / 2} fontSize={labelSize} textAnchor="middle" dominantBaseline="central" fill="#334155"
                transform={`rotate(${-normalizedAngleDegrees(r.angle)} ${r.w / 2} ${r.d / 2})`}>
                {moduleLabel ? (
                  <>
                    <tspan x={r.w / 2} y={r.d / 2 - labelSize * 1.05}>{apartmentName}</tspan>
                    <tspan x={r.w / 2} y={r.d / 2 + labelSize * 0.15} fontSize={labelSize * 0.8}>{areaLabel}</tspan>
                    <tspan x={r.w / 2} y={r.d / 2 + labelSize * 1.25} fontSize={labelSize * 0.75} fontWeight="600">{moduleLabel}</tspan>
                  </>
                ) : (
                  <>
                    <tspan x={r.w / 2} y={r.d / 2 - labelSize * 0.55}>{apartmentName}</tspan>
                    <tspan x={r.w / 2} y={r.d / 2 + labelSize * 0.65} fontSize={labelSize * 0.8}>{areaLabel}</tspan>
                  </>
                )}
              </text>
            ) : (
              <text x={r.w / 2} y={r.d / 2} fontSize={fs} textAnchor="middle" dominantBaseline="central" fill="#334155"
                transform={`rotate(${-normalizedAngleDegrees(r.angle)} ${r.w / 2} ${r.d / 2})`}>{r.label}</text>
            ))}
          </g>
        );
      })}
      <text x={bounds.minX + planW / 2} y={bounds.minZ - pad * 0.35} fontSize={fs * 0.9} textAnchor="middle" fill="#64748b">{round1(planW)} m</text>
      <text x={bounds.minX - pad * 0.3} y={bounds.minZ + planD / 2} fontSize={fs * 0.9} textAnchor="middle" fill="#64748b" transform={`rotate(-90 ${bounds.minX - pad * 0.3} ${bounds.minZ + planD / 2})`}>{round1(planD)} m</text>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
function FailureSummary({ layout }) {
  if (layout.feasible) return null;
  const failures = layout.checks.filter((check) => !check.info && !check.ok);
  return (
    <section role="alert" className="mb-4 rounded-lg border border-red-500/60 bg-red-500/10 p-3 text-xs text-red-200">
      <h2 className="text-sm font-semibold text-red-300">Why this layout fails</h2>
      <p className="mt-1 text-red-300">Hard checks are listed with their measured reason. Soft design scores cannot override them.</p>
      {failures.length ? (
        <ul className="mt-2 max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {failures.map((check, index) => (
            <li key={`${check.label}-${index}`} className="rounded border border-red-500/30 bg-slate-950/40 px-2 py-1.5">
              <span className="font-medium text-red-200">{check.label}</span>
              <span className="block text-red-300/90">{check.detail}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2">The generator rejected this candidate without recording a specific failed check. Try another seed, typology or dimension set.</p>
      )}
    </section>
  );
}

function volumeFromPreset(p) {
  const bounds = orientedBounds(p.bars);
  return { bars: p.bars.map((bar) => ({ ...bar, angle: normalizedAngleDegrees(bar.angle) })), h: p.h, W: round1(bounds.W), D: round1(bounds.D), source: p.name, fallback: false };
}

function validateProgramInput(program) {
  if (!Array.isArray(program) || !program.length) throw new Error("Add at least one apartment type.");
  program.forEach((category, index) => {
    if (!String(category.name || "").trim()) throw new Error(`Apartment type ${index + 1} needs a name.`);
    if (!Number.isFinite(Number(category.idealArea)) || Number(category.idealArea) <= 0) throw new Error(`${category.name}: ideal area must be greater than 0 m².`);
    if (!Number.isFinite(Number(category.share)) || Number(category.share) < 0) throw new Error(`${category.name}: target share cannot be negative.`);
  });
  const total = program.reduce((sum, category) => sum + Number(category.share), 0);
  if (Math.abs(total - 100) > 0.01) throw new Error(`Target shares total ${Number(total.toFixed(2))}%. Adjust them to exactly 100%.`);
  return normalizeProgram(program);
}

function parseDimensionInput(value, label) {
  const parts = String(value).split(/[,;]+/).map((part) => part.trim()).filter(Boolean);
  const values = parts.map(Number);
  if (!values.length || values.some((item) => !Number.isFinite(item) || item <= 0 || item > 100)) {
    throw new Error(`${label} must be a comma-separated list of positive dimensions in metres.`);
  }
  return normalizedDimensions(values);
}

export default function App() {
  const [presetId, setPresetId] = useState("slab");
  const [volume, setVolume] = useState(() => volumeFromPreset(PRESETS[0]));
  const [typology, setTypology] = useState("auto");
  const [seedInput, setSeedInput] = useState("");
  const [layoutSystem, setLayoutSystem] = useState("free");
  const [widthInput, setWidthInput] = useState(formatDimensions(DEFAULT_PREFERRED_WIDTHS));
  const [depthInput, setDepthInput] = useState(formatDimensions(DEFAULT_SUPPLIER_DEPTHS));
  const [gridInput, setGridInput] = useState(String(DEFAULT_GRID));
  const [snapGrid, setSnapGrid] = useState(true);
  const [liftEnabled, setLiftEnabled] = useState(true);
  const [program, setProgram] = useState(() => DEFAULT_PROGRAM.map((category) => ({ ...category })));
  const [candidateCount, setCandidateCount] = useState(12);
  const [candidatePool, setCandidatePool] = useState([]);
  const [layout, setLayout] = useState(null);
  const [tab, setTab] = useState("input");
  const [level, setLevel] = useState(0);
  const [objError, setObjError] = useState("");
  const [programError, setProgramError] = useState("");

  const modular = layoutSystem === "supplier";
  const doGenerate = (vol = volume, typ = typology, seedStr = seedInput, system = layoutSystem, showPlans = false, snap = snapGrid, lift = liftEnabled, programInput = program, countInput = candidateCount) => {
    const seed = String(seedStr).trim() === "" ? Math.floor(Math.random() * 1e9) : Number(seedStr) || 0;
    const floorsN = Math.max(1, Math.min(12, Math.round(vol.h / FLOOR_H)));
    const count = Math.max(1, Math.min(64, Math.round(Number(countInput)) || 1));
    try {
      const categories = validateProgramInput(programInput);
      const mod = system === "supplier";
      const widths = system === "free" ? [] : parseDimensionInput(widthInput, system === "supplier" ? "Module widths" : "Preferred widths");
      const depths = mod ? parseDimensionInput(depthInput, "Module depths") : [];
      const gridSize = mod ? DEFAULT_GRID : Number(gridInput);
      if (!Number.isFinite(gridSize) || gridSize <= 0 || gridSize > 10) throw new Error("Grid increment must be greater than 0 and at most 10 m.");
      const result = generateDesignCandidates({
        bars: vol.bars, floorsN, typology: typ, baseSeed: seed, modular: mod, endApts: true,
        snapGrid: mod ? true : snap, liftEnabled: lift, program: categories, count,
        layoutSystem: system, gridSize,
        allowedWidths: mod ? widths : null, allowedDepths: mod ? depths : null,
        preferredWidths: system === "nl600" ? widths : null,
      });
      setLayout(result.best);
      setCandidatePool(result.pool);
      setProgramError("");
      setCandidateCount(count);
      setLevel(0);
      setSeedInput(String(seed));
      if (showPlans) setTab("plans");
    } catch (error) {
      setProgramError(error instanceof Error ? error.message : "Could not generate with these settings.");
    }
  };

  const changeLiftEnabled = () => {
    const next = !liftEnabled;
    setLiftEnabled(next);
    doGenerate(volume, typology, seedInput, layoutSystem, true, snapGrid, next);
  };

  const selectCandidate = (seed, showPlans = false) => {
    const selected = candidatePool.find((candidate) => candidate.seed === seed);
    if (!selected) return;
    setLayout(selected);
    setLevel(0);
    if (showPlans) setTab("plans");
  };

  const updateProgram = (id, key, value) => {
    setProgram((current) => current.map((category) => category.id === id ? { ...category, [key]: value } : category));
    setProgramError("");
  };

  const addProgramType = () => {
    const nextId = Math.max(0, ...program.map((category) => Number(String(category.id).match(/(\d+)$/)?.[1]) || 0)) + 1;
    setProgram((current) => [...current, { id: `type-${nextId}`, name: `Type ${current.length + 1}`, idealArea: 30, share: 0 }]);
  };

  useEffect(() => { doGenerate(); }, []); // initial layout

  const updateWingGeometry = (index, key, rawValue) => {
    const value = Number(rawValue);
    if (!Number.isFinite(value)) return;
    if (key !== "angle" && Math.abs(value) > 10000) {
      setObjError("Wing origins must be between -10,000 and 10,000 m.");
      return;
    }
    const bars = volume.bars.map((bar, barIndex) => barIndex === index
      ? { ...bar, [key]: key === "angle" ? normalizedAngleDegrees(value) : value, ...(key === "x" || key === "z" ? { forceOriented: true } : {}) }
      : bar);
    const bounds = orientedBounds(bars);
    setPresetId("custom");
    setVolume({ ...volume, bars, W: round1(bounds.W), D: round1(bounds.D), source: "Custom oriented wings" });
    setObjError("");
  };

  const pickPreset = (p) => {
    setPresetId(p.id);
    const v = volumeFromPreset(p);
    setVolume(v);
    setObjError("");
    doGenerate(v);
  };

  const onFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const v = parseOBJ(String(reader.result), f.name);
        setPresetId("custom");
        setVolume(v);
        setObjError("");
        doGenerate(v);
      } catch (err) {
        setObjError("Could not parse OBJ: no vertex (v) lines found.");
      }
    };
    reader.readAsText(f);
  };

  const floor = layout ? layout.floors[Math.min(level, layout.floors.length - 1)] : null;
  const floorsN = Math.max(1, Math.round(volume.h / FLOOR_H));
  const programShareTotal = program.reduce((sum, category) => sum + (Number(category.share) || 0), 0);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="px-4 pt-4 pb-3 border-b border-slate-800">
        <h1 className="text-lg font-bold tracking-tight">Bloklayout</h1>
        <p className="text-xs text-slate-400">Fast housing-block studies · indicative Dutch Bbl checks</p>
      </header>

      <main className="flex-1 overflow-y-auto px-4 py-4 pb-24 max-w-md w-full mx-auto">
        {layout && <FailureSummary layout={layout} />}
        {programError && <p role="alert" className="mb-4 rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs text-red-300">{programError}</p>}
        {layout && !layout.liftEnabled && layout.liftMandatory && layout.liftCount > 0 && (
          <p className="mb-4 rounded-lg border border-amber-600/50 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            Optional elevators are off, but {layout.liftCount} mandatory lift{layout.liftCount === 1 ? " remains" : "s remain"} on the drawn level: {layout.liftMandatoryReason || (layout.typology === "core" ? "central core layouts always need one" : `the top floor is ${round1(layout.topFloorM)} m, above 10 m`)}.
          </p>
        )}
        {tab === "input" && (
          <div className="space-y-5">
            <section>
              <h2 className="text-sm font-semibold mb-2">Volume</h2>
              <div className="grid grid-cols-2 gap-2">
                {PRESETS.map((p) => (
                  <button key={p.id} onClick={() => pickPreset(p)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs ${presetId === p.id ? "border-amber-400 bg-amber-400/10" : "border-slate-700 bg-slate-900"}`}>
                    <div className="font-medium">{p.name}</div>
                    <div className="text-slate-400">{p.note}</div>
                  </button>
                ))}
              </div>
              <div className="mt-3 space-y-2">
                <div className="text-sm font-semibold">Wing geometry</div>
                <p className="text-xs text-slate-400">Edit each wing origin X/Z in metres and its rotation around that origin. Any finite angle is accepted. Blur a field or use Generate to regenerate; positive-area overlaps are reported, not hidden.</p>
                {volume.bars.map((bar, index) => (
                  <div key={`wing-${index}`} className="rounded-lg border border-slate-700 bg-slate-900 p-2">
                    <div className="mb-2 text-xs font-medium">Wing {index + 1} · {round1(bar.w)} × {round1(bar.d)} m</div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[10px] text-slate-400">Origin X m
                        <input aria-label={`Wing ${index + 1} origin X`} type="number" step="0.1" value={round1(bar.x)}
                          onChange={(e) => updateWingGeometry(index, "x", e.target.value)}
                          onBlur={() => doGenerate(volume, typology, seedInput, layoutSystem, true, snapGrid, liftEnabled)}
                          className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
                      </label>
                      <label className="text-[10px] text-slate-400">Origin Z m
                        <input aria-label={`Wing ${index + 1} origin Z`} type="number" step="0.1" value={round1(bar.z)}
                          onChange={(e) => updateWingGeometry(index, "z", e.target.value)}
                          onBlur={() => doGenerate(volume, typology, seedInput, layoutSystem, true, snapGrid, liftEnabled)}
                          className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
                      </label>
                      <label className="text-[10px] text-slate-400">Angle degrees
                        <input aria-label={`Wing ${index + 1} angle`} type="number" step="1" value={round1(normalizedAngleDegrees(bar.angle))}
                          onChange={(e) => updateWingGeometry(index, "angle", e.target.value)}
                          onBlur={() => doGenerate(volume, typology, seedInput, layoutSystem, true, snapGrid, liftEnabled)}
                          className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
              <label className="mt-2 flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-600 bg-slate-900 px-3 py-3 text-xs cursor-pointer">
                <span>⬆ Import OBJ file</span>
                <input type="file" accept=".obj" className="hidden" onChange={onFile} />
              </label>
              {objError && <p className="mt-1 text-xs text-red-400">{objError}</p>}
              <p className="mt-2 text-xs text-slate-400">
                Active: <span className="text-slate-200">{volume.source}</span>: {volume.W} × {volume.D} m overall, height {volume.h} m ≈ {floorsN} floors, {volume.bars.length} wing{volume.bars.length === 1 ? "" : "s"}
                {volume.bars.some((b) => b.floors !== undefined) && ` · wing floors: ${volume.bars.map((b) => b.floors ?? floorsN).join(" + ")}`}
                {needsOrientedGeneration(volume.bars) && " · oriented geometry"}
                {hasOrientedBars(volume.bars) && ` · angles: ${volume.bars.map((b) => `${round1(normalizedAngleDegrees(b.angle))}°`).join(", ")}`}
                {presetId === "custom" && (volume.source === "Custom oriented wings" ? " (edited wing geometry)" : volume.fallback ? " (no faces found: bounding box used)" : " (actual footprint from mesh)")}
              </p>
            </section>

            <section>
              <label className="text-sm font-semibold block mb-2" htmlFor="typ">Typology</label>
              <select id="typ" value={typology} onChange={(e) => setTypology(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm">
                {TYPOLOGIES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </section>

            <section>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-semibold">Apartment program</h2>
                <button onClick={() => { setProgram(DEFAULT_PROGRAM.map((category) => ({ ...category }))); setProgramError(""); }}
                  className="text-xs text-amber-400">Reset defaults</button>
              </div>
              <p className="text-xs text-slate-400 mb-2">Names, ideal areas and target shares guide generation and scoring. Shares must total 100%.</p>
              <div className="grid grid-cols-[minmax(0,1fr)_64px_64px_28px] gap-1 mb-1 text-[10px] text-slate-400">
                <span>Name</span><span>Ideal m²</span><span>Target %</span><span />
              </div>
              <div className="space-y-1">
                {program.map((category, index) => (
                  <div key={category.id} className="grid grid-cols-[minmax(0,1fr)_64px_64px_28px] gap-1">
                    <input aria-label={`Type ${index + 1} name`} value={category.name} onChange={(e) => updateProgram(category.id, "name", e.target.value)}
                      className="min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs" />
                    <input aria-label={`${category.name} ideal area`} type="number" min="1" step="1" value={category.idealArea}
                      onChange={(e) => updateProgram(category.id, "idealArea", e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs" />
                    <input aria-label={`${category.name} target share`} type="number" min="0" max="100" step="1" value={category.share}
                      onChange={(e) => updateProgram(category.id, "share", e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs" />
                    <button aria-label={`Remove ${category.name}`} disabled={program.length === 1}
                      onClick={() => setProgram((current) => current.filter((item) => item.id !== category.id))}
                      className="rounded-lg border border-slate-700 text-slate-400 disabled:opacity-30">×</button>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between mt-2">
                <button onClick={addProgramType} className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs">+ Add type</button>
                <span className={`text-xs font-medium ${Math.abs(programShareTotal - 100) <= 0.01 ? "text-emerald-400" : "text-red-400"}`}>
                  Total {Number(programShareTotal.toFixed(2))}%
                </span>
              </div>
            </section>

            <section>
              <label className="text-sm font-semibold block mb-2" htmlFor="seed">Base seed</label>
              <div className="flex gap-2">
                <input id="seed" value={seedInput} onChange={(e) => setSeedInput(e.target.value)}
                  inputMode="numeric" placeholder="empty = random"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <button onClick={() => setSeedInput(String(Math.floor(Math.random() * 1e9)))}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" title="Random seed">🎲</button>
              </div>
            </section>

            <section>
              <label className="text-sm font-semibold block mb-2" htmlFor="candidate-count">Candidates per generation</label>
              <div className="flex items-center gap-3">
                <input id="candidate-count" type="number" min="1" max="64" step="1" value={candidateCount}
                  onChange={(e) => setCandidateCount(e.target.value)}
                  className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <span className="text-xs text-slate-400">1 to 64 · feasible layouts rank first</span>
              </div>
            </section>

            <section>
              <label className="text-sm font-semibold block mb-2" htmlFor="layout-system">Layout system</label>
              <select id="layout-system" value={layoutSystem} onChange={(e) => { setLayoutSystem(e.target.value); setProgramError(""); }}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm">
                {LAYOUT_SYSTEMS.map((system) => <option key={system.id} value={system.id}>{system.label}</option>)}
              </select>
              <p className="mt-2 text-xs text-slate-400">
                {layoutSystem === "free" && "Flexible widths and depths, with optional grid snapping."}
                {layoutSystem === "nl600" && "A 600 mm planning increment with preferred widths. Other multiples remain possible."}
                {layoutSystem === "supplier" && "Exact module widths and depths. Consecutive modules join into program-sized apartments, opposite module walls line up across the corridor, and dashed lines show the modules."}
              </p>
            </section>

            {layoutSystem !== "free" && (
              <section>
                <label className="text-sm font-semibold block mb-2" htmlFor="dimension-widths">{modular ? "Module widths (m)" : "Preferred widths (m)"}</label>
                <input id="dimension-widths" value={widthInput} onChange={(e) => { setWidthInput(e.target.value); setProgramError(""); }}
                  placeholder="3, 5.4, 7.2 or 3.5, 4, 7.2"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <p className="mt-1 text-xs text-slate-400">{modular ? "Exact structural modules, comma-separated in metres. Consecutive whole modules are joined using the apartment program." : "Soft preference only. These widths receive extra generation weight and repetition score."}</p>
              </section>
            )}

            {modular && (
              <section>
                <label className="text-sm font-semibold block mb-2" htmlFor="dimension-depths">Module depths (m)</label>
                <input id="dimension-depths" value={depthInput} onChange={(e) => { setDepthInput(e.target.value); setProgramError(""); }}
                  placeholder="6 or 5.5, 6, 7.2"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <p className="mt-1 text-xs text-slate-400">One allowed depth is selected per wing. Upper split-level bands reuse the lower depth.</p>
              </section>
            )}

            {!modular && (
              <>
                <section>
                  <label className="text-sm font-semibold block mb-2" htmlFor="grid-increment">Grid increment (m)</label>
                  <input id="grid-increment" type="number" min="0.1" max="10" step="0.1" value={gridInput}
                    onChange={(e) => { setGridInput(e.target.value); setProgramError(""); }}
                    className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                  <span className="ml-2 text-xs text-slate-400">Default 0.6 m</span>
                </section>

                <section className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">Snap to {gridInput || DEFAULT_GRID} m grid</div>
                    <div className="text-xs text-slate-400">Default on · internal apartment party walls move toward the active grid · oriented wings use their local grid, rotated with the wing · outer edges and stair and lift shafts stay fixed</div>
                  </div>
                  <button role="switch" aria-label="Snap to grid" aria-checked={snapGrid} onClick={() => setSnapGrid(!snapGrid)}
                    className={`w-12 h-7 shrink-0 rounded-full p-1 transition-colors ${snapGrid ? "bg-amber-400" : "bg-slate-700"}`}>
                    <div className={`w-5 h-5 rounded-full bg-white transition-transform ${snapGrid ? "translate-x-5" : ""}`} />
                  </button>
                </section>
              </>
            )}

            <section className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">Optional elevator</div>
                <div className="text-xs text-slate-400">Default on · regenerates immediately · mandatory lifts stay on above 10 m and in core layouts · rowhouses and portiek keep their existing access</div>
              </div>
              <button role="switch" aria-label="Optional elevator" aria-checked={liftEnabled} onClick={changeLiftEnabled}
                className={`w-12 h-7 shrink-0 rounded-full p-1 transition-colors ${liftEnabled ? "bg-amber-400" : "bg-slate-700"}`}>
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${liftEnabled ? "translate-x-5" : ""}`} />
              </button>
            </section>

            <section>
              <div className="text-sm font-semibold">Short-side apartments: always on</div>
              <div className="text-xs text-slate-400">Every exposed end keeps its seeded 50% chance · direct end doors or transverse branches · escape-checked</div>
            </section>

            <button onClick={() => doGenerate(volume, typology, seedInput, layoutSystem, true, snapGrid, liftEnabled)}
              className="w-full rounded-lg bg-amber-400 py-3 text-sm font-bold text-slate-950 active:bg-amber-300">
              Generate and rank candidates
            </button>
            {layout && (
              <p className="text-xs text-slate-400 -mt-2">
                Current: {layout.label} · seed {layout.seed} · {layout.aptCount} apartments · {Math.round(layout.efficiency * 100)}% efficient
                {layout.design ? ` · design ${layout.design.totalScore.toFixed(1)}/100` : ""}
                {layout.search ? ` · ${layout.search.feasibleCount}/${layout.search.candidateCount} feasible` : ""}
              </p>
            )}
          </div>
        )}

        {tab === "plans" && layout && floor && (
          <div className="space-y-3">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {layout.floors.map((f) => (
                <button key={f.level} onClick={() => setLevel(f.level)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${f.level === level ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>
                  {f.level === 0 ? "Ground" : `L${f.level}`}
                </button>
              ))}
            </div>
            {floor.bars && floor.bars.length < layout.bars.length && (
              <p className="text-xs text-slate-400">Split-level: {floor.bars.length} of {layout.bars.length} wings exist on this level. This level band is generated for the remaining wing{ floor.bars.length === 1 ? "" : "s"} only, so units above the lower roof get their own window judgment. Six upper-band variants are ranked against the walls on the immediately lower floor.</p>
            )}
            <PlanSVG floor={floor} W={layout.W} D={layout.D} bars={floor.bars || layout.bars} exactModules={layout.layoutSystem === "supplier"} />
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {Object.keys(KIND_LABEL).map((k) => (
                <span key={k} className="flex items-center gap-1 text-[11px] text-slate-300">
                  <span className="inline-block w-3 h-3 rounded-sm" style={{ background: KIND_STYLE[k].fill, border: `1px solid ${KIND_STYLE[k].stroke}` }} />
                  {KIND_LABEL[k]}
                </span>
              ))}
              {layout.layoutSystem === "supplier" && (
                <span className="flex items-center gap-1 text-[11px] text-slate-300">
                  <span className="inline-block w-4 border-t-2 border-dashed border-amber-700" />
                  Dashed apartment outlines and internal module cuts · labels show module counts
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">{layout.note} {layout.typology === "rowhouses" ? "Every dwelling keeps its individual exterior exit" : "Ground entrance affects at most one apartment and stays within 15 m of a stair; upper bands retain their audited access layout"}{layout.floors.some((f) => f.bars.length < layout.bars.length) ? " · split-level bands follow the wings present" : ""} · seed {layout.seed}{layout.layoutSystem === "supplier" ? ` · module widths ${formatDimensions(layout.allowedWidths)} m · depths ${formatDimensions(layout.allowedDepths)} m · opposite module walls aligned across the corridor` : ` · ${layout.layoutSystem === "nl600" ? "NL 600 mm preferred widths" : "Free-form"} · grid ${layout.gridSize} m${layout.snapGrid ? "" : " (snap off)"}`}.</p>
          </div>
        )}

        {tab === "data" && layout && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Apartments", layout.aptCount],
                ["Apartment area", `${Math.round(layout.aptTotal)} m²`],
                ["Communication", `${Math.round(layout.commTotal)} m²`],
                ["Structure / garden", `${Math.round(layout.otherTotal)} m²`],
                ["Efficiency", `${Math.round(layout.efficiency * 100)} %`],
                ["Footprint", `${Math.round(layout.footprintArea)} m²`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                  <div className="text-[11px] text-slate-400">{k}</div>
                  <div className="text-xl font-bold">{v}</div>
                </div>
              ))}
            </div>

            {layout.design && (
              <section>
                <h2 className="text-sm font-semibold mb-2">Design score <span className="font-normal text-slate-400">(soft heuristic)</span></h2>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["Total", `${layout.design.totalScore.toFixed(1)}/100`],
                    ["Program fit", `${Math.round(layout.design.programScore * 100)}%`],
                    ["Wall alignment", `${Math.round(layout.design.alignmentScore * 100)}%`],
                    ["Repetition", `${Math.round(layout.design.repetitionScore * 100)}%`],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-amber-700/40 bg-amber-400/5 p-3">
                      <div className="text-[11px] text-slate-400">{label}</div>
                      <div className="text-xl font-bold text-amber-300">{value}</div>
                    </div>
                  ))}
                </div>

                <h3 className="text-xs font-semibold mt-3 mb-1">Program: target versus drawn apartments</h3>
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-slate-400 text-left">
                      <th className="py-1">Type</th><th>Target</th><th>Actual</th><th>Count</th><th>Avg m²</th>{layout.layoutSystem === "supplier" && <th>Modules</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {layout.design.rows.map((row) => (
                      <tr key={row.id} className="border-t border-slate-800">
                        <td className="py-1 pr-1">{row.name}<span className="block text-slate-500">ideal {row.idealArea} m²</span></td>
                        <td>{Number(row.share.toFixed(1))}%</td>
                        <td className={Math.abs(row.actualShare - row.share) > 10 ? "text-amber-300" : "text-emerald-300"}>{row.actualShare.toFixed(1)}%</td>
                        <td>{row.count}</td>
                        <td>{row.count ? row.avgArea.toFixed(1) : "n/a"}</td>
                        {layout.layoutSystem === "supplier" && <td>{row.moduleCount}<span className="block text-slate-500">{row.count ? `${row.avgModules.toFixed(1)}/apt` : "n/a"}</span></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>

                <details className="mt-3 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs">
                  <summary className="cursor-pointer font-medium">Alignment and repetition details</summary>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-slate-300">
                    <span>Within-plan alignment</span><span className="text-right">{(layout.design.planAlignment * 100).toFixed(1)}%</span>
                    <span>Vertical alignment</span><span className="text-right">{(layout.design.verticalAlignment * 100).toFixed(1)}%</span>
                    {layout.layoutSystem === "supplier" ? (
                      <>
                        <span>Modules in allowed set</span><span className="text-right">{layout.design.widthAdherence === null ? "n/a" : `${(layout.design.widthAdherence * 100).toFixed(1)}%`}</span>
                        <span>Depths in allowed set</span><span className="text-right">{layout.design.depthAdherence === null ? "n/a" : `${(layout.design.depthAdherence * 100).toFixed(1)}%`}</span>
                        <span>Total modules</span><span className="text-right">{layout.design.moduleCount}</span>
                        <span>Joined apartments</span><span className="text-right">{layout.design.joinedCount}</span>
                      </>
                    ) : (
                      <><span>Party walls on {layout.gridSize} m grid</span><span className="text-right">{(layout.design.gridAlignment * 100).toFixed(1)}%</span></>
                    )}
                    {layout.design.preferredWidthScore !== null && (
                      <><span>Preferred-width closeness</span><span className="text-right">{(layout.design.preferredWidthScore * 100).toFixed(1)}%</span></>
                    )}
                    <span>Upper wall length matched / measured</span><span className="text-right">{layout.design.verticalMatchedLength.toFixed(1)} / {layout.design.verticalTotalLength.toFixed(1)} m</span>
                    <span>Immediate-below comparisons</span><span className="text-right">{layout.design.verticalPairs}</span>
                    <span>Split-level comparisons</span><span className="text-right">{layout.design.splitLevelPairs}</span>
                    <span>Separating walls aligned</span><span className="text-right">{(layout.design.separatingAlignment * 100).toFixed(1)}%</span>
                    <span>Exterior walls aligned</span><span className="text-right">{(layout.design.exteriorAlignment * 100).toFixed(1)}%</span>
                    <span>Alignment tolerance</span><span className="text-right">{WALL_ALIGN_TOLERANCE.toFixed(2)} m</span>
                    <span>Measured wall runs</span><span className="text-right">{layout.design.wallRuns}</span>
                    <span>Frontage clusters</span><span className="text-right">{layout.design.uniqueFrontages}</span>
                    <span>Dominant cluster</span><span className="text-right">{(layout.design.dominantShare * 100).toFixed(1)}%</span>
                    <span>Mean cluster deviation</span><span className="text-right">{layout.design.meanDeviation.toFixed(2)} m</span>
                    <span>Cluster tolerance</span><span className="text-right">{FRONTAGE_CLUSTER_TOLERANCE.toFixed(2)} m</span>
                  </div>
                  {!!layout.design.clusters.length && (
                    <div className="flex flex-wrap gap-1 mt-2">
                      {layout.design.clusters.map((cluster, index) => (
                        <span key={index} className="rounded-full bg-slate-800 px-2 py-1 text-[10px] text-slate-300">
                          {cluster.min.toFixed(2)} to {cluster.max.toFixed(2)} m · {cluster.count} units
                        </span>
                      ))}
                    </div>
                  )}
                </details>
                <p className="text-[11px] leading-relaxed text-slate-500 mt-2">
                  Total weight: 50% program, 25% structural alignment, 25% repetition. Program fit combines 60% target-mix fit and 40% ideal-area fit. Alignment combines 55% within-plan and 45% vertical wall continuity. Repetition normally combines 65% limited frontage variety and 35% cluster precision. NL 600 mm mode reweights this to 55% variety, 25% precision and 20% preferred-width closeness. These scores rank candidates and never override a hard failure. Genetic optimization is not implemented yet.
                </p>
              </section>
            )}

            {layout.candidateSummaries && layout.search && (
              <section>
                <h2 className="text-sm font-semibold mb-1">Candidate ranking</h2>
                <p className="text-[11px] text-slate-400 mb-2">Base seed {layout.search.baseSeed} · {layout.search.feasibleCount} of {layout.search.candidateCount} feasible. Select a candidate to open its floorplans.</p>
                <p className="text-[11px] text-slate-500 mb-2">Short sides always on · {layout.search.layoutSystem === "supplier" ? "opposite module-wall alignment on" : `grid snap ${layout.search.snapGrid ? "on" : "off"}`} · elevator setting {layout.search.liftEnabled ? "on" : "off"} (mandatory lifts remain)</p>
                <p className="text-[11px] text-slate-500 mb-2">
                  {layout.search.layoutSystem === "supplier" ? `Exact module widths ${formatDimensions(layout.search.allowedWidths)} m · depths ${formatDimensions(layout.search.allowedDepths)} m · consecutive modules joined by program fit` : `${layout.search.layoutSystem === "nl600" ? "NL 600 mm" : "Free-form"} · grid ${layout.search.gridSize} m${layout.search.preferredWidths.length ? ` · preferred widths ${formatDimensions(layout.search.preferredWidths)} m` : ""}`}
                </p>
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {layout.candidateSummaries.map((candidate) => (
                    <button key={candidate.seed} onClick={() => selectCandidate(candidate.seed, true)}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-xs ${candidate.seed === layout.seed ? "border-amber-400 bg-amber-400/10" : candidate.feasible ? "border-emerald-700/50 bg-slate-900" : "border-slate-700 bg-slate-900"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">#{candidate.rank} · seed {candidate.seed}{candidate.seed === layout.seed ? " · current" : ""}</span>
                        <span className="font-bold text-amber-300">{candidate.totalScore.toFixed(1)}</span>
                      </div>
                      <div className="text-slate-300 mt-0.5">{candidate.label}</div>
                      <div className={candidate.feasible ? "text-emerald-400" : "text-red-400"}>
                        {candidate.feasible ? "Feasible" : `${candidate.failedChecks} failed checks`} · {candidate.aptCount} apartments · {Math.round(candidate.efficiency * 100)}% efficient
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">Program {(candidate.programScore * 100).toFixed(0)}% · alignment {(candidate.alignmentScore * 100).toFixed(0)}% · repetition {(candidate.repetitionScore * 100).toFixed(0)}%</div>
                      {!candidate.feasible && !!candidate.failureReasons?.length && (
                        <ul className="mt-1 space-y-0.5 text-[10px] text-red-300/90">
                          {candidate.failureReasons.slice(0, 3).map((reason, index) => <li key={index}>{reason.label}: {reason.detail}</li>)}
                          {candidate.failureReasons.length > 3 && <li>+ {candidate.failureReasons.length - 3} more at the top of this result</li>}
                        </ul>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="text-sm font-semibold mb-2">Norm checks <span className="font-normal text-slate-400">(indicative)</span></h2>
              <ul className="space-y-1">
                {layout.checks.map((c, i) => (
                  <li key={i} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${c.info ? "border-slate-600/50 bg-slate-500/10" : c.ok ? "border-emerald-700/50 bg-emerald-500/10" : "border-red-500/50 bg-red-500/10"}`}>
                    <span className={c.info ? "text-slate-400" : c.ok ? "text-emerald-400" : "text-red-400"}>{c.info ? "•" : c.ok ? "✓" : "✗"}</span>
                    <span className="flex-1">{c.label}</span>
                    <span className="text-slate-400">{c.detail}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h2 className="text-sm font-semibold mb-2">Per level</h2>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-400 text-left">
                    <th className="py-1">Level</th><th>Apts</th><th>Apt m²</th><th>Comm m²</th><th>Other m²</th>
                  </tr>
                </thead>
                <tbody>
                  {layout.floors.map((f) => (
                    <tr key={f.level} className="border-t border-slate-800">
                      <td className="py-1">{f.level === 0 ? "Ground" : `L${f.level}`}</td>
                      <td>{f.apts}</td><td>{Math.round(f.aptArea)}</td><td>{Math.round(f.commArea)}</td><td>{Math.round(f.otherArea)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-slate-600 font-bold">
                    <td className="py-1">Total</td><td>{layout.aptCount}</td>
                    <td>{Math.round(layout.aptTotal)}</td><td>{Math.round(layout.commTotal)}</td><td>{Math.round(layout.otherTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </section>

            <p className="text-[11px] leading-relaxed text-slate-500">
              Rules of thumb based on the Dutch Bbl: max 30 m travel to a staircase with two independent escape routes, with the dead-end rule below,
              lift required when the top floor is over 10 m (one per connected circulation system: touching corridor or gallery wings share a single lift), corridor ≥ 1.2 m, gallery ≥ 1.5 m, stair width ≥ 0.87 m.
              Corridor and gallery access uses circulation → entrance portal → shaft: stairs and lifts are recessed toward the facade, and the lift portal + shaft need only 3 m of frontage. Portals are up to 3 m deep and shallower where the apartment band is tight.
              Feasibility is audited on the drawn rectangles, not only on the planning graph: apartment doors, circulation connections, portals, lobbies, stairs, dead ends and ground entrances must all connect. Every apartment needs a shared circulation edge of at least 1.2 m, or 1.5 m for galleries. Non-core stairs within one connected system must be at least 15 m apart. A drawn dead end needs a landing stair within 1.5 m, or must serve exactly one apartment and stay within 15 m. Portiek is excepted from this general dead-end heuristic. Overlapping access geometry or an unallocated footprint gap fails the plan.
              Core towers place a centered service core inside a continuous four-segment corridor ring. The core contains two opposite stairs, each with its own portal, plus one lift with a lobby. Thin residual separations prevent direct shaft openings that would bypass the portal or lobby. Every perimeter apartment, including every corner unit, opens directly onto the outer ring with at least 1.2 m of shared edge. The two core stairs are exempt from the 15 m separation rule; this exception is shown explicitly in the checks.
              Level 0 receives one exterior entrance per shared circulation system in the strip between that circulation and the outer facade. Only candidates affecting at most one apartment are eligible, and the audit independently recounts affected apartments on the drawn upper plan. An affected ground-floor apartment becomes residual while untouched neighbors remain apartments. Candidates are ranked by central distance plus half the straight-line distance to the nearest associated stair, a layout heuristic rather than a cited rule. The audit independently remeasures that distance and rejects entrances over 15 m. Entrance connections must be at least 1.2 m wide, or 1.5 m for galleries. Entrances consume apartment or residual space only, never corridor, gallery or core area. Upper floors keep their apartments and shaft positions. Rowhouses retain individual exterior exits instead of a shared entrance.
              Within one connected gallery system, stairs less than 15 m apart (straight-line between shaft centers) are merged where every door keeps its escape travel within 30 m. The drawn audit rejects any remaining non-core pair below 15 m. A gallery dead end needs a landing stair within 1.5 m, unless it serves exactly one apartment and stays within 15 m.
              Short-side apartments are always enabled; there is no toggle. Every exposed short end retains a seeded 50% selection chance, so “always on” enables the feature rather than guaranteeing an apartment at every end. Wider circulation has a higher chance of one large apartment with a direct door onto the corridor or gallery end; other selected ends get a transverse branch with multiple units. Direct doors and apartment frontages must meet the applicable 1.2 m or 1.5 m minimum shared-edge width. End doors join the same escape network: corridor doors retain two escape directions within 30 m and gallery doors retain a stair within 30 m. Drawn dead ends follow the landing-stair or exactly-one-apartment rule above. The 1.5 m gallery landing-stair target and 0.2 m core separation are design heuristics, not cited legal minimums. End zones shorten the central long-side bands, so they can replace several smaller units and reduce the total count. Split-level upper bands reuse the lower end zones and shaft positions.
              Portiek (portico access): one stair per disconnected wing, no lift, within either Bbl single-stair variant. Variant A (≤ 6 dwellings and top floor ≤ 6 m) or variant B (≤ 800 m² GO, dwelling ≤ 150 m², top floor ≤ 12.5 m) can pass; the other variant is shown as advisory information. Portiek is excepted from the general drawn dead-end heuristic under its single-escape-route regime (Bbl art. 4.69(4)). The 30 m single-route travel check, portiek eligibility, apartment connections, entrances and geometry checks remain enforced.
              "Structure / garden" is residual space from exact supplier fitting, access interruptions, corridor branches, units without a fully exterior window side, and slivers that cannot be recovered safely
              (a side that is only partially covered by another wing does not count).
              Daylight: every apartment must have at least one edge that is 100% exterior; the advisory preference is that one of the
              longest sides is fully exterior (shown as a neutral • check). Auto uses the same feasibility-first design ranking as the other typologies.
              Layout systems: Free-form allows flexible dimensions with optional grid snapping. NL 600 mm uses a 600 mm default increment and treats the entered widths as soft preferences, so other multiples remain possible. Supplier/custom treats the entered widths as exact structural modules and the entered depths as exact module depths. A seeded dynamic program finds a maximum-coverage combination of whole modules instead of filling greedily. Consecutive modules are joined with weighted fit against the program's ideal areas and target shares. Modules narrower than 3 m can be joined; an unfinished trailing group joins the previous apartment where possible, otherwise it remains residual rather than becoming an undersized apartment. Where adjacent residual space is free of apartments, shafts, circulation and connectors, an entrance portal can grow by up to 1.5 m per side and 6 m total frontage. This recovery is best-effort, so some slivers must remain. One allowed depth is selected per wing and unused facade length becomes residual space. Both apartment bands along a corridor or portiek wing use the same module-cut sequence. Every pair of individual modules facing each other across the corridor must also have identical start and end positions; staggered or partially overlapping module walls fail a hard check. Stairs, lifts and other interruptions leave residual partial modules rather than shifting the grid. Dashed apartment outlines and internal dashed cuts show the modules, and labels plus the Data table report module counts.
              Split-level volumes: each wing keeps its own floor count; every level band is generated separately against the wings present there, so upper levels are not trimmed copies and units above a lower roof are judged with their new exterior sides. Each upper band tries six deterministic variants, ranked by feasibility, fewer failed checks, wall alignment with the immediately lower floor, design score, then attempt order. This comparison also applies when the floors have different wings, not only when their plans match exactly. Upper walls above a lower roof are excluded when no lower apartment supports them. Stairs, entrance portals, lifts and lobbies keep exactly the same position on every floor, supplier depth selections and corridor module grids, including opposite-side alignment, are reused, and the lift is placed in a wing that reaches the top. Totals sum all levels.
              Program, structure and repetition are soft design objectives, not additional legal checks. The editable program supplies ideal areas and target shares. Program-aware widths derive from ideal area divided by apartment depth, using the selected grid increment in flexible modes. Supplier mode first builds an exact module sequence, then joins consecutive whole modules with weighted fit against ideal areas and target shares. Each generation builds a deterministic candidate pool from the base seed, then ranks feasible layouts first, followed by fewer failed checks, higher design score, higher efficiency and lower seed. Auto uses the same objectives to choose its typology. Wall alignment uses a 0.20 m tolerance and measures both collinear runs within a plan and continuity between levels. Repetition clusters apartment frontages within 0.25 m and rewards a limited number of precise, repeated sizes. The default total score weights are 50% program, 25% alignment and 25% repetition. These heuristics strive for a realistic candidate but do not guarantee the target program or an optimal structural grid. Genetic algorithms and multi-objective optimization are deferred to a later step.
              Snap to grid is on by default in flexible modes, with a 600 mm default increment. It uses a constrained sequence search on the selected grid, moving only internal apartment party-wall cuts while preserving total coverage, apartment count and minimum widths. Oriented wings snap in their local coordinates and the grid rotates rigidly with the wing. Outer edges and stair and lift shafts are not snap targets. Dense plans can therefore remain partly off grid rather than creating narrow units. Supplier mode instead builds exact module sequences and does not apply flexible grid snapping to shafts or outer edges. Corridor and portiek bands on opposite sides of the same wing share that module sequence and are audited pairwise so their facing module walls have identical positions. Grid adherence, allowed-module adherence, exact depth adherence and preferred-width closeness are reported separately.
              Arbitrary-angle wings: every wing has editable origin X/Z and rotation controls. A nonzero angle, a negative origin, or an edited wing origin uses the oriented generator, including positive edited origins. Connected axis-aligned presets retain the joined generator. Each wing is first generated and audited in its own local rectangle, then rigidly rotated and translated, preserving apartment areas, supplier modules, access geometry and escape distances. The combined audit rejects positive-area wing overlaps, reconciles drawn area on every level, rechecks daylight against all rotated wings, and applies cross-wing stair-spacing and portiek-disconnection rules to shared access geometry. Wing origins can be edited to place disjoint or point-connected shapes. Angled connectors, mitered joints and polygon unions are not generated automatically; positive-area overlaps fail with a measured reason, while disjoint and point-connected wings remain independent unless their drawn access geometry connects. OBJ import remains a rasterized rectangular starting point and can then be edited with these wing controls. Structural alignment scores for oriented layouts aggregate the local wing scores rather than treating rotated world coordinates as axis-aligned walls.
              The elevator setting is on by default and regenerates the candidate pool immediately when changed. It controls optional lifts in low-rise corridor and gallery layouts; lifts remain mandatory when the top floor is over 10 m and in central core layouts. Switching optional lifts off therefore cannot remove a mandatory lift; an explanation banner identifies any that remain. Rowhouses keep individual exits and portiek keeps its single-stair, no-lift access regime. Every infeasible result lists its failed hard checks and measured details at the top of the result area; soft scores never override them.
              Low-detail volume study only. This is not a certified Bbl or NEN assessment.
            </p>
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 border-t border-slate-800 bg-slate-900/95">
        <div className="max-w-md mx-auto grid grid-cols-3">
          {[["input", "Input"], ["plans", "Floorplans"], ["data", "Data"]].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)}
              className={`py-3 text-xs font-semibold ${tab === id ? "text-amber-400" : "text-slate-400"}`}>
              {label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
