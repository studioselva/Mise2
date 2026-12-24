import React, { useEffect, useState } from "react";
import { FlexibleDepthStudy } from "./ui/FlexibleDepthStudy.jsx";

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
// Travel is still measured on the drawn network, but this experimental
// social-layout heuristic deliberately has no maximum-distance cutoff.
// Infinity remains the sentinel for a missing/disconnected route.
const DEAD_END = 15;   // max dead-end corridor length from a dwelling door (m)
const MIN_STAIR_GAP = 15; // minimum drawn stair separation in non-core connected systems (m)
const END_APT_CHANCE = 0.5; // seeded chance per exposed short end; the feature is always enabled
const MIN_CENTRAL_U = 9;  // keep enough length for the original long-side layout
const MIN_CORR = 1.2;
const MIN_GAL = 1.5;
const MOD_W = 3;       // legacy modular fallback: short side along the facade
const MOD_D = 6;       // legacy modular fallback: depth perpendicular to the facade
const DEFAULT_GRID = 0.6; // metres; NL planning increment
const DEFAULT_MODULE_WIDTHS = [3.0];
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
const PREFERRED_STACKING_WEIGHT = 0.70; // soft Preferred Widths rank: 70% type stacking + 30% separating walls
const EVALUATION_WEIGHTS = { program: 0.25, efficiency: 0.20, leftover: 0.20, structure: 0.15, coreCost: 0.10, liveability: 0.10 };
const ESCAPE_FAILURE_PENALTY = 20; // points subtracted per failed escape/access hard check
const ESCAPE_PENALTY_MAX = 80; // total soft-score penalty cap
const STAIR_LOAD_PENALTY_MAX = 20; // social-cohesion penalty, separate from hard checks
const DEFAULT_GENERATIONS = 4; // UI default; existing API callers retain one generation
const MAX_GENERATIONS = 16;
const MAX_PLANNED_EVALUATIONS = 512; // population × generations, before elite reuse
const COMMUNITY_APT_LIMIT = 50; // secondary entrance-load heuristic
const STAIR_APT_LIMIT = 25; // social-cohesion soft threshold per shared stair
const STAIR_GRAVITY_WEIGHT = 8; // inner-corner preference in the stair placer
const ENTRANCE_GRAVITY_WEIGHT = 4; // likely-entrance preference in the stair placer
const VERTICAL_EVAL_TOLERANCE = 0.35; // metres; identifies the same shaft on different floors
const EVAL_TYPE_TOLERANCE = 0.25; // metres; clusters repeated core and circulation dimensions
const SMALL_RESIDUAL_MIN_DIMENSION = 0.6; // metres; advisory fragmentation heuristic
const SMALL_RESIDUAL_MIN_AREA = 1.0; // m²; advisory fragmentation heuristic
const DEFAULT_PROGRAM = [
  { id: "studio", name: "Studio", idealArea: 20, share: 20 },
  { id: "one-bed", name: "One-bedroom", idealArea: 35, share: 60 },
  { id: "two-bed", name: "Two-bedroom", idealArea: 50, share: 20 },
];

// Supplied three-level L-60 outline, embedded so the preset needs no file import.
const L60_OUTLINE_JSON = `{
  "floorHeight": 3,
  "levels": [
    {
      "outline": [
        [115.50035137156236, -18.16415851236767],
        [112.90227545342958, -19.664158144404027],
        [105.10804769438633, -24.16415786910182],
        [111.16189605934198, -34.64972973036641],
        [113.1798459082907, -38.14492034911873],
        [107.41189585030727, -38.14492034911873],
        [90.10804748535155, -38.14492034912133],
        [90.10804748535158, -41.14492034912107],
        [90.10804748535159, -50.14492034912113],
        [112.60804704519487, -50.14492034912101],
        [120.10804704519472, -50.14492034912105],
        [122.70612338468645, -48.64492071751718],
        [130.50035197554448, -44.14492039962515],
        [126.7503517632199, -37.6497297804396]
      ]
    },
    {
      "outline": [
        [115.50035178653503, -18.16415906810067],
        [107.70612403213669, -22.664157964209735],
        [105.10804811245586, -24.164157872442182],
        [107.12599756744088, -27.65934849286336],
        [113.179847114287, -38.144920349120305],
        [95.87599694033675, -38.144920349121016],
        [90.1080474853515, -38.144920349121804],
        [90.1080474853516, -47.14492034912104],
        [90.1080474853516, -50.14492034912111],
        [97.60804733863283, -50.144920349121065],
        [120.10804733863237, -50.14492034912119],
        [127.90227635710758, -45.64492145430959],
        [130.50035255406, -44.14492134834574],
        [119.25035191708626, -24.659349490789083]
      ]
    },
    {
      "outline": [
        [92.10804748535152, -40.1449203491211],
        [104.37599563426745, -40.1449203491211],
        [116.64394378490226, -40.14492034912108],
        [112.24202126300011, -32.5205631489576],
        [107.84009713141548, -24.896206879116615],
        [111.30419867918009, -22.896208120969014],
        [114.7683023779104, -20.896208120969114],
        [121.26830217303474, -32.15453809970919],
        [127.76830257434801, -43.41286908216369],
        [123.67022594141235, -45.77889405802456],
        [119.57215027958827, -48.14492034912028],
        [105.84009933471685, -48.14492034912111],
        [92.10804748535155, -48.144920349121115],
        [92.10804748535152, -44.14492034912111]
      ]
    }
  ]
}`;

// Rectangular presets use bars; the L-60 preset uses the supplied exact JSON rings.
const PRESETS = [
  { id: "slab",   name: "Slab 60 × 15 m",       h: 12,  note: "4 floors",            bars: [{ x: 0, z: 0, w: 60, d: 15 }] },
  { id: "gal",    name: "Gallery slab 45 × 14", h: 15,  note: "5 floors",            bars: [{ x: 0, z: 0, w: 45, d: 14 }] },
  { id: "point",  name: "Point block 20 × 20",  h: 21,  note: "7 floors",            bars: [{ x: 0, z: 0, w: 20, d: 20 }] },
  { id: "row",    name: "Rowhouse plot 30 × 10",h: 6.5, note: "2 floors",            bars: [{ x: 0, z: 0, w: 30, d: 10 }] },
  { id: "lshape", name: "L-shape 45 × 33 m",    h: 12,  note: "4 floors · 15 m wings", bars: [{ x: 0, z: 0, w: 45, d: 15 }, { x: 0, z: 15, w: 15, d: 18 }] },
  { id: "l60",    name: "L-60 supplied JSON", h: 9, note: "3 levels · exact per-level outlines", outlineJSON: L60_OUTLINE_JSON, bars: [] },
  { id: "lsplit", name: "L-shape split-level",  h: 18,  note: "6 + 3 floors · 15 m wings", bars: [{ x: 0, z: 0, w: 45, d: 15, floors: 6 }, { x: 0, z: 15, w: 15, d: 18, floors: 3 }] },
  { id: "ushape", name: "U-shape 51 × 36 m",    h: 15,  note: "5 floors · 15 m wings", bars: [{ x: 0, z: 0, w: 15, d: 36 }, { x: 36, z: 0, w: 15, d: 36 }, { x: 15, z: 21, w: 21, d: 15 }] },
  { id: "usplit", name: "U-shape split-level", h: 12,  note: "2 + 3 + 4 floors · left / link / right · corridor on Auto", bars: [{ x: 0, z: 0, w: 15, d: 36, floors: 2 }, { x: 15, z: 21, w: 21, d: 15, floors: 3 }, { x: 36, z: 0, w: 15, d: 36, floors: 4 }] },
];

const TYPOLOGIES = [
  { id: "auto",      label: "Auto: pick best design" },
  { id: "rowhouses", label: "Individual rowhouses" },
  { id: "corridor",  label: "Corridor access (gang)" },
  { id: "portiek",   label: "Portico access (portiek)" },
  { id: "gallery",   label: "Gallery access (galerij)" },
  { id: "core",      label: "Central access core" },
];

const COMMUNICATION_STYLE = { fill: "#e2e8f0", stroke: "#64748b" };
const KIND_STYLE = {
  apt:      { fill: "#fde68a", stroke: "#d97706" },
  corridor: { ...COMMUNICATION_STYLE },
  gallery:  { ...COMMUNICATION_STYLE },
  stair:    { ...COMMUNICATION_STYLE },
  portal:   { ...COMMUNICATION_STYLE },
  lift:     { ...COMMUNICATION_STYLE },
  lobby:    { ...COMMUNICATION_STYLE },
  core:     { ...COMMUNICATION_STYLE },
  entrance: { ...COMMUNICATION_STYLE },
  residual: { fill: "#f8fafc", stroke: "#cbd5e1" },
};
const KIND_LABEL = {
  apt: "Apartments", corridor: "Corridor", gallery: "Gallery",
  stair: "Stair 3×3", portal: "Stair entrance portal", lift: "Lift 3×3", lobby: "Lift entrance portal / lobby", core: "Access core",
  entrance: "Ground-floor exterior entrance", residual: "Leftover space",
};

function stableStringHash(value) {
  let hash = 2166136261;
  for (const character of String(value)) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return hash >>> 0;
}

function apartmentTypeStyle(categoryId, program = [], shade = 0) {
  const categories = Array.isArray(program) ? program : [];
  const index = categories.findIndex((category) => String(category.id) === String(categoryId));
  // The golden-angle sequence gives every programmed type its own hue. The
  // small deterministic lightness offset distinguishes neighboring units
  // without changing the type's color family or using render-time randomness.
  const hue = index >= 0 ? (42 + index * 137.508) % 360 : stableStringHash(categoryId || "apartment") % 360;
  const lightness = Math.max(78, Math.min(90, 84 + shade));
  const strokeLightness = Math.max(30, Math.min(44, 37 + shade * 0.4));
  return {
    fill: `hsl(${hue.toFixed(3)} 62% ${lightness.toFixed(2)}%)`,
    stroke: `hsl(${hue.toFixed(3)} 42% ${strokeLightness.toFixed(2)}%)`,
    hue,
  };
}

function apartmentRectStyle(rect, program, level, index) {
  const identity = [rect.programCategoryId, level, index, rect.x, rect.z, rect.w, rect.d, rect.angle].map((value) => Number.isFinite(value) ? Number(value).toFixed(3) : String(value ?? "")).join("|");
  const shade = ((stableStringHash(identity) % 7) - 3) * 0.65;
  return apartmentTypeStyle(rect.programCategoryId, program, shade);
}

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

// There is intentionally no finite travel-distance threshold in this
// heuristic. A finite value still proves that a drawn route exists; Infinity
// means that the door or second escape route is not connected.
function routeDistanceOk(distance) {
  return Number.isFinite(distance);
}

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
function preferredWallAlignmentActive(layout = {}) {
  return layout.layoutSystem === "nl600" && normalizedDimensions(layout.preferredWidths).length > 0;
}
function designPriorityScores(design = {}, preferredMode = false) {
  const stacking = Number(design.verticalTypeScore) || 0;
  const preferredWall = Number(design.preferredSeparatingAlignment) || 0;
  return {
    stacking, preferredWall,
    rank: preferredMode
      ? PREFERRED_STACKING_WEIGHT * stacking + (1 - PREFERRED_STACKING_WEIGHT) * preferredWall
      : stacking,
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
// Modular leftovers become residual strips, shown as "Leftover space".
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

function dimensionAdaptedEndFit(width, aptD, grossArea, categories) {
  const apartmentArea = width * aptD;
  const category = nearestProgramCategory(apartmentArea, categories);
  const sizeScore = Math.min(apartmentArea / category.idealArea, category.idealArea / apartmentArea);
  const efficiency = grossArea > 0 ? Math.max(0, Math.min(1, apartmentArea / grossArea)) : 0;
  // Local proposal heuristic only. Full-layout feasibility, escape and the
  // outer evaluation still make the final decision.
  return { score: 0.7 * sizeScore + 0.3 * efficiency, sizeScore, efficiency, category: category.id };
}

function makeDimensionAdaptedCorridorZone(desc, w, atStart, deadEnd, aptD, circW, endRand, program, settings) {
  const categories = normalizeProgram(program);
  const directWidths = programWidthOptions(aptD, false, 3, categories, settings).map((option) => option.width);
  if (!directWidths.some((width) => Math.abs(width - desc.vLen) <= 1e-9)) directWidths.push(desc.vLen);
  const circA = w.vC - circW / 2, circB = w.vC + circW / 2;
  const candidates = [];
  directWidths.filter((width) => width >= 3 - 1e-9 && width <= desc.vLen + 1e-9).forEach((width) => {
    const startV = (desc.vLen - width) / 2;
    const overlap = Math.min(startV + width, circB) - Math.max(startV, circA);
    if (overlap < MIN_CORR - 1e-9) return;
    const fit = dimensionAdaptedEndFit(width, aptD, aptD * desc.vLen, categories);
    candidates.push({ width, fit });
  });
  if (!candidates.length) return null;
  const bestScore = Math.max(...candidates.map((candidate) => candidate.fit.score));
  // Keep near-equivalent alternatives for seed diversity, but strongly favour
  // the best dimensional fit. Multi-unit transverse branches are not proposed
  // here: the current access placer cannot give their dead ends landing stairs.
  const shortlist = candidates.filter((candidate) => candidate.fit.score >= bestScore - 0.05 - 1e-9);
  const weights = shortlist.map((candidate) => Math.pow(candidate.fit.score, 8));
  let ticket = endRand() * weights.reduce((sum, weight) => sum + weight, 0);
  let selected = shortlist[shortlist.length - 1];
  for (let index = 0; index < shortlist.length; index++) {
    ticket -= weights[index];
    if (ticket <= 0) { selected = shortlist[index]; break; }
  }
  const used = selected.width;
  const startV = (desc.vLen - used) / 2;
  const residuals = [];
  if (startV > 0.05) residuals.push({ a: 0, w: startV });
  if (startV + used < desc.vLen - 0.05) residuals.push({ a: startV + used, w: desc.vLen - startV - used });
  return { atStart, mode: "direct", aptD, circW, zoneD: aptD,
    units: [{ a: startV, w: used }], residuals, deadEnd, dimensionFit: selected.fit };
}

function basePlanEndZones(fullBars, wings, typology, modular, enabled, endRand, fixedZones, settings = {}, program = null) {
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
      if (typology === "corridor" && !modular && Array.isArray(program) && program.length) {
        return makeDimensionAdaptedCorridorZone(desc, w, atStart, deadEnd, aptD, circW, endRand, program, settings);
      }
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
function baseLinkEndZones(wings, node, edge, doorKeys, circulationKeys = null) {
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

function baseEndLocalRects(desc, zone, typology) {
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

function baseEndStats(endPlan) {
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
// Exact OBJ mesh slicing and arbitrary-angle geometric-side extraction.
// Y = up. Closed, connected cross-sections are required; no raster or
// bounding-box substitute is used and no boundary loop is silently dropped.
// ---------------------------------------------------------------------------
const OBJ_SLICE_EPSILON = 1e-7;
const OBJ_WELD_TOLERANCE = 1e-5;
const OBJ_HEIGHT_TOLERANCE = 0.25;

function objPointKey(point) {
  return `${Math.round(point.x / OBJ_WELD_TOLERANCE)},${Math.round(point.z / OBJ_WELD_TOLERANCE)}`;
}

function objSliceTriangle(triangle, y) {
  const eps = OBJ_SLICE_EPSILON;
  if (triangle.every((point) => Math.abs(point.y - y) <= eps)) {
    return [[triangle[0], triangle[1]], [triangle[1], triangle[2]], [triangle[2], triangle[0]]];
  }
  const intersections = [];
  for (let index = 0; index < 3; index++) {
    const a = triangle[index], b = triangle[(index + 1) % 3];
    const da = a.y - y, db = b.y - y;
    if (Math.abs(da) <= eps) intersections.push({ x: a.x, z: a.z });
    if ((da < -eps && db > eps) || (da > eps && db < -eps)) {
      const t = da / (da - db);
      intersections.push({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) });
    }
    if (Math.abs(db) <= eps) intersections.push({ x: b.x, z: b.z });
  }
  const unique = [], keys = new Set();
  for (const point of intersections) {
    const key = objPointKey(point);
    if (keys.has(key)) continue;
    keys.add(key);
    unique.push(point);
  }
  if (unique.length === 0 || unique.length === 1) return [];
  if (unique.length === 2) return [[unique[0], unique[1]]];
  throw new Error(`Ambiguous triangle slice with ${unique.length} intersection points.`);
}

function objSliceSegments(triangles, y) {
  const edges = new Map();
  const add = (a, b) => {
    if (Math.hypot(a.x - b.x, a.z - b.z) <= OBJ_WELD_TOLERANCE) return;
    const ka = objPointKey(a), kb = objPointKey(b);
    if (ka === kb) return;
    const key = [ka, kb].sort().join("|");
    const existing = edges.get(key);
    if (existing) {
      existing.count++;
      if (existing.count > 2) throw new Error("Non-manifold mesh edge encountered during slicing.");
    } else edges.set(key, { count: 1, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, ka, kb });
  };
  for (const triangle of triangles) {
    for (const [a, b] of objSliceTriangle(triangle, y)) add(a, b);
  }
  // Pairwise identical segments are internal triangulation diagonals or
  // doubled faces. Boundary segments occur once and are retained.
  return [...edges.values()].filter((edge) => edge.count === 1);
}

function objSimplifyLoop(points) {
  const cleaned = [];
  for (const point of points) {
    const last = cleaned[cleaned.length - 1];
    if (!last || Math.hypot(point.x - last.x, point.z - last.z) > OBJ_WELD_TOLERANCE) cleaned.push({ x: point.x, z: point.z });
  }
  if (cleaned.length > 1 && Math.hypot(cleaned[0].x - cleaned[cleaned.length - 1].x, cleaned[0].z - cleaned[cleaned.length - 1].z) <= OBJ_WELD_TOLERANCE) cleaned.pop();
  let changed = true;
  while (changed && cleaned.length > 3) {
    changed = false;
    for (let index = 0; index < cleaned.length; index++) {
      const previous = cleaned[(index - 1 + cleaned.length) % cleaned.length];
      const current = cleaned[index];
      const next = cleaned[(index + 1) % cleaned.length];
      const dx = next.x - previous.x, dz = next.z - previous.z;
      const length = Math.hypot(dx, dz);
      if (length <= 1e-12) continue;
      const distance = Math.abs(dx * (current.z - previous.z) - dz * (current.x - previous.x)) / length;
      const forward = (current.x - previous.x) * (next.x - current.x) + (current.z - previous.z) * (next.z - current.z);
      if (distance <= 1e-6 && forward >= -1e-9) {
        cleaned.splice(index, 1);
        changed = true;
        break;
      }
    }
  }
  return cleaned;
}

function objLoopsFromSegments(segments, level) {
  if (!segments.length) throw new Error(`Level ${level + 1} has no mesh cross-section at its 3 m floor mid-height.`);
  const adjacency = new Map();
  segments.forEach((segment, index) => {
    for (const key of [segment.ka, segment.kb]) {
      if (!adjacency.has(key)) adjacency.set(key, []);
      adjacency.get(key).push(index);
    }
  });
  for (const [key, linked] of adjacency) {
    if (linked.length !== 2) throw new Error(`Level ${level + 1} has an open or non-manifold boundary at vertex ${key}: degree ${linked.length}, expected 2.`);
  }
  const used = new Set(), loops = [];
  for (let firstIndex = 0; firstIndex < segments.length; firstIndex++) {
    if (used.has(firstIndex)) continue;
    const first = segments[firstIndex];
    const startKey = first.ka;
    let currentKey = startKey, currentIndex = firstIndex;
    const points = [];
    for (let guard = 0; guard <= segments.length; guard++) {
      const segment = segments[currentIndex];
      if (used.has(currentIndex)) throw new Error(`Level ${level + 1} boundary traversal revisited an edge before closure.`);
      used.add(currentIndex);
      const fromA = segment.ka === currentKey;
      points.push(fromA ? segment.a : segment.b);
      currentKey = fromA ? segment.kb : segment.ka;
      if (currentKey === startKey) break;
      const next = adjacency.get(currentKey).find((index) => !used.has(index));
      if (next === undefined) throw new Error(`Level ${level + 1} boundary does not close.`);
      currentIndex = next;
      if (guard === segments.length) throw new Error(`Level ${level + 1} boundary traversal did not close.`);
    }
    if (currentKey !== startKey) throw new Error(`Level ${level + 1} boundary does not close.`);
    const simplified = objSimplifyLoop(points);
    if (simplified.length < 3) throw new Error(`Level ${level + 1} produced a degenerate boundary loop.`);
    loops.push(simplified);
  }
  return loops;
}

function parseOBJ(text, name) {
  const verts = [], faces = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("v ")) {
      const parts = line.split(/\s+/).map(Number);
      if (parts.length >= 4 && parts.slice(1, 4).every((value) => Number.isFinite(value))) verts.push([parts[1], parts[2], parts[3]]);
    } else if (line.startsWith("f ")) {
      const indices = line.split(/\s+/).slice(1).map((token) => {
        const value = Number.parseInt(token.split("/")[0], 10);
        return value < 0 ? verts.length + value : value - 1;
      });
      if (indices.length >= 3 && indices.every((index) => Number.isInteger(index) && index >= 0 && index < verts.length)) faces.push(indices);
    }
  }
  if (!verts.length) throw new Error("No vertex (v) lines found.");
  if (!faces.length) throw new Error("No valid face (f) lines found; a closed mesh is required.");

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, y, z] of verts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  const scale = Math.max(maxX - minX, maxZ - minZ, maxY - minY) > 300 ? 0.001 : 1;
  const points = verts.map(([x, y, z]) => ({ x: (x - minX) * scale, y: (y - minY) * scale, z: (z - minZ) * scale }));
  const sourceHeight = (maxY - minY) * scale;
  const levelCount = Math.round(sourceHeight / FLOOR_H);
  if (levelCount < 1 || levelCount > EXACT_POLYGON_MAX_LEVELS) {
    throw new Error(`Model height ${sourceHeight.toFixed(3)} m needs between 1 and ${EXACT_POLYGON_MAX_LEVELS} audited 3 m levels.`);
  }
  if (Math.abs(sourceHeight - levelCount * FLOOR_H) > OBJ_HEIGHT_TOLERANCE) {
    throw new Error(`Model height ${sourceHeight.toFixed(3)} m does not match ${levelCount} × ${FLOOR_H} m levels within ${OBJ_HEIGHT_TOLERANCE} m. No floors were guessed or rescaled.`);
  }
  const triangles = [];
  for (const face of faces) {
    for (let index = 1; index + 1 < face.length; index++) triangles.push([points[face[0]], points[face[index]], points[face[index + 1]]]);
  }

  const outlines = [], extractionLevels = [];
  for (let level = 0; level < levelCount; level++) {
    const sliceY = (level + 0.5) * FLOOR_H;
    const segments = objSliceSegments(triangles, sliceY);
    const loops = objLoopsFromSegments(segments, level);
    if (loops.length !== 1) {
      throw new Error(`Level ${level + 1} produced ${loops.length} disconnected boundary loops. This exact generator requires one connected footprint per level; no loops or sides were dropped.`);
    }
    const outline = validateExactPolygon({ outline: loops[0].map((point) => [point.x, point.z]) }, level);
    const sides = extractPolygonGeometricSides(outline);
    outlines.push(outline);
    extractionLevels.push({ level, sliceY, boundarySegments: segments.length, vertices: outline.points.length,
      sides: sides.length, nonOrthogonalSides: sides.filter(geometricSideIsNonOrthogonal).length, area: outline.area });
  }
  const bounds = outlines.reduce((result, outline) => ({
    minX: Math.min(result.minX, outline.bounds.minX), minZ: Math.min(result.minZ, outline.bounds.minZ),
    maxX: Math.max(result.maxX, outline.bounds.maxX), maxZ: Math.max(result.maxZ, outline.bounds.maxZ),
  }), { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity });
  return { bars: [], h: levelCount * FLOOR_H, W: bounds.maxX - bounds.minX, D: bounds.maxZ - bounds.minZ,
    source: name, fallback: false, outlines, outlineFloorHeight: FLOOR_H, exactOutlines: true,
    extraction: { method: "closed-mesh horizontal slices at 3 m floor mid-heights", scale, sourceHeight, levels: extractionLevels } };
}

// ---------------------------------------------------------------------------
// Wing-level generators, in bar-local coordinates:
// u = along the long axis (facade), or the extracted facade axis for exact
// continuous-side candidates; v = across the wing.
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
  const rowMinimum = modular ? minimumWidthFor(settings, true, 6) : 4.8;
  if (program) {
    const baseOptions = programWidthOptions(aptDepth, modular, rowMinimum, program, settings)
      .filter((option) => option.width <= uLen + 1e-9);
    let options = baseOptions;
    // Ideal-area division often collapses every rowhouse category onto the
    // minimum frontage. In that case only, retain the program favourite but
    // expose nearby grid widths with lower weights so the seed can vary the
    // number and size of houses. Supplier/exact-module sequences are untouched.
    if (!modular && baseOptions.length === 1) {
      const increment = gridSizeFor(settings);
      const centre = baseOptions[0];
      const byWidth = new Map();
      [-3, -2, -1, 0, 1, 2, 3].forEach((step) => {
        const width = Number((centre.width + step * increment).toFixed(3));
        if (width < rowMinimum - 1e-9 || width > uLen + 1e-9) return;
        const weight = centre.weight * [0.08, 0.2, 0.45, 1, 0.45, 0.2, 0.08][step + 3];
        byWidth.set(width, (byWidth.get(width) || 0) + weight);
      });
      options = [...byWidth.entries()].map(([width, weight]) => ({ width, weight })).sort((a, b) => a.width - b.width);
    }
    plotW = weightedWidthOption(options, rand)?.width ?? null;
  }
  if (!plotW) {
    const exact = exactWidthsFor(settings, modular).filter((width) => width <= uLen + 1e-9);
    const choices = modular ? (exact.length ? exact : [6, 9]) : [4.8, 5.4, 6.0];
    plotW = choices[Math.floor(rand() * choices.length)] ?? null;
  }
  if (!plotW || plotW > uLen + 1e-9) return { rects, feasible: false, maxTravel: 0, minDepth: 0 };
  const desiredCount = Math.max(1, program && !modular ? Math.round(uLen / plotW) : Math.floor(uLen / plotW));
  // Rounding a desired plot width must never create houses below the minimum.
  const count = program && !modular
    ? Math.min(desiredCount, Math.max(1, Math.floor((uLen + 1e-9) / rowMinimum)))
    : desiredCount;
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

// Concave vertices of an axis-aligned rectangular union are useful stair
// gravity points: three occupied quadrants identify an inner corner, while
// the empty quadrant is outside the footprint and cannot take an apartment.
function innerCornerGravityPoints(bars) {
  if (!Array.isArray(bars) || !bars.length || bars.some((bar) => Math.abs(Number(bar.angle) || 0) > 1e-6)) return [];
  const eps = 0.05;
  // Test the complete rectangular arrangement, not just the original bar
  // corners. T-junctions and overlapping-wing intersections can create an
  // inner corner where no input rectangle has a corner.
  const xs = [...new Set(bars.flatMap((bar) => [bar.x, bar.x + bar.w]))].sort((a, b) => a - b);
  const zs = [...new Set(bars.flatMap((bar) => [bar.z, bar.z + bar.d]))].sort((a, b) => a - b);
  const inside = (x, z) => bars.some((bar) => x > bar.x + 1e-7 && x < bar.x + bar.w - 1e-7 && z > bar.z + 1e-7 && z < bar.z + bar.d - 1e-7);
  const result = [];
  for (const x of xs) for (const z of zs) {
    const quadrants = [
      { sx: -1, sz: -1 }, { sx: 1, sz: -1 }, { sx: -1, sz: 1 }, { sx: 1, sz: 1 },
    ].map((quadrant) => ({ ...quadrant, occupied: inside(x + quadrant.sx * eps, z + quadrant.sz * eps) }));
    if (quadrants.filter((quadrant) => quadrant.occupied).length !== 3) continue;
    const missing = quadrants.find((quadrant) => !quadrant.occupied);
    result.push({ x, z, missingX: missing.sx, missingZ: missing.sz });
  }
  return result.sort((a, b) => a.x - b.x || a.z - b.z);
}

// Facade midpoints are only preferences, not pre-placed entrances. The actual
// ground entrance is still selected and audited later on the drawn plan.
function entranceGravityPoints(bars) {
  if (!Array.isArray(bars) || bars.some((bar) => Math.abs(Number(bar.angle) || 0) > 1e-6)) return [];
  const points = [];
  for (const side of extractGeometricSides(bars)) {
    for (const segment of side.segments) {
      const along = (segment.start + segment.end) / 2;
      points.push(side.axis === "x" ? { x: along, z: side.fixed } : { x: side.fixed, z: along });
    }
  }
  return points;
}

function nearestPointDistance(point, points) {
  return points.length ? Math.min(...points.map((other) => Math.hypot(point.x - other.x, point.z - other.z))) : Infinity;
}

function stairGravityPreference(point, innerCorners, entrances) {
  const innerDistance = nearestPointDistance(point, innerCorners);
  const entranceDistance = nearestPointDistance(point, entrances);
  const innerScore = Number.isFinite(innerDistance) ? STAIR_GRAVITY_WEIGHT * Math.max(0, 1 - innerDistance / 6) : 0;
  const entranceScore = Number.isFinite(entranceDistance) ? ENTRANCE_GRAVITY_WEIGHT * Math.max(0, 1 - entranceDistance / 15) : 0;
  return { innerDistance, entranceDistance, score: innerScore + entranceScore };
}

function genCorridorJoined(bars, floorsN, rand, modular, needLift, fixedAccess, endApts = true, endRand = rand, program = null, settings = {}) {
  const fullBars = bars;
  // 1. Geometry per wing.
  const wings = [];
  let feasible = true;
  for (const [bi, bar] of bars.entries()) {
    const horizontal = generationHorizontal(bar, settings);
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
      // A connector inherits the clear width of the corridor it continues,
      // rather than imposing the legacy 1.4 m constant on modular wings.
      // Collinear spines identify the through-route; length, width and index
      // provide deterministic tie-breaks for straight or ambiguous joints.
      const alongX = Math.abs(pb.x - pa.x) >= Math.abs(pb.z - pa.z);
      const collinear = [i, j].filter((index) => wings[index].horizontal === alongX);
      const ranked = (collinear.length ? collinear : [i, j]).sort((a, b) =>
        (collinear.length ? wings[b].uLen - wings[a].uLen : wings[b].corrW - wings[a].corrW) ||
        wings[b].corrW - wings[a].corrW || a - b);
      const continuedWing = ranked[0];
      connectors.push({ a: pa, b: pb, dist, w1: i, w2: j, continuedWing,
        width: wings[continuedWing].corrW, corridorWidths: [wings[i].corrW, wings[j].corrW] });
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
  linkEndZones(wings, node, edge, doorKeys, null, candKeys);
  const prototypeStairKeys = [];
  let prototypeEndStairs = { added: [], skipped: [] };
  if (settings.prototypeSides && !modular && endPlan.some((desc) => desc.prototypeSides)) {
    prototypeEndStairs = prototypeEndStairRects({ access: { endZones: endPlan }, rects: [] }, fullBars);
    for (const desc of endPlan) {
      if (!desc.prototypeSides) continue;
      for (const zone of [desc.start, desc.end]) {
        if (!zone || zone.mode !== "branch" || !zone.branchRange) continue;
        const junctionU = zone.atStart ? zone.zoneD - zone.circW / 2 : desc.uLen - zone.zoneD + zone.circW / 2;
        const deadEnds = [];
        if (zone.topology === "left" || zone.topology === "T") deadEnds.push(zone.branchRange.start);
        if (zone.topology === "right" || zone.topology === "T") deadEnds.push(zone.branchRange.end);
        for (const v of deadEnds) prototypeStairKeys.push(node(endWorld(desc, junctionU, v)));
      }
    }
  }

  // Inner corners and likely facade entrances are soft gravity points. Add
  // the nearest real graph node as a candidate so the drawn shaft remains
  // connected; the later drawn audit remains authoritative.
  const innerCorners = innerCornerGravityPoints(fullBars);
  const entrancePoints = entranceGravityPoints(fullBars);
  const innerGravityKeys = new Set(), entranceGravityKeys = new Set();
  const addGravityCandidates = (points, target) => {
    for (const point of points) {
      let bestKey = null, bestDistance = Infinity;
      for (const [key, candidate] of nodes) {
        const distance = Math.hypot(point.x - candidate.x, point.z - candidate.z);
        if (distance < bestDistance) { bestDistance = distance; bestKey = key; }
      }
      // Do not create a remote shaft merely because a facade midpoint is
      // far from the circulation graph. The drawn audit remains final.
      if (bestKey && bestDistance <= 18) { candKeys.push(bestKey); target.add(bestKey); }
    }
  };
  addGravityCandidates(innerCorners, innerGravityKeys);
  addGravityCandidates(entrancePoints, entranceGravityKeys);
  const gravityKeys = new Set([...innerGravityKeys, ...entranceGravityKeys]);
  const preferenceFor = (key) => {
    const preference = stairGravityPreference(nodes.get(key), innerCorners, entrancePoints);
    return { ...preference, score: preference.score +
      (innerGravityKeys.has(key) ? STAIR_GRAVITY_WEIGHT : 0) +
      (entranceGravityKeys.has(key) ? ENTRANCE_GRAVITY_WEIGHT : 0) };
  };

  // 4. Stair placement:
  //    a) every dead-end corridor node gets a stair (no long dead ends);
  //    b) every apartment door must reach TWO distinct connected stairs.
  //       Distance is reported, but is not a cutoff in this heuristic.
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
  const freezeStairs = fixedKeys && settings.freezeStairs;
  const continuityKeys = freezeStairs ? [...new Set([...fixedKeys, ...prototypeStairKeys])] : [];
  const candUnique = freezeStairs ? continuityKeys : [...new Set([...candKeys, ...(fixedKeys || []), ...prototypeStairKeys])];
  const doors = [...new Set(doorKeys)];
  const dists = new Map(candUnique.map((k) => [k, dijkstra(k)]));
  const deadEnds = [...nodes.keys()].filter((k) => nodes.get(k).adj.length === 1 && candUnique.includes(k));
  let selected = freezeStairs ? [...continuityKeys] : fixedKeys ? [...new Set(fixedKeys)] : [...new Set(prototypeStairKeys)];
  const deadEndCovered = (deadEnd, trial) => trial.some((key) => (dists.get(key)?.get(deadEnd) ?? Infinity) <= STAIR_W / 2 + 1e-9);
  // Protect the landing rule, not necessarily the exact dead-end node. A
  // nearby inner-corner gravity node can therefore serve the same landing.
  let deadGuard = 0;
  // Fixed lower-band shafts stay in place, but a smaller upper-band wing set
  // can expose new dead ends. Add only the stairs needed to cover them.
  while (deadEnds.some((deadEnd) => !deadEndCovered(deadEnd, selected)) && deadGuard++ < 60) {
    let bestK = null, bestScore = -Infinity;
    for (const key of candUnique) {
      if (selected.includes(key)) continue;
      const covered = deadEnds.filter((deadEnd) => !deadEndCovered(deadEnd, selected) &&
        (dists.get(key)?.get(deadEnd) ?? Infinity) <= STAIR_W / 2 + 1e-9).length;
      if (!covered) continue;
      const score = covered * 100 + preferenceFor(key).score;
      if (score > bestScore) { bestScore = score; bestK = key; }
    }
    if (!bestK) break;
    selected.push(bestK);
  }
  const coverCount = new Map(doors.map((d) => [d, 0]));
  const recount = () => {
    for (const d of doors) {
      let c = 0;
      for (const k of selected) if (routeDistanceOk(dists.get(k)?.get(d) ?? Infinity)) c++;
      coverCount.set(d, c);
    }
  };
  recount();
  let guard = 0;
  while ([...coverCount.values()].some((c) => c < 2) && guard++ < 60) {
    let bestK = null, bestScore = -Infinity;
    for (const k of candUnique) {
      if (selected.includes(k)) continue;
      let coverageScore = 0;
      for (const d of doors) {
        if (coverCount.get(d) >= 2) continue;
        if (routeDistanceOk(dists.get(k)?.get(d) ?? Infinity)) coverageScore += 2 - coverCount.get(d);
      }
      if (coverageScore <= 0) continue;
      // Coverage remains primary. Gravity points break near-ties and steer
      // the additional stair toward an inner corner or likely entrance.
      const score = coverageScore * 100 + preferenceFor(k).score;
      if (score > bestScore) { bestScore = score; bestK = k; }
    }
    if (!bestK) break;
    selected.push(bestK);
    recount();
  }
  // Move only additional, non-landing stairs toward a detected gravity node.
  // Every trial keeps two connected routes and every dead-end landing rule;
  // the later drawn audit still decides whether the shaft geometry is valid.
  const gravityRelocated = [];
  if (!fixedKeys && selected.length && gravityKeys.size) {
    const gravityTieRand = mulberry32((Number(settings.cornerSeed ?? 0) ^ 0x51ed270b) >>> 0);
    const gravityTie = new Map(candUnique.map((key) => [key, gravityTieRand()]));
    const preferenceValues = new Map(candUnique.map((key) => [key, preferenceFor(key).score]));
    const routeCovers = new Map(candUnique.map((key) => [key, doors.map((door) => routeDistanceOk(dists.get(key)?.get(door) ?? Infinity))]));
    const gravityCandidates = candUnique.filter((key) => gravityKeys.has(key));
    const protectedGravityKeys = new Set([...selected.filter((key) => deadEnds.some((deadEnd) =>
      (dists.get(key)?.get(deadEnd) ?? Infinity) <= STAIR_W / 2 + 1e-9)), ...prototypeStairKeys]);
    const graphDistance = (a, b) => Math.hypot(nodes.get(a).x - nodes.get(b).x, nodes.get(a).z - nodes.get(b).z);
    const gravityValue = (trial) => trial.reduce((sum, key) => sum + (preferenceValues.get(key) ?? 0), 0);
    for (let pass = 0; pass < 12; pass++) {
      const currentValue = gravityValue(selected);
      let bestMove = null;
      for (const from of selected) {
        if (protectedGravityKeys.has(from)) continue;
        for (const to of gravityCandidates) {
          if (to === from || selected.includes(to)) continue;
          const trial = selected.map((key) => key === from ? to : key);
          if (!deadEnds.every((deadEnd) => deadEndCovered(deadEnd, trial))) continue;
          let routesOk = true;
          for (let i = 0; i < doors.length; i++) {
            const count = coverCount.get(doors[i]) - (routeCovers.get(from)?.[i] ? 1 : 0) + (routeCovers.get(to)?.[i] ? 1 : 0);
            if (count < 2) { routesOk = false; break; }
          }
          if (!routesOk) continue;
          if (trial.some((key) => key !== to && graphDistance(to, key) < MIN_STAIR_GAP - 1e-9)) continue;
          const value = gravityValue(trial);
          const improvement = value - currentValue;
          if (improvement <= 1e-9) continue;
          const tie = gravityTie.get(to) ?? 0;
          if (!bestMove || improvement > bestMove.improvement + 1e-9 ||
            (Math.abs(improvement - bestMove.improvement) <= 1e-9 && tie < bestMove.tie)) {
            bestMove = { from, to, trial, improvement, tie };
          }
        }
      }
      if (!bestMove) break;
      selected = bestMove.trial;
      gravityRelocated.push({ from: bestMove.from, to: bestMove.to });
      recount();
    }
  }
  const cornerRemoved = [], cornerRelocated = [];
  let cornerMergeStatus = settings.cornerStairMerge ? "not-needed" : "disabled";
  let cornerSearchNodes = 0, cornerSearchCapped = false;
  if (settings.cornerStairMerge && !fixedKeys) {
    const baseline = [...selected];
    const protectedKeys = new Set([...selected.filter((key) => deadEnds.some((deadEnd) =>
      (dists.get(key)?.get(deadEnd) ?? Infinity) <= STAIR_W / 2 + 1e-9)), ...prototypeStairKeys]);
    const baselineAdditional = baseline.filter((k) => !protectedKeys.has(k)).length;
    const graphDistance = (a, b) => Math.hypot(nodes.get(a).x - nodes.get(b).x, nodes.get(a).z - nodes.get(b).z);
    const hasClosePair = (trial) => {
      for (let i = 0; i < trial.length; i++) for (let j = i + 1; j < trial.length; j++) {
        if (protectedKeys.has(trial[i]) && protectedKeys.has(trial[j])) continue;
        if (graphDistance(trial[i], trial[j]) < MIN_STAIR_GAP - 1e-9) return true;
      }
      return false;
    };
    if (hasClosePair(baseline) && baselineAdditional > 0) {
      cornerMergeStatus = "searching";
      const candidates = candUnique.filter((k) => !protectedKeys.has(k));
      const candidateIndex = new Map(candidates.map((k, index) => [k, index]));
      const mergeCompOf = new Map();
      let mergeCompId = 0;
      for (const k of nodes.keys()) {
        if (mergeCompOf.has(k)) continue;
        const queue = [k];
        mergeCompOf.set(k, mergeCompId);
        while (queue.length) {
          const u = queue.pop();
          for (const e of nodes.get(u).adj) if (!mergeCompOf.has(e.to)) { mergeCompOf.set(e.to, mergeCompId); queue.push(e.to); }
        }
        mergeCompId++;
      }
      const requiredComps = [...new Set(doors.map((d) => mergeCompOf.get(d)))];
      const covers = new Map(candidates.map((k) => [k, doors.map((d) => routeDistanceOk(dists.get(k)?.get(d) ?? Infinity))]));
      const compatible = (k, trial) => trial.every((s) => graphDistance(k, s) >= MIN_STAIR_GAP - 1e-9);
      const protectedConflict = [...protectedKeys].some((a, i, array) => array.slice(i + 1).some((b) => graphDistance(a, b) < MIN_STAIR_GAP - 1e-9));
      if (protectedConflict) {
        cornerMergeStatus = "protected-conflict";
      } else {
        const tieRand = mulberry32((Number(settings.cornerSeed ?? 0) ^ 0xc2b2ae35) >>> 0);
        const tie = new Map(candidates.map((k) => [k, tieRand()]));
        const initial = baseline.filter((k) => protectedKeys.has(k));
        const initialCover = doors.map((d) => initial.filter((k) => routeDistanceOk(dists.get(k)?.get(d) ?? Infinity)).length);
        const initialComp = Array.from({ length: mergeCompId }, () => 0);
        for (const k of initial) initialComp[mergeCompOf.get(k)]++;
        let best = null;
        const visited = new Set();
        const maxSearchNodes = 2500;
        const metrics = (trial) => {
          let maxSecond = 0, sumSecond = 0, tieSum = 0;
          for (const d of doors) {
            const routes = trial.map((k) => dists.get(k)?.get(d) ?? Infinity).sort((a, b) => a - b);
            const second = routes[1] ?? Infinity;
            maxSecond = Math.max(maxSecond, second);
            sumSecond += second;
          }
          for (const k of trial) if (!protectedKeys.has(k)) tieSum += tie.get(k) ?? 0;
          return { maxSecond, sumSecond, tieSum };
        };
        const search = (trial, coverCounts, compCounts) => {
          if (cornerSearchCapped) return;
          cornerSearchNodes++;
          if (cornerSearchNodes > maxSearchNodes) { cornerSearchCapped = true; return; }
          const additional = trial.filter((k) => !protectedKeys.has(k)).length;
          const cap = best ? best.additional : baselineAdditional;
          if (additional > cap) return;
          let lowerBound = 0;
          for (const count of coverCounts) lowerBound = Math.max(lowerBound, 2 - count);
          for (const c of requiredComps) lowerBound = Math.max(lowerBound, 2 - (compCounts[c] || 0));
          if (additional + lowerBound > cap) return;
          const key = trial.filter((k) => !protectedKeys.has(k)).map((k) => candidateIndex.get(k)).sort((a, b) => a - b).join(",");
          if (visited.has(key)) return;
          visited.add(key);
          if (lowerBound === 0) {
            const value = metrics(trial);
            const candidate = { trial: [...trial], additional, ...value };
            if (!best || candidate.additional < best.additional ||
              (candidate.additional === best.additional && candidate.maxSecond < best.maxSecond - 1e-9) ||
              (candidate.additional === best.additional && Math.abs(candidate.maxSecond - best.maxSecond) <= 1e-9 && candidate.sumSecond < best.sumSecond - 1e-9) ||
              (candidate.additional === best.additional && Math.abs(candidate.maxSecond - best.maxSecond) <= 1e-9 && Math.abs(candidate.sumSecond - best.sumSecond) <= 1e-9 && candidate.tieSum < best.tieSum - 1e-12)) best = candidate;
            return;
          }
          let requirements = [];
          for (let i = 0; i < doors.length; i++) {
            if (coverCounts[i] >= 2) continue;
            const options = candidates.filter((k) => !trial.includes(k) && covers.get(k)[i] && compatible(k, trial));
            if (!options.length) return;
            requirements.push({ options, kind: "door", index: i });
          }
          for (const c of requiredComps) {
            if ((compCounts[c] || 0) >= 2) continue;
            const options = candidates.filter((k) => !trial.includes(k) && mergeCompOf.get(k) === c && compatible(k, trial));
            if (!options.length) return;
            requirements.push({ options, kind: "comp", index: c });
          }
          requirements.sort((a, b) => a.options.length - b.options.length || a.kind.localeCompare(b.kind) || a.index - b.index);
          const requirement = requirements[0];
          if (!requirement) return;
          const scored = requirement.options.map((k) => {
            let score = 0;
            for (let i = 0; i < doors.length; i++) if (coverCounts[i] < 2 && covers.get(k)[i]) score += 2 - coverCounts[i];
            const c = mergeCompOf.get(k);
            if (requiredComps.includes(c) && (compCounts[c] || 0) < 2) score += 2 - (compCounts[c] || 0);
            return { k, score };
          });
          scored.sort((a, b) => b.score - a.score || (tie.get(a.k) ?? 0) - (tie.get(b.k) ?? 0) || candidateIndex.get(a.k) - candidateIndex.get(b.k));
          for (const { k } of scored) {
            const nextCover = coverCounts.map((count, i) => count + (covers.get(k)[i] ? 1 : 0));
            const nextComp = [...compCounts];
            nextComp[mergeCompOf.get(k)]++;
            search([...trial, k], nextCover, nextComp);
            if (cornerSearchCapped) break;
          }
        };
        search(initial, initialCover, initialComp);
        if (best) {
          selected = best.trial;
          const before = baseline.filter((k) => !protectedKeys.has(k));
          const after = selected.filter((k) => !protectedKeys.has(k));
          const removedKeys = before.filter((k) => !selected.includes(k));
          const addedKeys = after.filter((k) => !baseline.includes(k));
          cornerRemoved.push(...removedKeys);
          addedKeys.forEach((k, index) => cornerRelocated.push({ from: removedKeys[index] ?? null, to: k }));
          cornerMergeStatus = cornerSearchCapped ? "best-capped" : "optimized";
        } else {
          cornerMergeStatus = cornerSearchCapped ? "capped-no-solution" : "no-solution";
        }
      }
    }
    recount();
  }
  const cornerNetRemoved = cornerRemoved.length - cornerRelocated.length;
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
  const candidateOrder = new Map(candUnique.map((key, index) => [key, index]));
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
      const availableKeys = keys.filter((k) => !prototypeStairKeys.includes(k));
      const pool = availableKeys.filter((k) => inPersistent(nodes.get(k)));
      const useKeys = pool.length ? pool : availableKeys;
      let bestK = null, bestMax = Infinity;
      for (const k of useKeys) {
        const mx = Math.max(...compDoors.map((d) => dists.get(k)?.get(d) ?? Infinity));
        const order = candidateOrder.get(k) ?? Number.MAX_SAFE_INTEGER;
        const bestOrder = candidateOrder.get(bestK) ?? Number.MAX_SAFE_INTEGER;
        if (bestK === null || mx < bestMax - 1e-9 ||
            (Number.isFinite(mx) && Number.isFinite(bestMax) && Math.abs(mx - bestMax) <= 1e-9 && order < bestOrder)) {
          bestMax = mx; bestK = k;
        }
      }
      if (bestK) liftAt.add(bestK);
    }
  }

  // 6. Assign each stair to the nearest wing. Gravity chooses the band only
  // after previously placed shafts have had a chance to keep their 15 m
  // separation; seeded randomness breaks exact ties.
  const placedShaftCenters = [];
  const sideVariables = [], fixedShaftCenters = [];
  const shaftCenterFor = (w, u, sideA, lift = false) => {
    const bandDepth = sideA ? w.depthA : w.depthB;
    const portalD = Math.max(0, Math.min(PORTAL_D, bandDepth - BLOCK_D));
    const corrEdge = sideA ? w.depthA : w.corrV + w.corrW;
    const shaftV = sideA ? corrEdge - portalD - BLOCK_D : corrEdge + portalD;
    const totalW = lift ? STAIR_W + LOBBY_W : STAIR_W;
    const u0 = Math.max(0, Math.min(w.uLen - totalW, u - STAIR_W / 2));
    const world = mapRects(w.bar, w.horizontal, [{ u: u0, v: shaftV, wu: STAIR_W, dv: BLOCK_D, kind: "stair" }])[0];
    const drawn = ends.zones ? clipWingRects([world], w.bar)[0] || world : world;
    return { x: drawn.x + drawn.w / 2, z: drawn.z + drawn.d / 2 };
  };
  const sideForStair = (w, u, lift = false) => {
    const centerA = shaftCenterFor(w, u, true, lift), centerB = shaftCenterFor(w, u, false, lift);
    const nearestPlaced = (center) => placedShaftCenters.length ? Math.min(...placedShaftCenters.map((other) =>
      Math.hypot(center.x - other.x, center.z - other.z))) : Infinity;
    const distanceA = nearestPlaced(centerA), distanceB = nearestPlaced(centerB);
    const conflictA = distanceA < MIN_STAIR_GAP - 1e-9, conflictB = distanceB < MIN_STAIR_GAP - 1e-9;
    if (conflictA !== conflictB) return conflictA ? "B" : "A";
    if (conflictA && conflictB && Math.abs(distanceA - distanceB) > 1e-9) return distanceA > distanceB ? "A" : "B";
    const scoreA = stairGravityPreference(centerA, innerCorners, entrancePoints).score;
    const scoreB = stairGravityPreference(centerB, innerCorners, entrancePoints).score;
    if (Math.abs(scoreA - scoreB) <= 1e-9) return rand() < 0.5 ? "A" : "B";
    return scoreA > scoreB ? "A" : "B";
  };
  for (const k of selected) {
    if (prototypeStairKeys.includes(k)) continue;
    if (fixedByKey && fixedByKey.has(k)) {
      // Upper band: same wing, position and side. Never inherit an optional
      // lift after the setting has been switched off; mandatory lifts remain.
      const s = fixedByKey.get(k);
      const wing = wings[s.bar];
      wing.stairs.push({ u: s.u, side: s.side, lift: needLift && s.lift });
      const center = shaftCenterFor(wing, s.u, s.side === "A", needLift && s.lift);
      placedShaftCenters.push(center);
      fixedShaftCenters.push(center);
      continue;
    }
    const p = nodes.get(k);
    let bestW = null, bestD = Infinity;
    for (const w of wings) {
      if (!w.feasible) continue;
      const d = spineDist(w, p);
      if (d < bestD) { bestD = d; bestW = w; }
    }
    if (bestW) {
      const u = localU(bestW, p);
      const lift = liftAt.has(k);
      const side = sideForStair(bestW, u, lift);
      const entry = { u, side, lift };
      bestW.stairs.push(entry);
      const center = shaftCenterFor(bestW, u, side === "A", lift);
      placedShaftCenters.push(center);
      sideVariables.push({ w: bestW, u, entry,
        centerA: shaftCenterFor(bestW, u, true, lift), centerB: shaftCenterFor(bestW, u, false, lift) });
    }
  }
  // If gravity created a close pair, jointly reconsider the side choices.
  // This is bounded to eight variable shafts; the drawn spacing audit remains
  // authoritative for larger or otherwise unusual networks.
  if (sideVariables.length > 0 && sideVariables.length <= 8) {
    const spacingMetrics = (centers) => {
      let closePairs = 0, deficit = 0;
      for (let i = 0; i < centers.length; i++) for (let j = i + 1; j < centers.length; j++) {
        const distance = Math.hypot(centers[i].x - centers[j].x, centers[i].z - centers[j].z);
        if (distance < MIN_STAIR_GAP - 1e-9) { closePairs++; deficit += MIN_STAIR_GAP - distance; }
      }
      return { closePairs, deficit };
    };
    const currentCenters = [...fixedShaftCenters, ...sideVariables.map((variable) => variable.entry.side === "A" ? variable.centerA : variable.centerB)];
    if (spacingMetrics(currentCenters).closePairs > 0) {
      const sideTieRand = mulberry32((Number(settings.cornerSeed ?? 0) ^ 0x68bc21eb) >>> 0);
      const sideTies = sideVariables.map(() => [sideTieRand(), sideTieRand()]);
      let best = null;
      const combinationCount = 2 ** sideVariables.length;
      for (let mask = 0; mask < combinationCount; mask++) {
        const centers = [...fixedShaftCenters];
        let gravity = 0, tie = 0;
        sideVariables.forEach((variable, index) => {
          const sideA = (mask & (1 << index)) === 0;
          const center = sideA ? variable.centerA : variable.centerB;
          centers.push(center);
          gravity += stairGravityPreference(center, innerCorners, entrancePoints).score;
          tie += sideTies[index][sideA ? 0 : 1];
        });
        const spacing = spacingMetrics(centers);
        const candidate = { mask, gravity, tie, ...spacing };
        if (!best || candidate.closePairs < best.closePairs ||
          (candidate.closePairs === best.closePairs && candidate.deficit < best.deficit - 1e-9) ||
          (candidate.closePairs === best.closePairs && Math.abs(candidate.deficit - best.deficit) <= 1e-9 && candidate.gravity > best.gravity + 1e-9) ||
          (candidate.closePairs === best.closePairs && Math.abs(candidate.deficit - best.deficit) <= 1e-9 && Math.abs(candidate.gravity - best.gravity) <= 1e-9 && candidate.tie < best.tie - 1e-12)) best = candidate;
      }
      if (best) sideVariables.forEach((variable, index) => { variable.entry.side = (best.mask & (1 << index)) === 0 ? "A" : "B"; });
    }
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
      const halfWidth = connector.width / 2;
      if (connector.w1 === wi) { const u = localU(w, connector.a); blocks.push([u - halfWidth, u + halfWidth]); }
      if (connector.w2 === wi) { const u = localU(w, connector.b); blocks.push([u - halfWidth, u + halfWidth]); }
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
    const halfWidth = c.width / 2;
    return { x: x0 - halfWidth, z: z0 - halfWidth, w: x1 - x0 + c.width, d: z1 - z0 + c.width,
      kind: "corridor", connectorWidth: c.width, continuedWing: c.continuedWing };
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
  if (prototypeStairKeys.length) {
    const accessKinds = ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"];
    const drawable = prototypeEndStairs.added.filter((rect) => !rects.some((other) => accessKinds.includes(other.kind) && overlapBox(rect, other).area > 0.05));
    rects = rects.concat(drawable.map((rect) => ({ ...rect, label: rect.kind === "stair" ? "S-proto" : "P-proto" })));
  }
  minDepth = Math.min(minDepth, ends.minDepth);
  let removed = 0;
  rects = rects.map((r) => {
    if (r.kind !== "apt") return r;
    if (!hasWindow(r, fullBars)) { removed++; return { ...r, kind: "residual", label: "no window" }; }
    return r;
  });
  const apts = rects.filter((r) => r.kind === "apt").length;
  const endEscapeOk = !ends.zones || (routeDistanceOk(maxTravel) && routeDistanceOk(maxTravel2) && ends.deadEndOk);
  feasible = feasible && apts > 0 && endEscapeOk;

  const checks = [
    { label: "Escape travel (reported; no maximum)", ok: routeDistanceOk(maxTravel), detail: `longest ${maxTravel === Infinity ? "n/a" : maxTravel.toFixed(1)} m` },
    { label: "Second escape direction (connected; no distance cap)", ok: routeDistanceOk(maxTravel2), detail: maxTravel2 === Infinity ? "not everywhere" : `2nd stair ${maxTravel2.toFixed(1)} m` },
    { label: "Planned corridor ends with stairs", ok: deadEnds.every((deadEnd) => deadEndCovered(deadEnd, selected)), detail: `${deadEnds.length} corridor end${deadEnds.length === 1 ? "" : "s"}, each with a landing stair within ${STAIR_W / 2} m` },
    { label: "Inner-corner and entrance stair gravity", info: true, ok: true, detail: `${innerCorners.length} inner corner${innerCorners.length === 1 ? "" : "s"} · ${entrancePoints.length} facade preference point${entrancePoints.length === 1 ? "" : "s"} · ${selected.filter((k) => gravityKeys.has(k)).length} gravity-node stair${selected.filter((k) => gravityKeys.has(k)).length === 1 ? "" : "s"} · ${gravityRelocated.length} graph-checked relocation${gravityRelocated.length === 1 ? "" : "s"}` },
    ...(cornerNetRemoved > 0 || cornerRelocated.length ? [{ label: "Corner stair optimization", info: true, ok: true, detail: `${cornerNetRemoved} fewer, ${cornerRelocated.length} repositioned after two-route coverage and spacing checks` }] : []),
    { label: needLift ? (settings.liftRequired ? "Lift present (top floor > 10 m)" : "Lift present (optional setting)") : "Lift not required (≤ 10 m)", ok: true,
      detail: needLift ? "one 3×3 lift behind its entrance portal per circulation" : `optional lift off · top floor ${round1((floorsN - 1) * FLOOR_H)} m` },
    { label: `Corridor width ${MIN_CORR}–4 m`, ok: Number.isFinite(minCommW) && minCommW >= MIN_CORR - 1e-9 && minCommW <= 4 + 1e-9,
      detail: Number.isFinite(minCommW) ? `${round1(minCommW)} m` : "no feasible corridor" },
    { label: "Connectors continue the adjacent corridor width", ok: connectors.every((connector) =>
        Math.abs(connector.width - wings[connector.continuedWing].corrW) <= 1e-9 && connector.width >= MIN_CORR - 1e-9 && connector.width <= 4 + 1e-9),
      detail: connectors.length ? connectors.map((connector) => `wing ${connector.continuedWing + 1}: ${round1(connector.width)} m`).join(" · ") : "no separate connector required" },
    { label: `Apartment depth ≥ ${depthNormFor(settings, modular, 5)} m${modular ? " (allowed depths)" : ""}`, ok: Number.isFinite(minDepth) && minDepth >= (depthNormFor(settings, modular, 5)) - 1e-9,
      detail: Number.isFinite(minDepth) ? `${round1(minDepth)} m` : "no feasible apartment band" },
    ...(exactModuleMode(settings, modular) ? [{ label: "Opposite module sides align across the corridor", ok: moduleGridOk && moduleGridWings > 0,
      detail: `${moduleAlignmentPairs} facing pair${moduleAlignmentPairs === 1 ? "" : "s"} aligned · ${moduleGridWings} wing${moduleGridWings === 1 ? "" : "s"} · ${moduleGridSides.size} apartment band${moduleGridSides.size === 1 ? "" : "s"}` }] : []),
    ...(exactModuleMode(settings, modular) || recoveredPortalArea > 0 ? [{ label: "Module fitting and leftover recovery", info: true, ok: true,
      detail: `${extendedPortals} entrance portal${extendedPortals === 1 ? "" : "s"} enlarged · ${round1(recoveredPortalArea)} m² slivers reused · ${round1(residualArea)} m² leftover remains` }] : []),
    { label: "Daylight: ≥1 edge 100% exterior on every apartment", ok: true, detail: removed ? `${removed} unit${removed === 1 ? "" : "s"} without a fully exterior side → structure` : "all units have a fully exterior side" },
  ];
  if (ends.zones) checks.splice(checks.length - 1, 0,
    { label: "Short-side escape routes", ok: endEscapeOk, detail: `${ends.direct} direct · ${ends.branch} transverse · ${endUnitsAdded} end units` },
    { label: `End branch length ≤ ${DEAD_END} m`, ok: ends.deadEndOk, detail: `longest ${round1(ends.maxDeadEnd)} m · drawn dead-end rule also applies` });
  const note = `${bars.length > 1 ? `Joined corridor network across ${bars.length} wings` : "Double-loaded corridor"} · ${selected.length} stair${selected.length === 1 ? "" : "s"} (incl. every corridor end), offset to one side so the other band continues. Stairs and lifts sit behind entrance portals connected to the corridor, recessed toward the facade. Two connected escape directions are required; travel distance is reported without a maximum. Inner-corner and likely-entrance gravity points guide stair placement.${accessRemoved ? ` ${accessRemoved} unit(s) lost to corridor branches.` : ""}${ends.zones ? ` Short-side apartments: ${ends.direct} direct end${ends.direct === 1 ? "" : "s"}, ${ends.branch} transverse branch${ends.branch === 1 ? "" : "es"}, ${endUnitsAdded} units.` : ""}${cornerNetRemoved > 0 || cornerRelocated.length ? ` Corner optimization selected ${cornerNetRemoved} fewer and repositioned ${cornerRelocated.length} second-escape stair${cornerRelocated.length === 1 ? "" : "s"} after preserving two-route coverage.` : ""}`;
  const access = { kind: "corridor", stairs: [], moduleDepths: wings.map((w, wi) => ({ bar: wi, depth: w.depthA, ...(w.moduleGrid ? { modules: w.moduleGrid } : {}) })) };
  if (endApts || ends.zones) access.endZones = endPlan;
  wings.forEach((w, wi) => w.stairs.forEach((s) => access.stairs.push({ bar: wi, u: s.u, side: s.side, lift: s.lift })));
  return { typology: "corridor", label: TYPE_LABEL.corridor, nFloors: maxFloors(bars, floorsN), rects, feasible, maxTravel, checks, note, access,
    corridorConnectors: connectors.map((connector) => ({ w1: connector.w1, w2: connector.w2, continuedWing: connector.continuedWing,
      width: connector.width, corridorWidths: connector.corridorWidths, distance: connector.dist })),
    stairPlacement: { innerCorners, entrancePoints, gravityNodeCount: gravityKeys.size,
      innerGravityNodes: innerGravityKeys.size, entranceGravityNodes: entranceGravityKeys.size,
      selectedGravityNodes: selected.filter((k) => gravityKeys.has(k)).length,
      selectedInnerGravityNodes: selected.filter((k) => innerGravityKeys.has(k)).length,
      selectedEntranceGravityNodes: selected.filter((k) => entranceGravityKeys.has(k)).length,
      gravityRelocations: gravityRelocated }, 
    ...(settings.cornerStairMerge ? { cornerMerge: { enabled: true, status: cornerMergeStatus, netRemoved: cornerNetRemoved, removedKeys: cornerRemoved, relocated: cornerRelocated, searchNodes: cornerSearchNodes, capped: cornerSearchCapped } } : {}), ...(ends.zones ? { endStats: { ...ends, added: endUnitsAdded } } : {}) };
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
    const horizontal = generationHorizontal(bar, settings);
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
    { label: "Single escape route (reported; no maximum)", ok: routeDistanceOk(maxTravel), detail: `longest ${maxTravel === Infinity ? "n/a" : maxTravel.toFixed(1)} m to the one stair` },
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
    ...(exactModuleMode(settings, modular) ? [{ label: "Module fitting and leftover recovery", info: true, ok: true,
      detail: `shared exact-module sequence · ${round1(residualArea)} m² leftover remains where whole modules do not fit` }] : []),
    { label: "Daylight: ≥1 edge 100% exterior on every apartment", ok: true, detail: removed ? `${removed} unit${removed === 1 ? "" : "s"} without a fully exterior side → structure` : "all units have a fully exterior side" },
  ];
  const note = `Portiekontsluiting: each wing is a separate circulation with one central 3×3 m stair and no lift. A single escape stair is only permitted within the Bbl portiek limits (art. 4.69-4.73): ${variantAOk ? "variant A passes" : "variant A fails"}, ${variantBOk ? "variant B passes" : "variant B fails"}. The general dead-end heuristic is excepted for portiek; single-route connection and eligibility remain enforced, while distance is reported without a maximum.`;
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
// escape coverage (a connected route along the gallery network) still holds.
function genGalleryJoined(bars, floorsN, rand, modular, needLift, fixedAccess, endApts = true, endRand = rand, program = null, settings = {}) {
  const fullBars = bars;
  // Pass 1: geometry and gallery side per wing.
  const wings = bars.map((bar, bi) => {
    const horizontal = generationHorizontal(bar, settings);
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
  const innerCorners = innerCornerGravityPoints(fullBars);
  const entrancePoints = entranceGravityPoints(fullBars);
  const innerGravityKeys = new Set(), entranceGravityKeys = new Set();
  const gravityKeys = new Set(), gravityRelocated = [];
  const selectedGravityKeys = new Set(), selectedInnerGravityKeys = new Set(), selectedEntranceGravityKeys = new Set();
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
      if (!w.fixedW && w.uLen >= STAIR_W) {
        const addGravityCandidates = (points, kind) => {
          for (const point of points) {
            const projectedU = localU(w, point);
            const projected = w.toWorld(projectedU, w.vC);
            if (Math.hypot(point.x - projected.x, point.z - projected.z) > 18) continue;
            const uC = Math.max(STAIR_W / 2, Math.min(w.uLen - STAIR_W / 2, projectedU));
            const existing = w.cand.find((cand) => Math.abs(cand.uC - uC) < 0.05);
            if (existing) {
              existing.gravity = !existing.gravity ? kind : existing.gravity === kind ? kind : "both";
              continue;
            }
            const x = uC - STAIR_W / 2;
            w.cand.push({ x, uC, p: w.toWorld(uC, w.vC), center: w.toWorld(uC, vB), gravity: kind });
          }
        };
        addGravityCandidates(innerCorners, "inner");
        addGravityCandidates(entrancePoints, "entrance");
      }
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
    members.forEach((w) => w.cand.forEach((cand) => {
      const key = node(cand.p);
      centerOf.set(key, cand.center);
      if (cand.gravity === "inner" || cand.gravity === "both") { innerGravityKeys.add(key); gravityKeys.add(key); }
      if (cand.gravity === "entrance" || cand.gravity === "both") { entranceGravityKeys.add(key); gravityKeys.add(key); }
    }));
    const pairDist = (a, b) => Math.hypot(centerOf.get(a).x - centerOf.get(b).x, centerOf.get(a).z - centerOf.get(b).z);
    const doors = [...new Set(doorKeys)];
    const dists = new Map(candKeys.map((k) => [k, dijkstra(k)]));
    const circSet = new Set(circulationKeys);
    const deadEndKeys = [...circSet].filter((k) => nodes.get(k) &&
      nodes.get(k).adj.filter((e) => circSet.has(e.to)).length <= 1);
    const deadDist = (sel, d) => Math.min(...sel.map((k) => dists.get(k)?.get(d) ?? Infinity));
    const deadEndsCovered = (sel) => deadEndKeys.every((d) => deadDist(sel, d) <= STAIR_W / 2 + 1e-9);
    const covers = (sel) => doors.every((d) => sel.some((k) => routeDistanceOk(dists.get(k)?.get(d) ?? Infinity))) && deadEndsCovered(sel);
    let selected = fixedAccess ? [...candKeys] : [];
    const preferenceOf = (key) => {
      const preference = stairGravityPreference(centerOf.get(key) || nodes.get(key), innerCorners, entrancePoints);
      return preference.score + (innerGravityKeys.has(key) ? STAIR_GRAVITY_WEIGHT : 0) +
        (entranceGravityKeys.has(key) ? ENTRANCE_GRAVITY_WEIGHT : 0);
    };
    const tieRand = mulberry32((Number(settings.cornerSeed ?? 0) ^ 0x27d4eb2d ^ Math.imul(c + 1, 0x9e3779b9)) >>> 0);
    const tie = new Map(candKeys.map((key) => [key, tieRand()]));
    const betterScore = (key, score, bestKey, bestScore) => score > bestScore + 1e-9 ||
      (Math.abs(score - bestScore) <= 1e-9 && bestKey !== null && (tie.get(key) ?? 0) < (tie.get(bestKey) ?? 0));
    if (!fixedAccess) {
      // Build a small compliant set instead of starting with every candidate.
      // Dead-end landings and connected door coverage remain primary; gravity
      // only breaks near-ties and guides optional relocations.
      const deadCoveredBy = (sel, deadEnd) => deadDist(sel, deadEnd) <= STAIR_W / 2 + 1e-9;
      let deadGuard = 0;
      while (deadEndKeys.some((deadEnd) => !deadCoveredBy(selected, deadEnd)) && deadGuard++ < 60) {
        let bestKey = null, bestScore = -Infinity;
        for (const key of candKeys) {
          if (selected.includes(key)) continue;
          const trial = [...selected, key];
          const covered = deadEndKeys.filter((deadEnd) => !deadCoveredBy(selected, deadEnd) && deadCoveredBy(trial, deadEnd)).length;
          if (!covered) continue;
          const score = covered * 100 + preferenceOf(key);
          if (bestKey === null || betterScore(key, score, bestKey, bestScore)) { bestKey = key; bestScore = score; }
        }
        if (bestKey === null) break;
        selected.push(bestKey);
      }
      const doorCoveredBy = (sel, door) => sel.some((key) => routeDistanceOk(dists.get(key)?.get(door) ?? Infinity));
      let doorGuard = 0;
      while (doors.some((door) => !doorCoveredBy(selected, door)) && doorGuard++ < 60) {
        let bestKey = null, bestScore = -Infinity;
        for (const key of candKeys) {
          if (selected.includes(key)) continue;
          const covered = doors.filter((door) => !doorCoveredBy(selected, door) && doorCoveredBy([key], door)).length;
          if (!covered) continue;
          const score = covered * 100 + preferenceOf(key);
          if (bestKey === null || betterScore(key, score, bestKey, bestScore)) { bestKey = key; bestScore = score; }
        }
        if (bestKey === null) break;
        selected.push(bestKey);
      }
      if (!selected.length && candKeys.length) {
        selected.push([...candKeys].sort((a, b) => preferenceOf(b) - preferenceOf(a) || (tie.get(a) ?? 0) - (tie.get(b) ?? 0))[0]);
      }
      // Remove redundant stairs, lowest gravity preference first, whenever
      // the complete connected coverage and dead-end rules still hold.
      const pruneOrder = [...selected].sort((a, b) => preferenceOf(a) - preferenceOf(b) || (tie.get(a) ?? 0) - (tie.get(b) ?? 0));
      for (const key of pruneOrder) {
        if (!selected.includes(key)) continue;
        const trial = selected.filter((candidate) => candidate !== key);
        if (trial.length && covers(trial)) { selected = trial; deduped++; }
      }
      // Relocate only non-landing stairs toward inner-corner/entrance nodes.
      const protectedKeys = new Set(selected.filter((key) => deadEndKeys.some((deadEnd) => deadCoveredBy([key], deadEnd))));
      const gravityCandidates = candKeys.filter((key) => gravityKeys.has(key));
      for (let pass = 0; pass < 8; pass++) {
        const currentValue = selected.reduce((sum, key) => sum + preferenceOf(key), 0);
        let bestMove = null;
        for (const from of selected) {
          if (protectedKeys.has(from)) continue;
          for (const to of gravityCandidates) {
            if (to === from || selected.includes(to)) continue;
            const trial = selected.map((key) => key === from ? to : key);
            if (!covers(trial)) continue;
            if (trial.some((key) => key !== to && pairDist(to, key) < MIN_STAIR_GAP - 1e-9)) continue;
            const value = trial.reduce((sum, key) => sum + preferenceOf(key), 0);
            const improvement = value - currentValue;
            if (improvement <= 1e-9) continue;
            if (!bestMove || improvement > bestMove.improvement + 1e-9 ||
              (Math.abs(improvement - bestMove.improvement) <= 1e-9 && (tie.get(to) ?? 0) < bestMove.tie)) {
              bestMove = { from, to, trial, improvement, tie: tie.get(to) ?? 0 };
            }
          }
        }
        if (!bestMove) break;
        selected = bestMove.trial;
        gravityRelocated.push({ from: bestMove.from, to: bestMove.to });
      }
      // Final physical-spacing dedup, retaining the higher-preference member
      // where coverage permits. The drawn audit remains authoritative.
      const keepPairs = new Set();
      for (;;) {
        let pair = null, bestDist = Infinity;
        for (let i = 0; i < selected.length; i++) for (let j = i + 1; j < selected.length; j++) {
          const a = selected[i], b = selected[j];
          const pk = a < b ? `${a}|${b}` : `${b}|${a}`;
          if (keepPairs.has(pk)) continue;
          const distance = pairDist(a, b);
          if (distance < MIN_STAIR_GAP - 1e-9 && distance < bestDist) { bestDist = distance; pair = [a, b, pk]; }
        }
        if (!pair) break;
        const [a, b, pk] = pair;
        let removed = false;
        for (const candidate of [a, b].sort((x, y) => preferenceOf(x) - preferenceOf(y))) {
          const trial = selected.filter((key) => key !== candidate);
          if (trial.length && covers(trial)) { selected = trial; removed = true; deduped++; break; }
        }
        if (!removed) keepPairs.add(pk);
      }
    }
    selected.filter((key) => gravityKeys.has(key)).forEach((key) => selectedGravityKeys.add(key));
    selected.filter((key) => innerGravityKeys.has(key)).forEach((key) => selectedInnerGravityKeys.add(key));
    selected.filter((key) => entranceGravityKeys.has(key)).forEach((key) => selectedEntranceGravityKeys.add(key));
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
  const escapeOk = routeDistanceOk(maxTravel) && galleryDeadEndsOk;
  const endEscapeOk = escapeOk && (!ends.zones || ends.deadEndOk);
  feasible = feasible && apts > 0 && !liftMissing && endEscapeOk;

  const checks = [
    { label: "Escape travel (reported; no maximum)", ok: routeDistanceOk(maxTravel), detail: `longest ${maxTravel === Infinity ? "n/a" : maxTravel.toFixed(1)} m to a stair` },
    { label: "Planned gallery ends with landing stairs", ok: galleryDeadEndsOk,
      detail: `${deadEndWithStair}/${deadEndTotal} circulation dead ends with a stair; end stairs are protected during merging` },
    { label: "Inner-corner and entrance stair gravity", info: true, ok: true,
      detail: `${innerCorners.length} inner corners · ${entrancePoints.length} facade preference points · ${selectedGravityKeys.size} selected gravity-node stairs · ${gravityRelocated.length} graph-checked relocations` },
    { label: `Stair spacing ≥ ${MIN_STAIR_GAP} m within a connected system`, ok: stairTotal <= 1 || minPairDist >= MIN_STAIR_GAP - 1e-9, detail: stairTotal <= 1 ? `${stairTotal} stair${stairTotal === 1 ? "" : "s"}` : `closest pair ${round1(minPairDist)} m · ${stairTotal} stairs${deduped ? ` · ${deduped} merged` : ""}` },
    needLift
      ? { label: settings.liftRequired ? "Lift present (top floor > 10 m)" : "Lift present (optional setting)", ok: !liftMissing && liftsPlaced === systemsNeeding, detail: `${liftsPlaced} lift behind an entrance portal for ${systemsNeeding} connected gallery system${systemsNeeding === 1 ? "" : "s"}` }
      : { label: "Lift not required (≤ 10 m)", ok: true, detail: `optional lift off · top floor ${round1((floorsN - 1) * FLOOR_H)} m` },
    { label: `Gallery width ${MIN_GAL}–3.6 m`, ok: Number.isFinite(minGalW) && minGalW >= MIN_GAL - 1e-9 && minGalW <= 3.6 + 1e-9,
      detail: Number.isFinite(minGalW) ? `${round1(minGalW)} m (open air)` : "no feasible gallery" },
    { label: `Apartment depth ≥ ${depthNormFor(settings, modular, 7)} m${modular ? " (allowed depths)" : ""}`, ok: Number.isFinite(minDepth) && minDepth >= (depthNormFor(settings, modular, 7)) - 1e-9,
      detail: Number.isFinite(minDepth) ? `${round1(minDepth)} m` : "no feasible apartment band" },
    ...(exactModuleMode(settings, modular) || recoveredPortalArea > 0 ? [{ label: "Module fitting and leftover recovery", info: true, ok: true,
      detail: `${extendedPortals} entrance portal${extendedPortals === 1 ? "" : "s"} enlarged · ${round1(recoveredPortalArea)} m² slivers reused · ${round1(residualArea)} m² leftover remains` }] : []),
    { label: "Daylight: ≥1 edge 100% exterior on every apartment", ok: true, detail: removed ? `${removed} unit${removed === 1 ? "" : "s"} without a fully exterior side → structure` : "all units have a fully exterior side" },
  ];
  if (ends.zones) checks.splice(checks.length - 1, 0,
    { label: "Short-side escape routes", ok: endEscapeOk, detail: `${ends.direct} direct · ${ends.branch} transverse · ${endUnitsAdded} end units` },
    { label: `End branch length ≤ ${DEAD_END} m`, ok: ends.deadEndOk, detail: `longest ${round1(ends.maxDeadEnd)} m · drawn dead-end rule also applies` });
  const note = `Single-loaded open gallery per wing. Touching wings form one connected gallery system ${needLift ? "and share one 3×3 m lift behind its entrance portal" : "without a lift"}. Stairs and lifts are recessed behind portals connected to the gallery, toward the facade. A minimal connected stair set is pruned and guided by inner-corner/entrance gravity preferences; stairs closer than ${MIN_STAIR_GAP} m within a system are merged only where escape coverage and every dead-end landing stair are preserved${deduped ? ` (${deduped} merged here)` : ""}. Travel is reported without a maximum.${accessRemoved ? ` ${accessRemoved} unit(s) lost to the lift portal block.` : ""}${ends.zones ? ` Short-side apartments: ${ends.direct} direct end${ends.direct === 1 ? "" : "s"}, ${ends.branch} transverse branch${ends.branch === 1 ? "" : "es"}, ${endUnitsAdded} units.` : ""}`;
  const access = { kind: "gallery", wings: wings.map((w, i) => ({
    bar: i, flip: w.res.flip, stairUs: w.res.stairs.map((s) => s.u), liftU: liftByWing.get(i) ?? null, depth: w.aptDepth,
    ...((endApts || ends.zones) ? { endZone: endPlan[i] } : {}),
  })) };
  return { typology: "gallery", label: TYPE_LABEL.gallery, nFloors: maxFloors(bars, floorsN), rects, feasible, maxTravel, checks, note, access,
    stairPlacement: { innerCorners, entrancePoints, gravityNodeCount: gravityKeys.size,
      innerGravityNodes: innerGravityKeys.size, entranceGravityNodes: entranceGravityKeys.size,
      selectedGravityNodes: selectedGravityKeys.size, selectedInnerGravityNodes: selectedInnerGravityKeys.size,
      selectedEntranceGravityNodes: selectedEntranceGravityKeys.size, gravityRelocations: gravityRelocated },
    ...(ends.zones ? { endStats: { ...ends, added: endUnitsAdded } } : {}) };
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
    // Preserve the bar-local module coordinates as metadata only. Rectangular
    // geometry and scoring are unchanged; joined exact-outline audits use these
    // coordinates to rerun opposite-band and grid-cut checks after transformation.
    const moduleAuditMeta = r.kind === "apt" && r.fac && Number.isFinite(r.u) ? { fac: r.fac, u: r.u, wu: r.wu, dv: r.dv } : {};
    return horizontal
      ? { x: bar.x + r.u, z: bar.z + r.v, w: r.wu, d: r.dv, kind: r.kind, label: r.label, overlay: r.overlay, facade, side: r.side, end: r.end, ...moduleMeta, ...moduleAuditMeta }
      : { x: bar.x + r.v, z: bar.z + r.u, w: r.dv, d: r.wu, kind: r.kind, label: r.label, overlay: r.overlay, facade, side: r.side, end: r.end, ...moduleMeta, ...moduleAuditMeta };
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

function entranceAxisRange(rect, alongX) {
  return alongX ? [rect.z, rect.z + rect.d] : [rect.x, rect.x + rect.w];
}

function entranceModuleCuts(apartments, alongX, seg0, seg1) {
  const cuts = [];
  for (const apartment of apartments) {
    const [r0, r1] = entranceAxisRange(apartment, alongX);
    const widths = apartment.moduleWidths;
    if (!Array.isArray(widths) || !widths.length || Math.abs(sumDimensions(widths) - (r1 - r0)) > 0.051) continue;
    let cursor = r0;
    cuts.push(cursor);
    widths.forEach((width) => { cursor += width; cuts.push(cursor); });
  }
  return [...new Set(cuts.filter((cut) => cut >= seg0 - 0.051 && cut <= seg1 + 0.051)
    .map((cut) => Number(Math.max(seg0, Math.min(seg1, cut)).toFixed(6))))].sort((a, b) => a - b);
}

// Entrance widths and both facade cuts follow the same active increment as
// the apartments. Exact supplier mode uses real drawn module boundaries when
// available, so a recovered fragment never contains half a module.
function entrancePlacements({ widths, centersForWidth, seg0, seg1, origin, stripApartments, alongX, minWidth, settings }) {
  const modular = settings.modular === true;
  const exact = exactModuleMode(settings, modular);
  const required = exact || modular || settings.snapGrid !== false;
  const mode = exact ? "supplier-modules" : modular ? "module-grid" : required ? "planning-grid" : "unsnapped";
  const cleanWidths = [...new Set(widths.filter((width) => width >= minWidth - 1e-9 && width <= seg1 - seg0 + 1e-9)
    .map((width) => Number(width.toFixed(6))))];
  if (!required) {
    return cleanWidths.flatMap((width) => centersForWidth(width).map((center) =>
      ({ width, center: Number(center.toFixed(6)), snapRequired: false, snapOk: true, snapMode: mode })));
  }

  const placements = [];
  if (exact) {
    const cuts = entranceModuleCuts(stripApartments, alongX, seg0, seg1);
    const allowed = normalizedDimensions(settings.allowedWidths);
    const smallestModule = allowed.length ? Math.min(...allowed) : MOD_W;
    const maxWidth = Math.min(seg1 - seg0, Math.max(GROUND_ENTRY_D, smallestModule));
    for (let i = 0; i < cuts.length; i++) for (let j = i + 1; j < cuts.length; j++) {
      const width = Number((cuts[j] - cuts[i]).toFixed(6));
      if (width < minWidth - 1e-9 || width > maxWidth + 1e-9) continue;
      placements.push({ width, center: Number(((cuts[i] + cuts[j]) / 2).toFixed(6)), snapRequired: true, snapOk: true, snapMode: mode });
    }
  }

  if (!placements.length) {
    const allowed = normalizedDimensions(settings.allowedWidths);
    const increment = exact ? (allowed.length ? Math.min(...allowed) : MOD_W) : modular ? MOD_W : gridSizeFor(settings);
    const minimum = Math.ceil((minWidth - 1e-9) / increment) * increment;
    const segLen = seg1 - seg0;
    const maximum = Math.min(segLen, Math.max(GROUND_ENTRY_D, minimum));
    const snappedWidths = [...new Set([...cleanWidths, minimum, maximum, Math.floor(segLen / increment + 1e-9) * increment]
      .map((width) => Math.round(width / increment) * increment)
      .filter((width) => width >= minWidth - 1e-9 && width <= maximum + 1e-9 && width <= segLen + 1e-9)
      .map((width) => Number(width.toFixed(6))))];
    for (const width of snappedWidths) {
      const minStart = seg0, maxStart = seg1 - width;
      const firstK = Math.ceil((minStart - origin) / increment - 1e-9);
      const lastK = Math.floor((maxStart - origin) / increment + 1e-9);
      if (lastK < firstK) continue;
      for (const rawCenter of centersForWidth(width)) {
        const desiredK = Math.round((rawCenter - width / 2 - origin) / increment);
        const k = Math.max(firstK, Math.min(lastK, desiredK));
        const start = origin + k * increment;
        placements.push({ width, center: Number((start + width / 2).toFixed(6)), snapRequired: true, snapOk: true, snapMode: mode });
      }
    }
  }
  const unique = new Map();
  placements.forEach((placement) => unique.set(`${placement.width.toFixed(6)}:${placement.center.toFixed(6)}`, placement));
  return [...unique.values()];
}

function entrancePieceModuleWidths(apartment, piece, alongX) {
  const widths = apartment.moduleWidths;
  if (!Array.isArray(widths) || !widths.length) return null;
  const [r0] = entranceAxisRange(apartment, alongX);
  const [p0, p1] = entranceAxisRange(piece, alongX);
  let cursor = r0;
  const selected = [];
  for (const width of widths) {
    const end = cursor + width;
    const overlap = Math.min(end, p1) - Math.max(cursor, p0);
    if (overlap > 0.051) {
      if (Math.abs(overlap - width) > 0.051) return null;
      selected.push(width);
    }
    cursor = end;
  }
  return selected.length && Math.abs(sumDimensions(selected) - (p1 - p0)) <= 0.051 ? selected : null;
}

// Subtract an entrance but return every still-valid side fragment to the
// apartment stock. Fragments must keep their depth, exterior window, door
// width and, in supplier mode, complete original modules.
function recoverGroundEntranceApartment(apartment, entrance, circulation, bars, typology, settings, alongX) {
  const modular = settings.modular === true;
  const exact = exactModuleMode(settings, modular);
  const requiredWidth = accessWidthForType(typology);
  const requiredDepth = depthNormFor(settings, modular, 5);
  return subtractRect(apartment, entrance).map((piece) => {
    const [p0, p1] = entranceAxisRange(piece, alongX);
    const frontage = p1 - p0;
    const pieceDepth = alongX ? piece.w : piece.d;
    const moduleWidths = exact ? entrancePieceModuleWidths(apartment, piece, alongX) : null;
    const viable = frontage >= Math.max(3, requiredWidth) - 1e-9 && pieceDepth >= requiredDepth - 1e-9 &&
      (sharedEdgeMid(piece, circulation)?.length || 0) >= requiredWidth - 1e-9 && hasWindow(piece, bars) && (!exact || moduleWidths);
    if (!viable) return { ...piece, kind: "residual", label: "ground entrance" };
    return { ...piece, kind: "apt", label: "", recoveredFromEntrance: true,
      ...(exact ? { moduleWidths, moduleCount: moduleWidths.length } : {}) };
  });
}

function groundEntranceRecovery(rects, entrance, circulation, bars, typology, settings, alongX) {
  let recoveredArea = 0, leftoverArea = 0, recoveredApartments = 0;
  for (const apartment of rects.filter((rect) => rect.kind === "apt" && !rect.overlay && overlapBox(rect, entrance).area > 1e-9)) {
    const pieces = recoverGroundEntranceApartment(apartment, entrance, circulation, bars, typology, settings, alongX);
    recoveredArea += pieces.filter((piece) => piece.kind === "apt").reduce((sum, piece) => sum + area(piece), 0);
    leftoverArea += pieces.filter((piece) => piece.kind === "residual").reduce((sum, piece) => sum + area(piece), 0);
    recoveredApartments += pieces.filter((piece) => piece.kind === "apt").length;
  }
  return { recoveredArea, leftoverArea, recoveredApartments };
}

// Place one ground-floor entrance per connected circulation system. Candidates
// sit wholly in the strip between the facade and circulation, never inside the
// corridor, gallery or core. Only candidates affecting at most one apartment,
// with a wide enough connection and a nearest associated stair within 15 m,
// are eligible. Widths and facade cuts follow the active grid/modules; valid
// leftover fragments return to the apartment stock. Remaining candidates
// balance centrality, stair proximity and leftover recovery.
function makeGroundEntrance(rects, bars, typology, settings = {}) {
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
        const rawWidths = [Math.min(GROUND_ENTRY_D, segLen), Math.min(1.8, segLen), Math.min(entranceMinWidth, segLen)];
        const placements = entrancePlacements({
          widths: rawWidths,
          centersForWidth: (width) => {
            const lo = seg0 + width / 2, hi = seg1 - width / 2;
            if (hi < lo - 1e-9) return [];
            const clamp = (v) => Math.max(lo, Math.min(hi, v));
            const idealTarget = clamp(targetAlong), idealBar = clamp(barMid);
            const rawCenters = [idealTarget, idealBar, clamp((seg0 + seg1) / 2), lo, hi,
              clamp(idealTarget - width / 2 - 0.6), clamp(idealTarget + width / 2 + 0.6),
              clamp(idealBar - width / 2 - 0.6), clamp(idealBar + width / 2 + 0.6)];
            // Apartment-edge candidates let the entrance consume one whole
            // module/grid bay and leave a useful apartment on the other side.
            for (const r of stripApartments) {
              const [r0, r1] = entranceAxisRange(r, alongX);
              const aLo = Math.max(lo, r0 + width / 2), aHi = Math.min(hi, r1 - width / 2);
              if (aHi < aLo - 1e-9) continue;
              const apartmentCenter = Math.max(aLo, Math.min(aHi, (r0 + r1) / 2));
              rawCenters.push(apartmentCenter, aLo, aHi, r0 + width / 2, r1 - width / 2);
            }
            for (const stair of stairCenters) {
              const stairAlong = alongX ? stair.z : stair.x;
              rawCenters.push(clamp(stairAlong), clamp(stairAlong - width / 2 - 0.1), clamp(stairAlong + width / 2 + 0.1));
            }
            for (const r of next) {
              if (r.overlay || ["apt", "residual"].includes(r.kind)) continue;
              const [r0, r1] = entranceAxisRange(r, alongX);
              if (r1 < seg0 - 0.1 || r0 > seg1 + 0.1) continue;
              rawCenters.push(clamp(r0 - width / 2 - 0.1), clamp(r1 + width / 2 + 0.1),
                clamp(r0 - width / 2), clamp(r1 + width / 2));
            }
            return [...new Set(rawCenters.map((center) => Number(center.toFixed(6))))];
          },
          seg0, seg1, origin: alongX ? bar.z : bar.x, stripApartments, alongX,
          minWidth: entranceMinWidth, settings,
        });
        for (const placement of placements) {
          const { width, center } = placement;
          const p = makeRect(center, width);
          const pc = centerOf(p);
          const distance = Math.hypot(pc.x - target.x, pc.z - target.z);
          const apartmentHits = next.filter((r) => r.kind === "apt" && !r.overlay && overlapBox(r, p).area > 1e-9).length;
          const stairDistance = stairCenters.length
            ? Math.min(...stairCenters.map((s) => Math.hypot(pc.x - s.x, pc.z - s.z))) : null;
          const recovery = apartmentHits ? groundEntranceRecovery(next, p, m, bars, typology, settings, alongX)
            : { recoveredArea: 0, leftoverArea: 0, recoveredApartments: 0 };
          const baseScore = distance + (stairDistance === null ? 0 : ENTRANCE_STAIR_WEIGHT * stairDistance);
          candidates.push({ p, m, bar, axis: facade.axis, atStart: facade.atStart,
            distance, apartmentHits, multiApartment: apartmentHits > 1 ? 1 : 0, stairDistance, ...recovery,
            snapRequired: placement.snapRequired, snapOk: placement.snapOk, snapMode: placement.snapMode,
            score: baseScore + 2 * recovery.leftoverArea, baseScore,
            alongOffset: Math.abs(center - barMid), depth, width, order: order++ });
        }
      }
    }

    const eligible = candidates.filter((c) => c.apartmentHits <= 1 && (!c.snapRequired || c.snapOk) && Number.isFinite(c.stairDistance) &&
      c.stairDistance <= MAX_ENTRANCE_STAIR + 1e-9 && (sharedEdgeMid(c.p, c.m)?.length || 0) >= entranceMinWidth - 1e-9);
    eligible.sort((a, b) => a.score - b.score || b.recoveredApartments - a.recoveredApartments ||
      a.leftoverArea - b.leftoverArea || a.distance - b.distance || a.apartmentHits - b.apartmentHits ||
      a.alongOffset - b.alongOffset || a.depth - b.depth || b.width - a.width || a.order - b.order);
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
        if (r.kind === "apt") updated.push(...recoverGroundEntranceApartment(r, c.p, c.m, bars, typology, settings, c.axis === "x"));
        else updated.push(...subtractRect(r, c.p));
      }
      const entrance = { ...c.p, kind: "entrance", label: "E", ground: true,
        centralDistance: c.distance, stairDistance: c.stairDistance, entranceScore: c.score,
        apartmentHits: c.apartmentHits, facadeAxis: c.axis, facadeStart: c.atStart,
        snapRequired: c.snapRequired, snapOk: c.snapOk, snapMode: c.snapMode,
        recoveredArea: c.recoveredArea, leftoverArea: c.leftoverArea, recoveredApartments: c.recoveredApartments };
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
  // Keep the summary metrics synchronized with the authoritative drawn audit.
  // Corridor/gallery/portiek report the nearest-stair route; core historically
  // reports the second-stair route. Neither value is a cutoff or score input.
  result.maxNearest = geo.maxNearest;
  result.maxSecondTravel = geo.maxTravel;
  result.maxTravel = type === "core" ? geo.maxTravel : geo.maxNearest;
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
  const routesOk = geo.unconnected === 0 && routeDistanceOk(routeValue);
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
    patch("Escape travel", { ok: geo.unconnected === 0 && routeDistanceOk(geo.maxNearest),
      detail: `longest ${fmt(geo.maxNearest)} m through the drawn circulation` });
    patch("Second escape direction", { ok: geo.unconnected === 0 && routeDistanceOk(geo.maxTravel),
      detail: geo.maxTravel === Infinity ? "not everywhere on the drawn network" : `2nd stair ${fmt(geo.maxTravel)} m on the drawn network` });
    patch("No dead ends", { label: "Dead ends: landing stair or one-apartment exception", ok: deadOk,
      detail: `${coveredEnds} landing · ${exceptionEnds} one-apartment · ${failedEnds} failed` });
  } else if (type === "gallery") {
    patch("Escape travel", { ok: geo.unconnected === 0 && routeDistanceOk(geo.maxNearest),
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
        ? `${portiekExceptionEnds} dead end${portiekExceptionEnds === 1 ? "" : "s"} accepted under the portiek exception · single-route connection still checked`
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

function auditSharedAccess(result, bars, groundRequired = true, settings = {}) {
  const upperGeo = auditDrawnEscape(result, bars);
  const upper = auditCirculation(result.rects, bars);
  const twoStairs = result.typology === "corridor" || result.typology === "core";
  const upperRoutesOk = upperGeo.unconnected === 0 && routeDistanceOk(twoStairs ? upperGeo.maxTravel : upperGeo.maxNearest);
  if (!groundRequired) {
    const upperOk = upper.apartments > 0 && upper.unconnected === 0 && upperRoutesOk;
    result.checks.push({ label: "Apartment doors connected to circulation", ok: upperOk,
      detail: `${upper.apartments} doors · ${upper.unconnected} unconnected on this upper band` });
    result.feasible = upper.apartments > 0 && upperOk && result.checks.every((c) => c.info || c.ok);
    return result;
  }
  const groundPlan = makeGroundEntrance(result.rects, bars, result.typology, settings);
  const ground = auditCirculation(groundPlan.rects, bars);
  const groundGeo = coreEscapeTravel(groundPlan.rects);
  const groundRouteValue = twoStairs ? groundGeo.maxTravel : groundGeo.maxNearest;
  const groundDeadOk = deadEndsOkForType(groundGeo.deadEnds, result.typology);
  const groundAccessMetrics = apartmentAccessMetrics(groundPlan.rects, result.typology);
  const groundWidthOk = groundAccessMetrics.weak.length === 0;
  const groundCloseStairPairs = drawnStairPairs(groundPlan.rects).filter((pair) => pair.distance < MIN_STAIR_GAP - 1e-9);
  const groundStairSpacingOk = result.typology === "core" || groundCloseStairPairs.length === 0;
  const groundRingOk = result.typology !== "core" || coreRingGeometryOk(groundPlan.rects, bars).ok;
  const groundRoutesOk = groundGeo.unconnected === 0 && routeDistanceOk(groundRouteValue) && groundDeadOk && groundRingOk && groundStairSpacingOk;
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
  const entranceSnapOk = groundPlan.entrances.length > 0 && groundPlan.entrances.every((e) => !e.snapRequired || e.snapOk);
  const recoveredEntranceArea = groundPlan.entrances.reduce((sum, entrance) => sum + (entrance.recoveredArea || 0), 0);
  const recoveredEntranceApartments = groundPlan.entrances.reduce((sum, entrance) => sum + (entrance.recoveredApartments || 0), 0);
  const entranceLeftoverArea = groundPlan.entrances.reduce((sum, entrance) => sum + (entrance.leftoverArea || 0), 0);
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
    { label: "Ground entrances snap to the active grid or modules", ok: entranceSnapOk,
      detail: groundPlan.entrances.length ? groundPlan.entrances.map((entrance) => `${entrance.snapMode} · ${round1(entrance.facadeAxis === "x" ? entrance.d : entrance.w)} m`).join(" · ") : "no entrance placed" },
    { label: "Ground entrance leftover recovery", info: true, ok: true,
      detail: `${recoveredEntranceApartments} apartment fragment${recoveredEntranceApartments === 1 ? "" : "s"} reused · ${round1(recoveredEntranceArea)} m² recovered · ${round1(entranceLeftoverArea)} m² remains leftover` },
    { label: `Entrance to nearest stair ≤ ${MAX_ENTRANCE_STAIR} m`, ok: entranceStairOk,
      detail: groundPlan.entrances.length ? `longest ${Math.max(...groundPlan.entrances.map((e) => e.measuredStairDistance)).toFixed(1)} m` : "no entrance placed" },
    { label: "Ground entrance apartment impact and stair proximity", info: true,
      detail: groundPlan.entrances.length
        ? `${singleApartmentEntrances}/${groundPlan.entrances.length} affect at most one apartment · average nearest stair ${averageStairDistance === null ? "not available" : `${averageStairDistance.toFixed(1)} m`}`
        : "no entrance placed" },
    { label: "Ground-floor drawn escape routes", ok: groundRoutesOk,
      detail: `longest ${Number.isFinite(groundRouteValue) ? groundRouteValue.toFixed(1) : "not connected"} m · ${groundGeo.unconnected} unconnected doors${result.typology === "portiek" ? " · portiek dead-end exception applied" : ""}` }
  );
  result.feasible = upper.apartments > 0 && accessOk && entranceOk && entranceStripOk && entranceImpactOk && entranceSnapOk && entranceStairOk && groundRoutesOk && result.checks.every((c) => c.info || c.ok);
  result.note += ` Ground floor: ${groundPlan.entrances.length} exterior entrance${groundPlan.entrances.length === 1 ? "" : "s"} placed on active grid/module cuts in the facade strips, limited to one affected apartment and ${MAX_ENTRANCE_STAIR} m from the nearest associated stair, without taking circulation area. ${recoveredEntranceApartments} valid apartment fragment${recoveredEntranceApartments === 1 ? " was" : "s were"} recovered around the entrances; upper floors are unchanged.`;
  return result;
}

// Measure escape routes on the drawn rectangles, not on a separate planning
// graph. Feature points sit at real shared edges, apartment doors, stair
// portals and circulation endpoints. Straight segments between feature points
// stay inside each convex rectangle, so disconnected corners and missing
// landing stairs cannot be hidden by a centre-point estimate.
function coreEscapeTravel(rects, oriented = false) {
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
  const center = (r) => oriented ? orientedCenter(r) : { x: r.x + r.w / 2, z: r.z + r.d / 2 };
  const onBoundary = (p, r) => {
    const eps = 0.08;
    if (oriented) {
      const radians = normalizedAngleDegrees(r.angle) * Math.PI / 180;
      const cos = Math.cos(radians), sin = Math.sin(radians);
      const dx = p.x - r.x, dz = p.z - r.z;
      const u = dx * cos + dz * sin, v = -dx * sin + dz * cos;
      const inside = u >= -eps && u <= r.w + eps && v >= -eps && v <= r.d + eps;
      return inside && (Math.abs(u) <= eps || Math.abs(u - r.w) <= eps || Math.abs(v) <= eps || Math.abs(v - r.d) <= eps);
    }
    const inside = p.x >= r.x - eps && p.x <= r.x + r.w + eps && p.z >= r.z - eps && p.z <= r.z + r.d + eps;
    return inside && (Math.abs(p.x - r.x) <= eps || Math.abs(p.x - r.x - r.w) <= eps ||
      Math.abs(p.z - r.z) <= eps || Math.abs(p.z - r.z - r.d) <= eps);
  };
  const link = (a, b) => oriented ? orientedCirculationLink(a, b) : circulationLinkMid(a, b);
  const shared = (a, b) => oriented ? orientedSharedEdge(a, b) : sharedEdgeMid(a, b);
  const joinedEnd = (r, q, p) => oriented
    ? !!link(r, q) && (onBoundary(p, q) || orientedPointInside(p, q) || orientedCirculationJoinCoversEnd(r, q, p))
    : !!link(r, q) && (onBoundary(p, q) || circulationJoinCoversEnd(r, q, p));
  const projectCenterline = (r, p) => {
    if (!oriented) return r.w >= r.d
      ? { x: Math.max(r.x, Math.min(r.x + r.w, p.x)), z: r.z + r.d / 2 }
      : { x: r.x + r.w / 2, z: Math.max(r.z, Math.min(r.z + r.d, p.z)) };
    const radians = normalizedAngleDegrees(r.angle) * Math.PI / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    const dx = p.x - r.x, dz = p.z - r.z;
    const u = dx * cos + dz * sin, v = -dx * sin + dz * cos;
    return r.w >= r.d
      ? orientedPoint(r, Math.max(0, Math.min(r.w, u)), r.d / 2)
      : orientedPoint(r, r.w / 2, Math.max(0, Math.min(r.d, v)));
  };
  const pathRects = rects.filter((r) => ACCESS_PATH_KINDS.includes(r.kind) && !r.overlay);
  const local = pathRects.map(() => new Set());
  const addLocal = (ri, p) => { const n = node(p); local[ri].add(n); return n; };
  pathRects.forEach((r, ri) => addLocal(ri, center(r)));
  for (let i = 0; i < pathRects.length; i++) {
    for (let j = i + 1; j < pathRects.length; j++) {
      const mid = link(pathRects[i], pathRects[j]);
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
    const projected = projectCenterline(r, p);
    const n = addLocal(ri, projected), key = `${si}:${n}`;
    if (!landingKeys.has(key)) { landingKeys.add(key); landingTargets.push({ stair: si, rect: ri, node: n }); }
  };
  stairs.forEach((s, si) => {
    pathRects.forEach((p, pi) => {
      const mid = shared(s, p);
      if (!mid) return;
      if (p.kind === "portal") {
        addTarget(si, pi, mid); portaled.add(si);
        pathRects.forEach((c, ci) => {
          if (!ACCESS_CIRC_KINDS.includes(c.kind)) return;
          const landing = shared(p, c);
          if (landing) addLanding(si, ci, landing);
        });
      }
      if (ACCESS_CIRC_KINDS.includes(p.kind)) { addTarget(si, pi, mid); addLanding(si, pi, mid); direct.add(si); }
    });
  });

  const lifts = rects.filter((r) => r.kind === "lift" && !r.overlay);
  const liftLinks = lifts.map((l) => pathRects.map((p, pi) => ({ p, pi }))
    .filter(({ p }) => p.kind === "lobby" && shared(l, p)).map(({ pi }) => pi));
  const liftPortaled = liftLinks.some((links) => links.length > 0);
  const apartments = rects.filter((r) => r.kind === "apt");
  const doorNodes = apartments.map((a) => {
    const doors = [];
    pathRects.forEach((c, ci) => {
      if (["portal", "lobby"].includes(c.kind)) return;
      const mid = shared(a, c);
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
    const ends = oriented
      ? (horizontal
        ? [orientedPoint(r, 0, r.d / 2), orientedPoint(r, r.w, r.d / 2)]
        : [orientedPoint(r, r.w / 2, 0), orientedPoint(r, r.w / 2, r.d)])
      : (horizontal
        ? [{ x: r.x, z: r.z + r.d / 2 }, { x: r.x + r.w, z: r.z + r.d / 2 }]
        : [{ x: r.x + r.w / 2, z: r.z }, { x: r.x + r.w / 2, z: r.z + r.d }]);
    for (const p of ends) {
      const joined = pathRects.some((q, qi) => qi !== ri && joinedEnd(r, q, p));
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
        if (compOf[j] < 0 && link(pathRects[current], pathRects[j])) { compOf[j] = nComp; queue.push(j); }
      }
    }
    nComp++;
  }
  deadEnds.forEach((d) => {
    const direct = apartments.filter((a) => shared(a, pathRects[d.rect])).length;
    if (direct > 0) { d.servedApartments = direct; return; }
    const members = pathRects.filter((r, i) => compOf[i] === compOf[d.rect] && ACCESS_CIRC_KINDS.includes(r.kind));
    d.servedApartments = apartments.filter((a) => members.some((m) => shared(a, m))).length;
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
      apartments: apartments.filter((a) => members.some((m) => ACCESS_CIRC_KINDS.includes(m.kind) && shared(a, m))).length,
      deadEnds: systemDeadEnds.length,
      deadEndsWithStair: systemDeadEnds.filter((d) => d.nearest <= STAIR_W / 2 + 1e-9).length,
      maxDeadEndStair: systemDeadEnds.length ? Math.max(...systemDeadEnds.map((d) => d.nearest)) : 0,
    });
  }
  return { maxTravel, maxNearest, unconnected, stairCount: stairs.length,
    portaledStairs: portaled.size, directStairs: direct.size,
    liftCount: lifts.length, liftPortaled, deadEnds, systems,
    ok: stairs.length === 2 && portaled.size === 2 && lifts.length === 1 && liftPortaled && unconnected === 0 && routeDistanceOk(maxTravel) };
}

// Per-wing floor count: a bar can carry its own `floors` (split-level
// volumes); otherwise the global floorsN applies.
function floorsOf(bar, floorsN) {
  return Math.max(1, Math.round(bar.floors ?? floorsN));
}
function maxFloors(bars, floorsN) {
  return Math.max(...bars.map((b) => floorsOf(b, floorsN)));
}
function typologyForPreset(presetId, currentTypology) {
  // The legacy rowhouse generator caps implicit floor counts at three. When
  // Auto selects the explicit 2/3/4-level U preset, use corridor access so
  // the requested fourth level remains visible; an explicit user typology
  // choice is never overridden.
  return presetId === "usplit" && currentTypology === "auto" ? "corridor" : currentTypology;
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

function generationHorizontal(bar, settings = {}) {
  // Exact continuous-side candidates store their extracted facade along local
  // u (edge 0). Keep that axis even when the contained rectangle is deeper
  // than it is wide; ordinary rectangular wings retain long-axis generation.
  return settings.forceHorizontal === undefined ? bar.w >= bar.d : settings.forceHorizontal === true;
}

function baseGenTypology(type, bars, floorsN, rand, modular, fixedAccess, endApts = true, endRand = rand, program = null, settings = {}) {
  const liftRequired = (maxFloors(bars, floorsN) - 1) * FLOOR_H > 10;
  const liftEnabled = settings.liftEnabled !== false;
  const needLift = type === "core" || ((type === "corridor" || type === "gallery") && (liftRequired || liftEnabled));
  const typologySettings = { ...settings, liftRequired, liftEnabled, needLift };
  const fixed = fixedAccess && fixedAccess.kind === type ? fixedAccess : null;
  const groundRequired = settings.groundRequired ?? !fixed;
  if (type === "corridor") return auditSharedAccess(genCorridorJoined(bars, floorsN, rand, modular, needLift, fixed, endApts, endRand, program, typologySettings), bars, groundRequired, typologySettings);
  if (type === "portiek") return auditSharedAccess(genPortiek(bars, floorsN, rand, modular, fixed, program, typologySettings), bars, groundRequired, typologySettings);
  if (type === "gallery") return auditSharedAccess(genGalleryJoined(bars, floorsN, rand, modular, needLift, fixed, endApts, endRand, program, typologySettings), bars, groundRequired, typologySettings);
  const nFloors = Math.max(...bars.map((b) => type === "rowhouses" ? Math.max(1, Math.min(floorsOf(b, floorsN), 3)) : floorsOf(b, floorsN)));
  let rects = [], feasible = true, maxTravel = 0, minDepth = Infinity, apts = 0, minCommW = Infinity;
  let maxDeadEnd = 0, coreAccessOk = true, coreRingOk = true, coreStairTotal = 0, corePortaledTotal = 0;
  let coreLiftTotal = 0, coreLiftPortaledTotal = 0;
  const coreAccess = [];
  const rowAccess = [];
  bars.forEach((bar, bi) => {
    const horizontal = generationHorizontal(bar, settings);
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
      { label: "Escape travel to both stairs (reported; no maximum)", ok: coreAccessOk && routeDistanceOk(maxTravel),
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
  return type === "core" ? auditSharedAccess(result, bars, settings.groundRequired ?? !fixed, typologySettings) : result;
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
function exactOrientedUnionArea(rects) {
  const drawn = (rects || []).filter((rect) => !rect.overlay);
  const count = drawn.length;
  if (!count) return { area: 0, ok: true, components: 0, maxComponent: 0 };
  const adjacency = drawn.map(() => []);
  for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
    if (orientedOverlapArea(drawn[i], drawn[j]) <= 1e-8) continue;
    adjacency[i].push(j); adjacency[j].push(i);
  }
  const seen = new Set();
  let total = 0, components = 0, maxComponent = 0, ok = true;
  const intersectionArea = (polygons) => {
    let intersection = polygons[0].map((point) => ({ ...point }));
    for (let index = 1; index < polygons.length && intersection.length >= 3; index++) {
      intersection = convexIntersectionPolygon(intersection, polygons[index]);
    }
    return intersection.length >= 3 ? Math.abs(polygonSignedArea(intersection)) : 0;
  };
  for (let root = 0; root < count; root++) {
    if (seen.has(root)) continue;
    const queue = [root], members = [];
    seen.add(root);
    while (queue.length) {
      const current = queue.pop(); members.push(current);
      for (const next of adjacency[current]) if (!seen.has(next)) { seen.add(next); queue.push(next); }
    }
    components++; maxComponent = Math.max(maxComponent, members.length);
    const polygons = members.map((index) => orientedCorners(drawn[index]));
    if (members.length > 12) {
      // The joined-corridor exception only creates small junction components.
      // Keep a numeric fallback for diagnostics, but fail the hard union audit
      // rather than silently accepting an exponential or inaccurate accounting.
      ok = false;
      let fallback = polygons.reduce((sum, polygon) => sum + Math.abs(polygonSignedArea(polygon)), 0);
      for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
        fallback -= orientedOverlapArea(drawn[members[i]], drawn[members[j]]);
      }
      total += fallback;
      continue;
    }
    let componentArea = 0;
    for (let mask = 1; mask < (1 << members.length); mask++) {
      const selected = [];
      for (let bit = 0; bit < members.length; bit++) if (mask & (1 << bit)) selected.push(polygons[bit]);
      const value = intersectionArea(selected);
      componentArea += (selected.length % 2 ? 1 : -1) * value;
    }
    total += componentArea;
  }
  return { area: total, ok, components, maxComponent };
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
function orientedCirculationJoinCoversEnd(r, q, p) {
  const eps = 0.05;
  const radians = normalizedAngleDegrees(r.angle) * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const local = (point) => {
    const dx = point.x - r.x, dz = point.z - r.z;
    return { u: dx * cos + dz * sin, v: -dx * sin + dz * cos };
  };
  const point = local(p), horizontal = r.w >= r.d;
  const shared = orientedSharedEdge(r, q);
  if (shared) {
    const a = local(shared.start), b = local(shared.end);
    if (horizontal && ((Math.abs(a.v) <= eps && Math.abs(b.v) <= eps) ||
      (Math.abs(a.v - r.d) <= eps && Math.abs(b.v - r.d) <= eps))) {
      return point.u >= Math.min(a.u, b.u) - eps && point.u <= Math.max(a.u, b.u) + eps;
    }
    if (!horizontal && ((Math.abs(a.u) <= eps && Math.abs(b.u) <= eps) ||
      (Math.abs(a.u - r.w) <= eps && Math.abs(b.u - r.w) <= eps))) {
      return point.v >= Math.min(a.v, b.v) - eps && point.v <= Math.max(a.v, b.v) + eps;
    }
  }
  const intersection = convexIntersectionPolygon(orientedCorners(r), orientedCorners(q));
  if (intersection.length < 3 || Math.abs(polygonSignedArea(intersection)) <= 0.01) return false;
  const projected = intersection.map(local);
  const values = projected.map((entry) => horizontal ? entry.u : entry.v);
  const value = horizontal ? point.u : point.v;
  return value >= Math.min(...values) - eps && value <= Math.max(...values) + eps;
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
    const local = generate({ ...args, bars: [localBar], seed: (Number(seed) + wingIndex * 104729) >>> 0, layoutSystem: systemId, prototypeSides: false, cornerStairMerge: false });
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
      detail: `${removedForDaylight} apartment${removedForDaylight === 1 ? "" : "s"} without a fully exterior side changed to leftover space` },
  ];
  if (systemId === "supplier") {
    const apartments = floors.flatMap((floor) => floor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay));
    const audit = supplierDimensionAudit(apartments, settings);
    globalChecks.push({ label: "Exact supplier modules and depths after rotation", ok: audit.ok,
      detail: `${audit.apartmentCount} apartments · ${audit.moduleCount} modules · ${audit.missingModules} missing · ${audit.badWidths} invalid widths · ${audit.badDepths} invalid depths` });
  }
  const stairContinuity = auditStairGroundContinuity(floors);
  globalChecks.push({ label: "Stair shafts continuous to ground floor across oriented wings", ok: stairContinuity.ok,
    detail: stairContinuityDetail(stairContinuity) });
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
  const feasible = localResults.every((result) => result.feasible) && stairContinuity.ok && checks.every((check) => check.info || check.ok) && aptCount > 0;
  return {
    typology: sameType ? wingTypes[0] : "mixed",
    label: sameType ? `${TYPE_LABEL[wingTypes[0]] || wingTypes[0]} · oriented wings` : "Mixed access · oriented wings",
    seed: Number(seed) >>> 0, bars, W: bounds.W, D: bounds.D, modular, snapGrid, liftEnabled, floors,
    footprintArea: bars.reduce((sum, bar) => sum + bar.w * bar.d, 0),
    topFloorM, liftMandatory: mandatoryReasons.length > 0, liftMandatoryReason: mandatoryReasons.join(" · "),
    liftCount: Math.max(0, ...floors.map((floor) => floor.rects.filter((rect) => rect.kind === "lift" && !rect.overlay).length)),
    ...layoutSystemMetadata(settings), ...(endApts ? { endApts: true } : {}),
    rects: floors[0]?.rects || [], groundRects: floors[0]?.rects || [], checks, feasible, stairContinuity,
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
function cornerOptimizationEligible({ bars, floorsN, typology, modular, endApts, program, layoutSystem }) {
  const systemId = layoutSystem || (modular ? "legacy" : "free");
  return typology === "corridor" && !modular && endApts !== false && systemId !== "supplier" && Array.isArray(program) && program.length > 0 &&
    bars.length > 0 && !needsOrientedGeneration(bars) && bars.every((bar) => floorsOf(bar, floorsN) === floorsOf(bars[0], floorsN));
}
function generate({ bars, floorsN, typology, seed, modular, endApts = true, program = null, snapGrid = true, liftEnabled = true,
  layoutSystem = null, gridSize = DEFAULT_GRID, allowedWidths = null, allowedDepths = null, preferredWidths = null, prototypeSides = null, prototypeTopology = null, cornerStairMerge = true }) {
  const systemId = layoutSystem || (modular ? "legacy" : "free");
  const prototypeEligible = !modular && endApts !== false && systemId !== "supplier" && Array.isArray(program) && program.length > 0 &&
    !needsOrientedGeneration(bars) && bars.length > 0 && bars.every((bar) => floorsOf(bar, floorsN) === floorsOf(bars[0], floorsN));
  const settings = {
    modular: modular === true, snapGrid, liftEnabled, layoutSystem: systemId, gridSize: gridSizeFor({ gridSize }),
    allowedWidths: normalizedDimensions(allowedWidths), allowedDepths: normalizedDimensions(allowedDepths),
    preferredWidths: normalizedDimensions(preferredWidths),
    prototypeSides: prototypeSides !== false && prototypeEligible,
    prototypeTopology, prototypeSeed: Number(seed) >>> 0, prototypeFallback: typology === "corridor",
    cornerStairMerge: cornerStairMerge && prototypeEligible && typology === "corridor", cornerSeed: Number(seed) >>> 0, cornerFallback: typology === "corridor",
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
        const priority = designPriorityScores(design, systemId === "nl600" && settings.preferredWidths.length > 0);
        const sameHardRank = bestMeta && candidateFeasible === bestMeta.feasible && failedChecks === bestMeta.failedChecks;
        const better = !bestMeta ||
          Number(candidateFeasible) > Number(bestMeta.feasible) ||
          (candidateFeasible === bestMeta.feasible && failedChecks < bestMeta.failedChecks) ||
          (sameHardRank && priority.rank > bestMeta.priority.rank) ||
          (sameHardRank && priority.rank === bestMeta.priority.rank && design.totalScore > bestMeta.totalScore) ||
          (sameHardRank && priority.rank === bestMeta.priority.rank && design.totalScore === bestMeta.totalScore && eff > bestMeta.efficiency);
        if (better) {
          best = c;
          bestMeta = { feasible: candidateFeasible, failedChecks, priority, totalScore: design.totalScore, efficiency: eff };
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
    const lowerBand = bands[k - 1];
    const fixed = remapAccessForUpperBand(lowerBand.result.access, lowerBand, band);
    const lowerLevel = lowerBand.levels[lowerBand.levels.length - 1];
    const lowerFloor = {
      level: lowerLevel,
      rects: lowerLevel === 0 && lowerBand.result.groundRects ? lowerBand.result.groundRects : lowerBand.result.rects,
      bars: lowerBand.bars,
    };
    const stackingCategories = program ? normalizeProgram(program) : null;
    const upperOptions = Array.from({ length: SPLIT_LEVEL_CANDIDATES }, (_, attempt) => {
      // Attempt zero reuses the base seed as a continuity proposal. The other
      // attempts retain deterministic diversified upper-band candidates.
      const optionSeed = attempt === 0 ? (Number(seed) >>> 0) : (seed + k * 7919 + attempt * 104729) >>> 0;
      const optionEndRand = mulberry32((optionSeed ^ 0x85ebca6b) >>> 0);
      const result = genTypology(best.typology, band.bars, floorsN, mulberry32(optionSeed), modular, fixed, endApts, optionEndRand, program, settings);
      const upperFloor = { level: band.levels[0], rects: result.rects, bars: band.bars };
      const pairContinuity = auditStairGroundContinuity([lowerFloor, upperFloor]);
      const vertical = verticalWallAlignment(lowerFloor, upperFloor);
      const stacking = stackingCategories ? verticalTypeStacking(lowerFloor, upperFloor, stackingCategories) : { score: 0, applicable: false };
      const supplierAudit = systemId === "supplier"
        ? supplierDimensionAudit(result.rects, settings)
        : { ok: true };
      const failedChecks = result.checks.filter((check) => !check.info && !check.ok).length + (supplierAudit.ok ? 0 : 1) + (pairContinuity.ok ? 0 : 1);
      const feasible = pairContinuity.ok && result.feasible && supplierAudit.ok && result.checks.every((check) => check.info || check.ok);
      let designScore = 0, preferredWallScore = 0;
      if (program) {
        const design = evaluateLayoutDesign({ ...result, ...layoutSystemMetadata(settings), bars: band.bars, floors: [lowerFloor, upperFloor] }, program);
        designScore = design.totalScore;
        preferredWallScore = Number(design.preferredSeparatingAlignment) || 0;
      }
      const rankScore = systemId === "nl600" && settings.preferredWidths.length
        ? PREFERRED_STACKING_WEIGHT * stacking.score + (1 - PREFERRED_STACKING_WEIGHT) * preferredWallScore
        : stacking.score;
      return { result, vertical, stacking, preferredWallScore, rankScore, failedChecks, feasible, designScore, attempt };
    });
    upperOptions.sort((a, b) =>
      Number(b.feasible) - Number(a.feasible) ||
      a.failedChecks - b.failedChecks ||
      b.rankScore - a.rankScore ||
      b.vertical.score - a.vertical.score ||
      b.designScore - a.designScore ||
      a.attempt - b.attempt
    );
    const selectedUpper = upperOptions[0];
    band.result = selectedUpper.result;
    band.result.upperWallAlignment = selectedUpper.vertical.score;
    band.result.upperTypeStacking = selectedUpper.stacking.score;
    if (stackingCategories) {
      const stacking = selectedUpper.stacking;
      band.result.checks.push({ label: "Vertical apartment-type stacking (soft)", info: true, ok: true,
        detail: stacking.applicable
          ? `${(stacking.score * 100).toFixed(1)}% of ${stacking.comparableArea.toFixed(1)} m² supported overlap · ${stacking.mismatchedUnits} mismatched · ${stacking.entranceExceptionUnits} entrance exceptions · ${stacking.unsupportedUnits} new/unsupported units`
          : "no supported apartment overlap with the floor below" });
    }
  });
  const provisionalFloors = [];
  bands.forEach((band) => band.levels.forEach((level) => provisionalFloors.push({ level, bars: band.bars,
    rects: level === 0 && band.result.groundRects ? band.result.groundRects : band.result.rects })));
  const initialStairContinuity = auditStairGroundContinuity(provisionalFloors);
  if (!initialStairContinuity.ok && best.typology === "corridor" && bands.length > 1) {
    const repaired = repairCorridorStairContinuity({ bars, floorsN, seed, modular, endApts, program, settings,
      systemId, bands, stackingCategories: program ? normalizeProgram(program) : null });
    if (repaired && repaired.continuity.ok) {
      bands.forEach((band, index) => { band.result = repaired.bands[index].result; });
      best = repaired.best;
    }
  }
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
  const stairContinuity = auditStairGroundContinuity(floors);
  checks.push({ label: "Stair shafts continuous to ground floor", ok: stairContinuity.ok,
    detail: stairContinuityDetail(stairContinuity) });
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
    feasible: supplierDimensionsOk && stairContinuity.ok && bands.every((b) => b.result.feasible && b.result.checks.every((c) => c.info || c.ok)),
    stairContinuity,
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

// Vertical repetition is measured on the drawn apartments, including rotated
// wings. Only supported overlap counts: newly exposed area above a lower roof
// is not treated as a mismatch. Entrance-affected units are explicit exceptions.
function verticalOverlapArea(a, b) {
  const angled = Math.abs(normalizedAngleDegrees(a.angle)) > 1e-6 || Math.abs(normalizedAngleDegrees(b.angle)) > 1e-6;
  return angled ? orientedOverlapArea(a, b) : overlapBox(a, b).area;
}
function entranceAffectedApartment(rect, floor, otherFloor) {
  if (rect.recoveredFromEntrance) return true;
  return [...(floor.rects || []), ...(otherFloor.rects || [])]
    .filter((candidate) => candidate.kind === "entrance" && !candidate.overlay)
    .some((entrance) => verticalOverlapArea(rect, entrance) > 0.01);
}
function verticalTypeStacking(lowerFloor, upperFloor, categories) {
  const lower = (lowerFloor.rects || []).filter((rect) => rect.kind === "apt" && !rect.overlay);
  const upper = (upperFloor.rects || []).filter((rect) => rect.kind === "apt" && !rect.overlay);
  let comparableArea = 0, matchedArea = 0, entranceExceptionArea = 0;
  let comparableUnits = 0, matchedUnits = 0, mismatchedUnits = 0, entranceExceptionUnits = 0, unsupportedUnits = 0;
  upper.forEach((apartment) => {
    let best = null;
    lower.forEach((candidate) => {
      const overlap = verticalOverlapArea(apartment, candidate);
      if (overlap > 0.01 && (!best || overlap > best.overlap + 1e-9)) best = { rect: candidate, overlap };
    });
    // Ignore tiny contacts and units mostly located above a lower roof. The
    // remaining overlap is weighted by area so partial outline changes count.
    const supportThreshold = Math.max(0.05, Math.min(1, area(apartment) * 0.2));
    if (!best || best.overlap < supportThreshold - 1e-9) { unsupportedUnits++; return; }
    if (entranceAffectedApartment(apartment, upperFloor, lowerFloor) || entranceAffectedApartment(best.rect, lowerFloor, upperFloor)) {
      entranceExceptionUnits++;
      entranceExceptionArea += best.overlap;
      return;
    }
    const upperType = nearestProgramCategory(area(apartment), categories);
    const lowerType = nearestProgramCategory(area(best.rect), categories);
    comparableUnits++;
    comparableArea += best.overlap;
    if (upperType.id === lowerType.id) {
      matchedUnits++;
      matchedArea += best.overlap;
    } else mismatchedUnits++;
  });
  return {
    score: comparableArea > 0 ? matchedArea / comparableArea : 0,
    applicable: comparableUnits > 0,
    lowerLevel: lowerFloor.level, upperLevel: upperFloor.level,
    outlineChanged: JSON.stringify(lowerFloor.bars || []) !== JSON.stringify(upperFloor.bars || []),
    comparableArea, matchedArea, entranceExceptionArea,
    comparableUnits, matchedUnits, mismatchedUnits, entranceExceptionUnits, unsupportedUnits,
  };
}
function evaluateVerticalTypeStacking(layout, categories) {
  const floors = [...(layout.floors || [])].sort((a, b) => a.level - b.level);
  const comparisons = floors.slice(1).map((floor, index) => verticalTypeStacking(floors[index], floor, categories))
    .filter((comparison) => comparison.upperLevel === comparison.lowerLevel + 1);
  const summed = (key) => comparisons.reduce((sum, comparison) => sum + comparison[key], 0);
  const comparableArea = summed("comparableArea"), matchedArea = summed("matchedArea");
  return {
    score: comparableArea > 0 ? matchedArea / comparableArea : 0,
    applicable: comparisons.some((comparison) => comparison.applicable),
    comparableArea, matchedArea,
    entranceExceptionArea: summed("entranceExceptionArea"),
    comparableUnits: summed("comparableUnits"), matchedUnits: summed("matchedUnits"),
    mismatchedUnits: summed("mismatchedUnits"), entranceExceptionUnits: summed("entranceExceptionUnits"),
    unsupportedUnits: summed("unsupportedUnits"),
    pairs: comparisons.filter((comparison) => comparison.applicable).length,
    outlineChanges: comparisons.filter((comparison) => comparison.outlineChanged && comparison.applicable).length,
    comparisons,
  };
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
  const stacking = evaluateVerticalTypeStacking(layout, categories);
  const totalScore = 100 * (
    DESIGN_WEIGHTS.program * programFit.programScore +
    DESIGN_WEIGHTS.alignment * structure.alignmentScore +
    DESIGN_WEIGHTS.repetition * repetition.repetitionScore
  );
  layout.program = categories;
  // Keep the original score comparable. The new drawn metrics are separate,
  // high-priority soft ranking objectives and never override a hard failure.
  layout.design = {
    ...programFit, ...structure, ...repetition, totalScore,
    verticalTypeScore: stacking.score, verticalTypeApplicable: stacking.applicable,
    verticalTypeMatchedArea: stacking.matchedArea, verticalTypeComparableArea: stacking.comparableArea,
    verticalTypeMatchedUnits: stacking.matchedUnits, verticalTypeComparableUnits: stacking.comparableUnits,
    verticalTypeMismatchedUnits: stacking.mismatchedUnits, verticalTypeEntranceExceptions: stacking.entranceExceptionUnits,
    verticalTypeUnsupportedUnits: stacking.unsupportedUnits, verticalTypePairs: stacking.pairs,
    verticalTypeOutlineChanges: stacking.outlineChanges,
    preferredSeparatingAlignment: preferredWallAlignmentActive(layout) ? structure.separatingAlignment : null,
  };
  return layout.design;
}

function evalClamp01(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function evalWeightedMean(entries) {
  const valid = entries.filter((entry) => Number.isFinite(entry.value) && entry.weight > 0);
  const totalWeight = valid.reduce((sum, entry) => sum + entry.weight, 0);
  return totalWeight ? valid.reduce((sum, entry) => sum + entry.value * entry.weight, 0) / totalWeight : 0;
}

// Group repeated rectangles into vertical elements. Fixed cores retain their
// world position on upper floors; a small tolerance also covers rigid rotation.
function verticalEvaluationGroups(floors, kinds) {
  const groups = [];
  floors.forEach((floor) => {
    (floor.rects || []).forEach((rect) => {
      if (rect.overlay || !kinds.includes(rect.kind)) return;
      const center = orientedCenter(rect);
      const match = groups.find((group) => group.kind === rect.kind &&
        Math.hypot(center.x - group.x, center.z - group.z) <= VERTICAL_EVAL_TOLERANCE &&
        Math.abs(rect.w - group.w) <= EVAL_TYPE_TOLERANCE && Math.abs(rect.d - group.d) <= EVAL_TYPE_TOLERANCE);
      if (match) {
        match.levels.push(floor.level);
        match.samples++;
      } else {
        groups.push({ kind: rect.kind, x: center.x, z: center.z, w: rect.w, d: rect.d, levels: [floor.level], samples: 1 });
      }
    });
  });
  return groups;
}

function evaluationTypeRepetition(groups, circulation = false) {
  const types = [];
  groups.forEach((group) => {
    const dimension = circulation ? Math.min(group.w, group.d) : null;
    const match = types.find((type) => type.kind === group.kind && (circulation
      ? Math.abs(type.dimension - dimension) <= EVAL_TYPE_TOLERANCE
      : Math.abs(type.w - group.w) <= EVAL_TYPE_TOLERANCE && Math.abs(type.d - group.d) <= EVAL_TYPE_TOLERANCE));
    if (match) match.count++;
    else types.push({ kind: group.kind, w: group.w, d: group.d, dimension, count: 1 });
  });
  const count = groups.length;
  return {
    score: count ? (count - types.length + 1) / count : null,
    count,
    typeCount: types.length,
    types: types.map((type) => ({ kind: type.kind, w: type.w, d: type.d, dimension: type.dimension, count: type.count })),
  };
}

// Build a vertical access graph. Same-floor links use the drawn shared edges;
// adjacent floors join only at persistent shafts and portals. Apartments are
// assigned to the entrance nearest to their strongest circulation connection.
function evaluateAccessDistribution(floors) {
  const nodes = [];
  floors.forEach((floor, floorIndex) => {
    (floor.rects || []).forEach((rect) => {
      if (rect.overlay || !ORIENTED_ACCESS_KINDS.includes(rect.kind)) return;
      nodes.push({ rect, floorIndex, level: floor.level, index: nodes.length, parent: nodes.length });
    });
  });
  if (!nodes.length) return {
    applicable: false, entranceCount: 0, apartmentsPerEntrance: [], maxApartmentsPerEntrance: null,
    averageApartmentsPerEntrance: null, communityExcess: 0, unassignedApartments: 0, assignedApartments: 0, componentCount: 0,
  };

  function find(index) {
    while (nodes[index].parent !== index) {
      nodes[index].parent = nodes[nodes[index].parent].parent;
      index = nodes[index].parent;
    }
    return index;
  }
  function union(a, b) {
    const rootA = find(a), rootB = find(b);
    if (rootA !== rootB) nodes[rootB].parent = rootA;
  }

  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (nodes[i].floorIndex === nodes[j].floorIndex && orientedCirculationLink(nodes[i].rect, nodes[j].rect)) union(i, j);
    }
  }
  const verticalKinds = new Set(["stair", "lift", "core", "portal", "lobby"]);
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (Math.abs(nodes[i].floorIndex - nodes[j].floorIndex) !== 1) continue;
      if (!verticalKinds.has(nodes[i].rect.kind) && !verticalKinds.has(nodes[j].rect.kind)) continue;
      const a = orientedCenter(nodes[i].rect), b = orientedCenter(nodes[j].rect);
      if (Math.hypot(a.x - b.x, a.z - b.z) <= VERTICAL_EVAL_TOLERANCE &&
        Math.abs(nodes[i].rect.w - nodes[j].rect.w) <= 2 * EVAL_TYPE_TOLERANCE &&
        Math.abs(nodes[i].rect.d - nodes[j].rect.d) <= 2 * EVAL_TYPE_TOLERANCE) union(i, j);
    }
  }

  const components = new Map();
  nodes.forEach((node) => {
    const root = find(node.index);
    if (!components.has(root)) components.set(root, []);
    components.get(root).push(node);
  });
  const entrances = [];
  components.forEach((members) => {
    const local = [];
    members.filter((node) => node.rect.kind === "entrance").forEach((node) => {
      const center = orientedCenter(node.rect);
      let record = local.find((entry) => Math.hypot(center.x - entry.x, center.z - entry.z) <= VERTICAL_EVAL_TOLERANCE);
      if (!record) {
        record = { id: entrances.length, x: center.x, z: center.z, nodes: [], count: 0 };
        local.push(record);
        entrances.push(record);
      }
      record.nodes.push(node);
    });
  });
  const entrancesByRoot = new Map();
  entrances.forEach((record) => record.nodes.forEach((node) => {
    const root = find(node.index);
    if (!entrancesByRoot.has(root)) entrancesByRoot.set(root, []);
    entrancesByRoot.get(root).push(record);
  }));

  let unassignedApartments = 0, assignedApartments = 0;
  floors.forEach((floor, floorIndex) => {
    const circulation = nodes.filter((node) => node.floorIndex === floorIndex && ACCESS_CIRC_KINDS.includes(node.rect.kind));
    (floor.rects || []).filter((rect) => rect.kind === "apt" && !rect.overlay).forEach((apartment) => {
      let best = null;
      circulation.forEach((node) => {
        const shared = orientedSharedEdge(apartment, node.rect);
        if (shared && (!best || shared.length > best.length)) best = { node, length: shared.length };
      });
      if (!best) { unassignedApartments++; return; }
      const candidates = entrancesByRoot.get(find(best.node.index)) || [];
      if (!candidates.length) { unassignedApartments++; return; }
      const center = orientedCenter(apartment);
      const nearest = candidates.reduce((bestEntrance, record) =>
        Math.hypot(center.x - record.x, center.z - record.z) < Math.hypot(center.x - bestEntrance.x, center.z - bestEntrance.z) ? record : bestEntrance);
      nearest.count++;
      assignedApartments++;
    });
  });

  const counts = entrances.map((record) => record.count);
  return {
    applicable: true,
    entranceCount: entrances.length,
    apartmentsPerEntrance: entrances.map((record) => ({ id: record.id + 1, count: record.count, x: record.x, z: record.z })),
    maxApartmentsPerEntrance: counts.length ? Math.max(...counts) : null,
    averageApartmentsPerEntrance: counts.length ? counts.reduce((sum, count) => sum + count, 0) / counts.length : null,
    communityExcess: counts.reduce((sum, count) => sum + Math.max(0, count - COMMUNITY_APT_LIMIT), 0),
    unassignedApartments,
    assignedApartments,
    componentCount: components.size,
  };
}

// Assign each drawn apartment to the nearest stair in its connected access
// component. This is a social-cohesion heuristic, not a regulatory occupancy
// limit. Vertical shaft grouping makes the count building-wide, as with the
// existing entrance-load metric.
function evaluateStairDistribution(floors) {
  const empty = { stairApplicable: false, distributionStairCount: 0, apartmentsPerStair: [], maxApartmentsPerStair: null,
    averageApartmentsPerStair: null, apartmentsPerStairRatio: null, stairCommunityExcess: 0, stairLoadScore: null,
    stairUnassignedApartments: 0, stairAssignedApartments: 0 };
  const nodes = [];
  floors.forEach((floor, floorIndex) => {
    (floor.rects || []).forEach((rect) => {
      if (rect.overlay || !ORIENTED_ACCESS_KINDS.includes(rect.kind)) return;
      nodes.push({ rect, floorIndex, level: floor.level, index: nodes.length, parent: nodes.length });
    });
  });
  if (!nodes.length) return empty;
  function find(index) {
    while (nodes[index].parent !== index) {
      nodes[index].parent = nodes[nodes[index].parent].parent;
      index = nodes[index].parent;
    }
    return index;
  }
  function union(a, b) {
    const rootA = find(a), rootB = find(b);
    if (rootA !== rootB) nodes[rootB].parent = rootA;
  }
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (nodes[i].floorIndex === nodes[j].floorIndex && orientedCirculationLink(nodes[i].rect, nodes[j].rect)) union(i, j);
    }
  }
  const verticalKinds = new Set(["stair", "lift", "core", "portal", "lobby"]);
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (Math.abs(nodes[i].floorIndex - nodes[j].floorIndex) !== 1) continue;
      if (!verticalKinds.has(nodes[i].rect.kind) && !verticalKinds.has(nodes[j].rect.kind)) continue;
      const a = orientedCenter(nodes[i].rect), b = orientedCenter(nodes[j].rect);
      if (Math.hypot(a.x - b.x, a.z - b.z) <= VERTICAL_EVAL_TOLERANCE &&
        Math.abs(nodes[i].rect.w - nodes[j].rect.w) <= 2 * EVAL_TYPE_TOLERANCE &&
        Math.abs(nodes[i].rect.d - nodes[j].rect.d) <= 2 * EVAL_TYPE_TOLERANCE) union(i, j);
    }
  }
  const components = new Map();
  nodes.forEach((node) => {
    const root = find(node.index);
    if (!components.has(root)) components.set(root, []);
    components.get(root).push(node);
  });
  const stairs = [], stairsByRoot = new Map();
  components.forEach((members) => {
    const local = [];
    members.filter((node) => node.rect.kind === "stair").forEach((node) => {
      const center = orientedCenter(node.rect);
      let record = local.find((entry) => Math.hypot(center.x - entry.x, center.z - entry.z) <= VERTICAL_EVAL_TOLERANCE &&
        Math.abs(node.rect.w - entry.w) <= EVAL_TYPE_TOLERANCE && Math.abs(node.rect.d - entry.d) <= EVAL_TYPE_TOLERANCE);
      if (!record) {
        record = { id: stairs.length + 1, x: center.x, z: center.z, w: node.rect.w, d: node.rect.d, nodes: [], count: 0 };
        local.push(record); stairs.push(record);
      }
      record.nodes.push(node);
    });
    local.forEach((record) => {
      const root = find(record.nodes[0].index);
      if (!stairsByRoot.has(root)) stairsByRoot.set(root, []);
      stairsByRoot.get(root).push(record);
    });
  });
  let unassignedApartments = 0, assignedApartments = 0, totalApartments = 0;
  floors.forEach((floor, floorIndex) => {
    const circulation = nodes.filter((node) => node.floorIndex === floorIndex && ACCESS_CIRC_KINDS.includes(node.rect.kind));
    (floor.rects || []).filter((rect) => rect.kind === "apt" && !rect.overlay).forEach((apartment) => {
      totalApartments++;
      let best = null;
      circulation.forEach((node) => {
        const shared = orientedSharedEdge(apartment, node.rect);
        if (shared && (!best || shared.length > best.length)) best = { node, length: shared.length };
      });
      if (!best) { unassignedApartments++; return; }
      const candidates = stairsByRoot.get(find(best.node.index)) || [];
      if (!candidates.length) { unassignedApartments++; return; }
      const center = orientedCenter(apartment);
      const nearest = candidates.reduce((bestStair, record) =>
        Math.hypot(center.x - record.x, center.z - record.z) < Math.hypot(center.x - bestStair.x, center.z - bestStair.z) ? record : bestStair);
      nearest.count++;
      assignedApartments++;
    });
  });
  const counts = stairs.map((record) => record.count);
  const excess = counts.reduce((sum, count) => sum + Math.max(0, count - STAIR_APT_LIMIT), 0);
  const average = stairs.length ? totalApartments / stairs.length : null;
  return {
    stairApplicable: stairs.length > 0,
    distributionStairCount: stairs.length,
    apartmentsPerStair: stairs.map((record) => ({ id: record.id, count: record.count, x: record.x, z: record.z })),
    maxApartmentsPerStair: counts.length ? Math.max(...counts) : null,
    averageApartmentsPerStair: average,
    apartmentsPerStairRatio: average,
    stairCommunityExcess: excess,
    stairLoadScore: stairs.length && totalApartments ? evalClamp01(1 - excess / Math.max(1, totalApartments)) : stairs.length ? 1 : null,
    stairUnassignedApartments: unassignedApartments,
    stairAssignedApartments: assignedApartments,
  };
}

function isEscapeRouteCheck(check) {
  const label = String(check.label || "").toLowerCase();
  if (/module|daylight|footprint/.test(label) && !/escape|travel|route/.test(label)) return false;
  return /escape|travel|dead[- ]end|unconnected|disconnected|route|stair|portal|lobby|corridor|gallery|circulation|entrance|end branch|access|door widths|connected|portiek eligibility/.test(label);
}

function evaluateEscapePenalty(layout) {
  const failures = (layout.checks || []).filter((check) => !check.info && !check.ok && isEscapeRouteCheck(check));
  // Travel distance is informational only. Disconnected routes still fail the
  // drawn hard checks and receive the ordinary failed-check penalty below.
  const escapeTravelExcess = null;
  const escapeTravelPenalty = 0;
  const failurePenalty = ESCAPE_FAILURE_PENALTY * failures.length;
  const escapePenalty = Math.min(ESCAPE_PENALTY_MAX, failurePenalty);
  return {
    escapeFailureCount: failures.length,
    escapeFailureLabels: failures.map((check) => check.label),
    escapeTravelExcess,
    escapeTravelPenalty,
    escapeFailurePenalty: failurePenalty,
    escapePenalty,
  };
}

// Separate soft evaluation layer. The original design score remains intact for
// comparison; drawn stacking priorities guide internal and outer candidate ranking.
function evaluateLayoutEvaluation(layout, program, options = {}) {
  const categories = normalizeProgram(program);
  evaluateLayoutDesign(layout, categories);
  const design = layout.design;
  const floors = layout.floors || [];
  const commKinds = new Set(["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"]);
  const floorMetrics = floors.map((floor) => {
    const rects = (floor.rects || []).filter((rect) => !rect.overlay);
    const sumKinds = (kinds) => rects.filter((rect) => kinds.includes(rect.kind)).reduce((sum, rect) => sum + area(rect), 0);
    const aptArea = Number.isFinite(floor.aptArea) ? floor.aptArea : sumKinds(["apt"]);
    const commArea = Number.isFinite(floor.commArea) ? floor.commArea : sumKinds([...commKinds]);
    const otherArea = Number.isFinite(floor.otherArea) ? floor.otherArea : sumKinds(["residual"]);
    const apts = Number.isFinite(floor.apts) ? floor.apts : rects.filter((rect) => rect.kind === "apt").length;
    const gross = aptArea + commArea + otherArea;
    return { level: floor.level, apts, aptArea, commArea, otherArea, efficiency: gross > 0 ? aptArea / gross : 0 };
  });
  const sumMetric = (key, fallback = 0) => floorMetrics.length ? floorMetrics.reduce((sum, floor) => sum + floor[key], 0) : (Number(layout[key]) || fallback);
  const aptTotal = sumMetric("aptArea", layout.aptTotal);
  const commTotal = sumMetric("commArea", layout.commTotal);
  const otherTotal = sumMetric("otherArea", layout.otherTotal);
  const aptCount = floorMetrics.length ? floorMetrics.reduce((sum, floor) => sum + floor.apts, 0) : (Number(layout.aptCount) || design.totalApartments || 0);
  const grossArea = aptTotal + commTotal + otherTotal;
  const efficiency = grossArea > 0 ? aptTotal / grossArea : 0;
  const worstFloorEfficiency = floorMetrics.length ? Math.min(...floorMetrics.map((floor) => floor.efficiency)) : efficiency;
  const circulationRatio = aptTotal > 0 ? commTotal / aptTotal : Infinity;
  const residualRatio = grossArea > 0 ? otherTotal / grossArea : 0;
  const circulationScore = aptTotal > 0 ? 1 / (1 + circulationRatio) : 0;
  const residualRects = floors.flatMap((floor) => (floor.rects || []).filter((rect) => rect.kind === "residual" && !rect.overlay));
  const polygonResidualRegions = layout.polygonMode ? (layout.polygonResidualRegions ?? floors.filter((floor) => (floor.outlineResidualArea || 0) > 1e-6).length) : 0;
  const polygonSmallResidualRegions = layout.polygonMode ? (layout.polygonSmallResidualRegions ?? floors.filter((floor) => (floor.outlineResidualArea || 0) > 1e-6 && floor.outlineResidualArea < SMALL_RESIDUAL_MIN_AREA).length) : 0;
  // Non-rectangular source-polygon leftover is measured exactly as area. One
  // region per affected level is only a minimum fragment count, not a claimed
  // polygon decomposition; the soft fragmentation penalty says so in Data.
  const residualRegionCount = residualRects.length + polygonResidualRegions;
  const smallResidualCount = residualRects.filter((rect) => Math.min(rect.w, rect.d) < SMALL_RESIDUAL_MIN_DIMENSION || area(rect) < SMALL_RESIDUAL_MIN_AREA).length + polygonSmallResidualRegions;
  const leftoverScore = evalClamp01((1 - residualRatio) / (1 + smallResidualCount / Math.max(1, aptCount)));
  const efficiencyScore = evalWeightedMean([
    { value: efficiency, weight: 1 }, { value: worstFloorEfficiency, weight: 1 },
    { value: circulationScore, weight: 1 },
  ]);

  const stairGroups = verticalEvaluationGroups(floors, ["stair"]);
  const liftGroups = verticalEvaluationGroups(floors, ["lift"]);
  const coreRepetition = evaluationTypeRepetition([...stairGroups, ...liftGroups]);
  const circulationRepetition = evaluationTypeRepetition(verticalEvaluationGroups(floors, ["corridor", "gallery", "portal", "lobby", "core"]), true);
  const structureScore = evalWeightedMean([
    { value: design.alignmentScore, weight: 0.35 }, { value: design.repetitionScore, weight: 0.35 },
    { value: coreRepetition.score, weight: 0.15 }, { value: circulationRepetition.score, weight: 0.15 },
  ]);

  const access = evaluateAccessDistribution(floors);
  const stairDistribution = evaluateStairDistribution(floors);
  const stairCount = stairGroups.length, liftCount = liftGroups.length;
  const coreCostUnits = stairCount + 2 * liftCount + access.entranceCount;
  const coreCostPerApartment = coreCostUnits / Math.max(1, aptCount);
  const coreCostScore = evalClamp01(1 / (1 + coreCostPerApartment));
  const targetAptCount = Number.isFinite(options.targetAptCount) && options.targetAptCount > 0 ? Math.round(options.targetAptCount) : null;
  const apartmentCountScore = targetAptCount === null ? null : evalClamp01(1 - Math.abs(aptCount - targetAptCount) / Math.max(1, targetAptCount));
  const programScore = apartmentCountScore === null ? design.programScore : 0.8 * design.programScore + 0.2 * apartmentCountScore;
  const daylight = Number.isFinite(layout.daylightLongest) ? evalClamp01(layout.daylightLongest) : null;
  const maxTravel = Number.isFinite(layout.maxTravel) ? layout.maxTravel : layout.maxTravel === Infinity ? Infinity : null;
  // Travel remains visible in Data, but contributes neither a cutoff nor a
  // liveability score. The separate stair-load penalty implements the 25-
  // apartment social-cohesion preference without making it a hard failure.
  const travelScore = null;
  const communityScore = !access.applicable ? null : access.entranceCount ? evalClamp01(1 / (1 + access.communityExcess / Math.max(1, aptCount))) : 0;
  const liveabilityScore = evalWeightedMean([
    { value: daylight, weight: 1 }, { value: communityScore, weight: 1 },
  ]);
  const escapeMetrics = evaluateEscapePenalty(layout);
  const stairLoadPenalty = stairDistribution.stairLoadScore === null ? 0 : STAIR_LOAD_PENALTY_MAX * (1 - stairDistribution.stairLoadScore);
  const weightedScore = 100 * evalClamp01(
    EVALUATION_WEIGHTS.program * programScore + EVALUATION_WEIGHTS.efficiency * efficiencyScore +
    EVALUATION_WEIGHTS.leftover * leftoverScore + EVALUATION_WEIGHTS.structure * structureScore +
    EVALUATION_WEIGHTS.coreCost * coreCostScore + EVALUATION_WEIGHTS.liveability * liveabilityScore
  );
  const totalScore = Math.max(0, weightedScore - escapeMetrics.escapePenalty - stairLoadPenalty);

  layout.evaluation = {
    version: 4, weightedScore, totalScore, designScore: design.totalScore, weights: { ...EVALUATION_WEIGHTS },
    ...escapeMetrics, stairLoadPenalty, stairAptLimit: STAIR_APT_LIMIT,
    programScore, baseProgramScore: design.programScore, apartmentCountScore, targetAptCount,
    efficiencyScore, leftoverScore, structureScore, coreCostScore, liveabilityScore,
    aptCount, aptTotal, commTotal, otherTotal, grossArea, efficiency, worstFloorEfficiency,
    floorEfficiencies: floorMetrics.map((floor) => ({ level: floor.level, efficiency: floor.efficiency })),
    circulationRatio, residualRatio, leftoverRatio: residualRatio, leftoverArea: otherTotal,
    circulationScore, residualScore: leftoverScore,
    residualCount: residualRegionCount, residualRectangleCount: residualRects.length,
    polygonResidualRegions, polygonSmallResidualRegions, residualCountIsMinimum: !!layout.polygonMode,
    smallResidualCount,
    stairCount, liftCount, entranceCount: access.entranceCount,
    coreCostUnits, coreCostPerApartment,
    coreTypeCount: coreRepetition.typeCount, coreRepetitionScore: coreRepetition.score, coreTypes: coreRepetition.types,
    circulationTypeCount: circulationRepetition.typeCount, circulationRepetitionScore: circulationRepetition.score,
    circulationTypes: circulationRepetition.types,
    ...access, communityLimit: COMMUNITY_APT_LIMIT, communityScore,
    ...stairDistribution,
    daylight, maxTravel, travelScore,
  };
  return layout.evaluation;
}

function failedHardCheckCount(layout) {
  return layout.checks.filter((check) => !check.info && !check.ok).length;
}

function compareRankedLayouts(a, b) {
  const preferredMode = preferredWallAlignmentActive(a.layout) || preferredWallAlignmentActive(b.layout);
  const priorityA = designPriorityScores(a.layout.design, preferredMode);
  const priorityB = designPriorityScores(b.layout.design, preferredMode);
  return Number(b.layout.feasible) - Number(a.layout.feasible) ||
    a.failedChecks - b.failedChecks ||
    Number(!!b.layout.multiWing) - Number(!!a.layout.multiWing) ||
    priorityB.rank - priorityA.rank ||
    b.layout.evaluation.totalScore - a.layout.evaluation.totalScore ||
    a.layout.evaluation.leftoverRatio - b.layout.evaluation.leftoverRatio ||
    b.layout.design.totalScore - a.layout.design.totalScore ||
    b.layout.efficiency - a.layout.efficiency ||
    a.layout.seed - b.layout.seed;
}

function rankLayouts(pool) {
  return pool.map((layout) => ({ layout, failedChecks: failedHardCheckCount(layout) })).sort(compareRankedLayouts);
}

// The evolvable genome is the generator's unsigned 32-bit seed. Uniform
// crossover mixes parental bits; mutation flips one to three bits. This creates
// new deterministic design variants without claiming to recombine floorplan genes.
function crossoverSeeds(parentA, parentB, rand) {
  const maskA = Math.floor(rand() * 4294967296) >>> 0;
  const maskB = Math.floor(rand() * 4294967296) >>> 0;
  const mask = (maskA ^ maskB) >>> 0;
  return ((parentA & mask) | (parentB & ~mask)) >>> 0;
}

function mutateSeed(seed, rand) {
  let mutated = seed >>> 0;
  const flips = 1 + Math.floor(rand() * 3);
  for (let index = 0; index < flips; index++) {
    mutated = (mutated ^ (1 << Math.floor(rand() * 32))) >>> 0;
  }
  return mutated;
}

function tournamentParent(ranked, rand) {
  const parentPoolSize = Math.max(1, Math.ceil(ranked.length * 0.5));
  let best = null;
  for (let index = 0; index < 3; index++) {
    const entry = ranked[Math.floor(rand() * parentPoolSize)];
    if (!best || compareRankedLayouts(entry, best) < 0) best = entry;
  }
  return best.layout;
}

function breedUniqueSeed(parentA, parentB, rand, usedSeeds) {
  for (let attempt = 0; attempt < 64; attempt++) {
    const child = mutateSeed(crossoverSeeds(parentA.seed, parentB.seed, rand), rand);
    if (!usedSeeds.has(child)) return child;
  }
  let fallback = (parentA.seed ^ parentB.seed ^ 0x9e3779b9 ^ Math.floor(rand() * 4294967296)) >>> 0;
  while (usedSeeds.has(fallback)) fallback = (fallback + 0x6d2b79f5) >>> 0;
  return fallback;
}

function generateDesignCandidates({ bars, floorsN, typology, baseSeed, modular, endApts = true, program = DEFAULT_PROGRAM, count = 32, generations = 1, snapGrid = true, liftEnabled = true,
  layoutSystem = null, gridSize = DEFAULT_GRID, allowedWidths = null, allowedDepths = null, preferredWidths = null, targetAptCount = null, prototypeSides = null, prototypeTopology = null, cornerStairMerge = true,
  outlines = null, outlineFloorHeight = FLOOR_H }) {
  const categories = normalizeProgram(program);
  const exactPolygonModel = outlines === null || outlines === undefined ? null : prepareExactPolygonModel(outlines, outlineFloorHeight, prototypeSides === true);
  const cornerVariantsEnabled = !exactPolygonModel && cornerStairMerge && cornerOptimizationEligible({ bars, floorsN, typology, modular, endApts, program: categories, layoutSystem });
  const requestedCandidateCount = Math.max(1, Math.min(128, Math.round(Number(count) || 1)));
  const requestedGenerationCount = Math.max(1, Math.min(MAX_GENERATIONS, Math.round(Number(generations) || 1)));
  const candidateCount = exactPolygonModel ? Math.min(EXACT_POLYGON_MAX_CANDIDATES, requestedCandidateCount) : requestedCandidateCount;
  const generationCount = exactPolygonModel ? Math.min(EXACT_POLYGON_MAX_GENERATIONS, requestedGenerationCount) : requestedGenerationCount;
  const plannedEvaluationCount = candidateCount * generationCount + (cornerVariantsEnabled ? candidateCount : 0);
  if (plannedEvaluationCount > MAX_PLANNED_EVALUATIONS) {
    throw new Error(`Population × generations must not exceed ${MAX_PLANNED_EVALUATIONS} planned evaluations.`);
  }
  const base = Number(baseSeed) >>> 0;
  const eliteCountPerGeneration = Math.min(candidateCount, Math.max(1, Math.floor(candidateCount * 0.2)));
  const generationHistory = [];
  const evaluatedSeeds = new Set();
  let evaluatedCount = 0;
  let internalEvaluationCount = 0;
  let pool = [];
  let ranked = [];

  const makeLayout = (seed, generation, geneticOrigin, parentSeeds = []) => {
    const layout = exactPolygonModel
      ? generateExactPolygonLayout({ model: exactPolygonModel, typology, seed, modular, endApts, program: categories, snapGrid, liftEnabled,
        layoutSystem: layoutSystem || (modular ? "legacy" : "free"), gridSize, allowedWidths: allowedWidths || [], allowedDepths: allowedDepths || [],
        preferredWidths: preferredWidths || [], targetAptCount })
      : generate({ bars, floorsN, typology, seed, modular, endApts, program: categories, snapGrid, liftEnabled,
        layoutSystem, gridSize, allowedWidths, allowedDepths, preferredWidths, prototypeSides, prototypeTopology, cornerStairMerge: false });
    evaluateLayoutEvaluation(layout, categories, { targetAptCount });
    internalEvaluationCount += exactPolygonModel ? (layout.polygonEvaluationCount || 1) : 1;
    layout.generation = generation;
    layout.geneticOrigin = geneticOrigin;
    layout.parentSeeds = [...parentSeeds];
    layout.elite = false;
    evaluatedSeeds.add(layout.seed);
    evaluatedCount++;
    return layout;
  };

  const recordGeneration = (generation, newEvaluations) => {
    const bestEntry = ranked[0];
    const bestLayout = bestEntry.layout;
    generationHistory.push({
      generation: generation + 1,
      populationSize: pool.length,
      newEvaluations,
      totalEvaluations: evaluatedCount,
      internalTotalEvaluations: internalEvaluationCount,
      feasibleCount: pool.filter((layout) => layout.feasible).length,
      bestSeed: bestLayout.seed,
      bestFeasible: bestLayout.feasible,
      bestFailedChecks: bestEntry.failedChecks,
      bestEvaluationScore: bestLayout.evaluation.totalScore,
      bestWeightedScore: bestLayout.evaluation.weightedScore,
      bestLeftoverRatio: bestLayout.evaluation.leftoverRatio,
      bestDesignScore: bestLayout.design.totalScore,
      bestEfficiency: bestLayout.efficiency,
    });
  };

  for (let index = 0; index < candidateCount; index++) {
    const seed = (base + index * 7919) >>> 0;
    pool.push(makeLayout(seed, 0, "initial"));
  }
  ranked = rankLayouts(pool);
  recordGeneration(0, candidateCount);

  for (let generation = 1; generation < generationCount; generation++) {
    const elites = ranked.slice(0, eliteCountPerGeneration).map((entry) => entry.layout);
    elites.forEach((layout) => { layout.elite = true; });
    const next = [...elites];
    const usedSeeds = new Set([...evaluatedSeeds, ...next.map((layout) => layout.seed)]);
    const rand = mulberry32((base ^ Math.imul(generation, 0x9e3779b9) ^ 0x85ebca6b) >>> 0);
    const offspringCount = Math.max(1, candidateCount - eliteCountPerGeneration);
    for (let index = 0; index < offspringCount; index++) {
      const parentA = tournamentParent(ranked, rand);
      const parentB = tournamentParent(ranked, rand);
      const seed = breedUniqueSeed(parentA, parentB, rand, usedSeeds);
      usedSeeds.add(seed);
      next.push(makeLayout(seed, generation, "crossover + mutation", [parentA.seed, parentB.seed]));
    }
    ranked = rankLayouts(next).slice(0, candidateCount);
    pool = ranked.map((entry) => entry.layout);
    recordGeneration(generation, offspringCount);
  }

  let cornerVariantsGenerated = 0, cornerVariantsAdded = 0;
  if (cornerVariantsEnabled) {
    const baselinePool = [...pool];
    const optimizedPool = [];
    for (const layout of baselinePool) {
      layout.cornerVariant = false;
      layout.candidateId = `${layout.seed}:base`;
      const optimized = generate({ bars, floorsN, typology, seed: layout.seed, modular, endApts, program: categories, snapGrid, liftEnabled,
        layoutSystem, gridSize, allowedWidths, allowedDepths, preferredWidths, prototypeSides, prototypeTopology, cornerStairMerge: true });
      cornerVariantsGenerated++;
      evaluatedCount++;
      evaluateLayoutEvaluation(optimized, categories, { targetAptCount });
      const changed = optimized.cornerMerge && ["optimized", "best-capped"].includes(optimized.cornerMerge.status) &&
        ((optimized.cornerMerge.netRemoved || 0) > 0 || (optimized.cornerMerge.relocated || []).length > 0);
      if (!changed) continue;
      optimized.generation = layout.generation;
      optimized.geneticOrigin = layout.geneticOrigin || "initial";
      optimized.parentSeeds = [...(layout.parentSeeds || [])];
      optimized.elite = layout.elite;
      optimized.cornerVariant = true;
      optimized.candidateId = `${layout.seed}:corner`;
      optimized.cornerVariantOf = layout.seed;
      optimizedPool.push(optimized);
      cornerVariantsAdded++;
    }
    pool = [...baselinePool, ...optimizedPool];
  }

  const finalRanked = rankLayouts(pool);
  const summaries = finalRanked.map((entry, index) => ({
    rank: index + 1,
    seed: entry.layout.seed,
    generation: entry.layout.generation ?? 0,
    geneticOrigin: entry.layout.geneticOrigin || "initial",
    parentSeeds: entry.layout.parentSeeds || [],
    elite: !!entry.layout.elite,
    ...(cornerVariantsEnabled ? { candidateId: entry.layout.candidateId, cornerVariant: !!entry.layout.cornerVariant, cornerStatus: entry.layout.cornerMerge?.status || null } : {}),
    typology: entry.layout.typology,
    label: entry.layout.label,
    polygonMode: !!entry.layout.polygonMode,
    polygonStrategy: entry.layout.polygonStrategy || null,
    polygonWingCounts: entry.layout.polygonWingCounts || null,
    multiWing: !!entry.layout.multiWing,
    polygonEvaluationCount: entry.layout.polygonEvaluationCount ?? null,
    feasible: entry.layout.feasible,
    failedChecks: entry.failedChecks,
    failureReasons: entry.layout.checks.filter((check) => !check.info && !check.ok).map((check) => ({ label: check.label, detail: check.detail })),
    aptCount: entry.layout.aptCount,
    efficiency: entry.layout.efficiency,
    totalScore: entry.layout.design.totalScore,
    evaluationScore: entry.layout.evaluation.totalScore,
    evaluationWeightedScore: entry.layout.evaluation.weightedScore,
    escapePenalty: entry.layout.evaluation.escapePenalty,
    escapeFailureCount: entry.layout.evaluation.escapeFailureCount,
    escapeTravelExcess: entry.layout.evaluation.escapeTravelExcess,
    evaluationProgramScore: entry.layout.evaluation.programScore,
    efficiencyScore: entry.layout.evaluation.efficiencyScore,
    leftoverScore: entry.layout.evaluation.leftoverScore,
    structureScore: entry.layout.evaluation.structureScore,
    coreCostScore: entry.layout.evaluation.coreCostScore,
    liveabilityScore: entry.layout.evaluation.liveabilityScore,
    circulationRatio: entry.layout.evaluation.circulationRatio,
    residualRatio: entry.layout.evaluation.residualRatio,
    leftoverRatio: entry.layout.evaluation.leftoverRatio,
    leftoverArea: entry.layout.evaluation.leftoverArea,
    worstFloorEfficiency: entry.layout.evaluation.worstFloorEfficiency,
    stairCount: entry.layout.evaluation.stairCount,
    liftCount: entry.layout.evaluation.liftCount,
    entranceCount: entry.layout.evaluation.entranceCount,
    maxApartmentsPerEntrance: entry.layout.evaluation.maxApartmentsPerEntrance,
    maxApartmentsPerStair: entry.layout.evaluation.maxApartmentsPerStair,
    averageApartmentsPerStair: entry.layout.evaluation.averageApartmentsPerStair,
    stairCommunityExcess: entry.layout.evaluation.stairCommunityExcess,
    stairLoadPenalty: entry.layout.evaluation.stairLoadPenalty,
    stairAptLimit: entry.layout.evaluation.stairAptLimit,
    selectedGravityNodes: entry.layout.stairPlacement?.selectedGravityNodes ?? null,
    innerCorners: entry.layout.stairPlacement?.innerCorners?.length ?? null,
    programScore: entry.layout.design.programScore,
    mixScore: entry.layout.design.mixScore,
    sizeScore: entry.layout.design.sizeScore,
    alignmentScore: entry.layout.design.alignmentScore,
    repetitionScore: entry.layout.design.repetitionScore,
    verticalTypeScore: entry.layout.design.verticalTypeScore ?? null,
    verticalTypeApplicable: !!entry.layout.design.verticalTypeApplicable,
    verticalTypeEntranceExceptions: entry.layout.design.verticalTypeEntranceExceptions ?? 0,
    preferredSeparatingAlignment: entry.layout.design.preferredSeparatingAlignment ?? null,
  }));
  const search = {
    baseSeed: base,
    candidateCount: pool.length,
    populationSize: candidateCount,
    generationCount,
    requestedCandidateCount,
    requestedGenerationCount,
    plannedEvaluationCount,
    evaluatedCount,
    internalEvaluationCount,
    polygonMode: !!exactPolygonModel,
    polygonCandidateCap: exactPolygonModel ? EXACT_POLYGON_MAX_CANDIDATES : null,
    polygonGenerationCap: exactPolygonModel ? EXACT_POLYGON_MAX_GENERATIONS : null,
    polygonLevelCount: exactPolygonModel ? exactPolygonModel.levels.length : null,
    polygonOutlineAreaTotal: exactPolygonModel ? exactPolygonModel.levels.reduce((sum, level) => sum + level.outline.area, 0) : null,
    continuousSides: exactPolygonModel ? !!exactPolygonModel.continuousSides : !!prototypeSides,
    geometricSideCount: exactPolygonModel?.geometricSideCount ?? null,
    nonOrthogonalSideCount: exactPolygonModel?.nonOrthogonalSideCount ?? null,
    continuousSideCandidateCount: exactPolygonModel?.continuousSideCandidateCount ?? null,
    multiWingSetCount: exactPolygonModel?.multiWingSetCount ?? null,
    commonMultiWingSetCount: exactPolygonModel?.commonMultiWingSetCount ?? null,
    maxWingsPerLevel: exactPolygonModel ? EXACT_POLYGON_MAX_WINGS_PER_LEVEL : null,
    evaluatedSeedCount: evaluatedSeeds.size,
    eliteCountPerGeneration,
    generationHistory,
    feasibleCount: pool.filter((layout) => layout.feasible).length,
    endApts,
    snapGrid,
    liftEnabled,
    layoutSystem: pool[0]?.layoutSystem || layoutSystem || (modular ? "legacy" : "free"),
    gridSize: pool[0]?.gridSize || gridSize,
    allowedWidths: pool[0]?.allowedWidths || [],
    allowedDepths: pool[0]?.allowedDepths || [],
    preferredWidths: pool[0]?.preferredWidths || [],
    targetAptCount,
    ...(cornerVariantsEnabled ? { cornerVariantsEnabled: true, baselineCandidateCount: candidateCount, cornerVariantsGenerated, cornerVariantsAdded } : {}),
  };
  pool.forEach((layout) => { layout.candidateSummaries = summaries; layout.search = search; });
  return { best: finalRanked[0].layout, pool, summaries, search };
}
// Exposed geometric sides for axis-aligned rectangular wing unions.
// Generation remains experimental until the drawn access and coverage audits pass.
function geometricSideEpsilon() { return 1e-6; }

function subtractGeometricIntervals(start, end, cuts) {
  const eps = geometricSideEpsilon();
  const sorted = cuts.map((cut) => ({
    start: Math.max(start, Math.min(end, cut.start)),
    end: Math.max(start, Math.min(end, cut.end)),
  })).filter((cut) => cut.end > cut.start + eps).sort((a, b) => a.start - b.start || a.end - b.end);
  const merged = [];
  for (const cut of sorted) {
    const last = merged[merged.length - 1];
    if (last && cut.start <= last.end + eps) last.end = Math.max(last.end, cut.end);
    else merged.push({ ...cut });
  }
  const result = [];
  let cursor = start;
  for (const cut of merged) {
    if (cut.start > cursor + eps) result.push({ start: cursor, end: Math.min(cut.start, end) });
    cursor = Math.max(cursor, cut.end);
  }
  if (cursor < end - eps) result.push({ start: cursor, end });
  return result.filter((segment) => segment.end - segment.start > eps);
}

function extractGeometricSides(bars) {
  const eps = geometricSideEpsilon();
  const edges = [];
  bars.forEach((bar, barIndex) => {
    const angle = Number(bar.angle) || 0;
    if (Math.abs(angle) > eps) return;
    edges.push(
      { barIndex, edge: "minZ", axis: "x", fixed: bar.z, inward: 1, start: bar.x, end: bar.x + bar.w },
      { barIndex, edge: "maxZ", axis: "x", fixed: bar.z + bar.d, inward: -1, start: bar.x, end: bar.x + bar.w },
      { barIndex, edge: "minX", axis: "z", fixed: bar.x, inward: 1, start: bar.z, end: bar.z + bar.d },
      { barIndex, edge: "maxX", axis: "z", fixed: bar.x + bar.w, inward: -1, start: bar.z, end: bar.z + bar.d },
    );
  });
  const exposed = [];
  for (const edge of edges) {
    const own = bars[edge.barIndex];
    const cuts = [];
    bars.forEach((other, otherIndex) => {
      if (otherIndex === edge.barIndex || Math.abs(Number(other.angle) || 0) > eps) return;
      let covered = false;
      let start = 0, end = 0;
      if (edge.axis === "x") {
        start = Math.max(edge.start, other.x);
        end = Math.min(edge.end, other.x + other.w);
        covered = edge.edge === "minZ" ? Math.abs(other.z + other.d - edge.fixed) <= eps
          : Math.abs(other.z - edge.fixed) <= eps;
      } else {
        start = Math.max(edge.start, other.z);
        end = Math.min(edge.end, other.z + other.d);
        covered = edge.edge === "minX" ? Math.abs(other.x + other.w - edge.fixed) <= eps
          : Math.abs(other.x - edge.fixed) <= eps;
      }
      if (covered && end > start + eps) cuts.push({ start, end });
    });
    for (const segment of subtractGeometricIntervals(edge.start, edge.end, cuts)) {
      exposed.push({ ...edge, ...segment, floors: own.floors, bar: own });
    }
  }
  exposed.sort((a, b) => a.axis.localeCompare(b.axis) || a.fixed - b.fixed || a.inward - b.inward || a.start - b.start || a.end - b.end);
  const sides = [];
  for (const segment of exposed) {
    const last = sides[sides.length - 1];
    const compatible = last && last.axis === segment.axis && Math.abs(last.fixed - segment.fixed) <= eps &&
      last.inward === segment.inward && segment.start <= last.end + eps;
    if (compatible) {
      last.end = Math.max(last.end, segment.end);
      last.segments.push(segment);
    } else {
      sides.push({ axis: segment.axis, fixed: segment.fixed, inward: segment.inward,
        start: segment.start, end: segment.end, segments: [segment] });
    }
  }
  return sides.map((side, index) => ({
    ...side,
    id: `side-${index + 1}`,
    length: side.end - side.start,
    floors: [...new Set(side.segments.map((segment) => segment.floors ?? null))],
    barIndices: [...new Set(side.segments.map((segment) => segment.barIndex))],
  }));
}

function geometricSidePoint(side, t, offset = 0) {
  const value = side.start + t;
  return side.axis === "x"
    ? { x: value, z: side.fixed + side.inward * offset }
    : { x: side.fixed + side.inward * offset, z: value };
}
// Access-first short-end topologies for continuous geometric-side generation.
function prototypeTopologyChoice(rand) {
  const ticket = rand();
  if (ticket < 0.35) return "straight";
  if (ticket < 0.55) return "left";
  if (ticket < 0.75) return "right";
  return "T";
}

function prototypeComplementResiduals(vLen, units) {
  const residuals = [];
  let cursor = 0;
  const sorted = [...units].sort((a, b) => a.a - b.a);
  for (const unit of sorted) {
    if (unit.a > cursor + 0.05) residuals.push({ a: cursor, w: unit.a - cursor });
    cursor = Math.max(cursor, unit.a + unit.w);
  }
  if (cursor < vLen - 0.05) residuals.push({ a: cursor, w: vLen - cursor });
  return residuals;
}

function planEndZones(fullBars, wings, typology, modular, enabled, endRand, fixedZones, settings = {}, program = null) {
  if (!settings.prototypeSides || typology !== "corridor" || modular || fixedZones || !Array.isArray(program) || !program.length) {
    return basePlanEndZones(fullBars, wings, typology, modular, enabled, endRand, fixedZones, settings, program);
  }
  return fullBars.map((bar, bi) => {
    const w = wings[bi];
    const horizontal = w.horizontal;
    const desc = emptyEndDesc(bar, bi, horizontal);
    desc.prototypeSides = true;
    desc.vC = w.vC;
    desc.circW = w.corrW;
    if (!enabled || w.feasible === false) return desc;
    const aptD = 5;
    const circW = desc.circW;
    const makeZone = (atStart) => {
      if (!shortEndExposed(bar, horizontal, atStart, fullBars) || endRand() >= END_APT_CHANCE) return null;
      let topology = settings.prototypeTopology || prototypeTopologyChoice(endRand);
      // Two landing stairs centred 1.5 m from opposite facade edges need an
      // 18 m facade to satisfy the existing 15 m separation hard check.
      // This only filters adaptive proposals; forced test variants still fail.
      if (!settings.prototypeTopology && topology === "T" && desc.vLen < MIN_STAIR_GAP + STAIR_W - 1e-9) {
        topology = endRand() < 0.5 ? "left" : "right";
      }
      if (topology === "straight") {
        const deadEnd = Math.max(w.vC, desc.vLen - w.vC);
        const zone = makeDimensionAdaptedCorridorZone(desc, w, atStart, deadEnd, aptD, circW, endRand, program, settings);
        return zone ? { ...zone, topology } : null;
      }
      const range = topology === "left"
        ? { start: 0, end: Math.min(desc.vLen, w.vC + circW / 2) }
        : topology === "right"
          ? { start: Math.max(0, w.vC - circW / 2), end: desc.vLen }
          : { start: 0, end: desc.vLen };
      const length = range.end - range.start;
      if (length < 3 - 1e-9) return null;
      const split = splitProgramWidths(endRand, length, false, 3, aptD, program, settings);
      let widths = split.widths;
      if (!widths.length) return null;
      let used = sumDimensions(widths);
      if (used < length - 1e-9) {
        widths[widths.length - 1] = Number((widths[widths.length - 1] + length - used).toFixed(3));
        used = length;
      }
      const start = range.start + Math.max(0, (length - used) / 2);
      if (settings.snapGrid !== false && widths.length > 1) {
        widths = snapWidthsToStructuralGrid(widths, start, desc.fullBar, desc.horizontal, "v", 3, gridSizeFor(settings));
      }
      const units = [];
      let cursor = start;
      widths.forEach((width) => { units.push({ a: cursor, w: width }); cursor += width; });
      const deadEnd = topology === "left" ? w.vC : topology === "right" ? desc.vLen - w.vC : Math.max(w.vC, desc.vLen - w.vC);
      if (deadEnd > DEAD_END + 1e-9) return null;
      return { atStart, mode: "branch", topology, aptD, circW, zoneD: aptD + circW,
        units, residuals: prototypeComplementResiduals(desc.vLen, units), deadEnd, branchRange: range };
    };
    desc.start = makeZone(true);
    desc.end = makeZone(false);
    let startD = desc.start ? desc.start.zoneD : 0;
    let endD = desc.end ? desc.end.zoneD : 0;
    if (desc.uLen - startD - endD < MIN_CENTRAL_U && desc.end) { desc.end = null; endD = 0; }
    if (desc.uLen - startD - endD < MIN_CENTRAL_U && desc.start) { desc.start = null; startD = 0; }
    const central = { ...bar };
    if (horizontal) { central.x += startD; central.w -= startD + endD; }
    else { central.z += startD; central.d -= startD + endD; }
    desc.centralBar = central;
    return desc;
  });
}

function endLocalRects(desc, zone, typology) {
  const rects = baseEndLocalRects(desc, zone, typology);
  if (!desc.prototypeSides || zone.mode !== "branch" || !zone.branchRange) return rects;
  return rects.map((rect) => rect.kind === typology && rect.end
    ? { ...rect, v: zone.branchRange.start, dv: zone.branchRange.end - zone.branchRange.start }
    : rect);
}

function linkEndZones(wings, node, edge, doorKeys, circulationKeys = null, candidateKeys = null) {
  if (!wings.some((w) => w.endDesc?.prototypeSides)) {
    return baseLinkEndZones(wings, node, edge, doorKeys, circulationKeys);
  }
  for (const w of wings) {
    const desc = w.endDesc;
    if (!desc) continue;
    for (const zone of [desc.start, desc.end]) {
      if (!zone) continue;
      if (!desc.prototypeSides) {
        baseLinkEndZones([{ ...w, endDesc: { ...desc, start: zone.atStart ? zone : null, end: zone.atStart ? null : zone } }], node, edge, doorKeys, circulationKeys);
        continue;
      }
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
      // Branch landings are drawn explicitly by prototypeEndStairRects(). Do not
      // also offer them to the legacy placer, which clamps them onto the spine.
      edge(baseKey, junctionKey, zone.circW / 2);
      const range = zone.branchRange || { start: 0, end: desc.vLen };
      const vs = new Set([range.start, range.end, w.vC]);
      zone.units.forEach((unit) => vs.add(unit.a + unit.w / 2));
      const sorted = [...vs].filter((v) => v >= range.start - 1e-9 && v <= range.end + 1e-9)
        .sort((a, b) => a - b).filter((v, i, arr) => i === 0 || v - arr[i - 1] > 0.05);
      let prevKey = null;
      let prevV = null;
      const branchKeys = [];
      for (const v of sorted) {
        const k = node(endWorld(desc, junctionU, v));
        branchKeys.push({ v, k });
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

function endStats(endPlan) {
  const base = baseEndStats(endPlan);
  if (!endPlan.some((desc) => desc.prototypeSides)) return base;
  const zones = endPlan.flatMap((desc) => [desc.start, desc.end]).filter(Boolean);
  const count = (topology) => zones.filter((zone) => zone.topology === topology).length;
  return { ...base, straight: count("straight"), left: count("left"), right: count("right"), T: count("T"),
    topologies: zones.map((zone) => zone.topology || (zone.mode === "direct" ? "straight" : "branch")) };
}

function prototypeEndStairRects(base, bars) {
  const added = [], skipped = [];
  const endPlan = base.access?.endZones || [];
  const existing = base.rects.filter((rect) => ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core"].includes(rect.kind) && !rect.overlay);
  for (const desc of endPlan) {
    if (!desc.prototypeSides) continue;
    for (const zone of [desc.start, desc.end]) {
      if (!zone || zone.mode !== "branch" || !zone.branchRange) continue;
      const deadEnds = [];
      if (zone.topology === "left" || zone.topology === "T") deadEnds.push(zone.branchRange.start);
      if (zone.topology === "right" || zone.topology === "T") deadEnds.push(zone.branchRange.end);
      for (const v of deadEnds) {
        const v0 = Math.abs(v - zone.branchRange.start) < 1e-9 ? v : v - Math.min(STAIR_W, zone.branchRange.end - zone.branchRange.start);
        const portalD = Math.max(0, Math.min(PORTAL_D, zone.aptD - BLOCK_D));
        if (portalD <= 0.05 || zone.branchRange.end - zone.branchRange.start < STAIR_W - 1e-9) { skipped.push({ bar: desc.bar, topology: zone.topology, reason: "dimensions" }); continue; }
        const local = zone.atStart
          ? [{ u: 0, v: v0, wu: BLOCK_D, dv: Math.min(STAIR_W, zone.branchRange.end - v0), kind: "stair", label: "S" },
             { u: BLOCK_D, v: v0, wu: portalD, dv: Math.min(STAIR_W, zone.branchRange.end - v0), kind: "portal", label: "P" }]
          : [{ u: desc.uLen - BLOCK_D, v: v0, wu: BLOCK_D, dv: Math.min(STAIR_W, zone.branchRange.end - v0), kind: "stair", label: "S" },
             { u: desc.uLen - zone.aptD, v: v0, wu: portalD, dv: Math.min(STAIR_W, zone.branchRange.end - v0), kind: "portal", label: "P" }];
        const world = mapRects(desc.fullBar, desc.horizontal, local);
        const conflict = world.some((rect) => existing.some((other) => overlapBox(rect, other).area > 0.05) || added.some((other) => overlapBox(rect, other).area > 0.05));
        if (conflict) { skipped.push({ bar: desc.bar, topology: zone.topology, reason: "access overlap" }); continue; }
        added.push(...world);
      }
    }
  }
  return { added, skipped };
}

function prototypeCleanResult(base, bars, rects, needLift, settings, metadata = {}) {
  const apartments = rects.filter((rect) => rect.kind === "apt" && !rect.overlay);
  const corridors = rects.filter((rect) => rect.kind === "corridor" && !rect.overlay);
  const minCorr = corridors.length ? Math.min(...corridors.map((rect) => Math.min(rect.w, rect.d))) : Infinity;
  const minDepth = apartments.length ? Math.min(...apartments.map((rect) => apartmentDepth(rect))) : Infinity;
  const liftCheck = base.checks.find((check) => check.label.startsWith("Lift present") || check.label.startsWith("Lift not required")) ||
    { label: needLift ? "Lift present (optional setting)" : "Lift not required (≤ 10 m)", ok: true, detail: "prototype" };
  const removedDaylight = apartments.filter((rect) => !hasWindow(rect, bars)).length;
  return { ...base, rects, groundRects: undefined, feasible: true, maxTravel: 0,
    checks: [
      { label: "Escape travel (reported; no maximum)", ok: true, detail: "drawn audit pending" },
      { label: "Second escape direction (connected; no distance cap)", ok: true, detail: "drawn audit pending" },
      liftCheck,
      { label: `Corridor width ${MIN_CORR}–4 m`, ok: Number.isFinite(minCorr) && minCorr >= MIN_CORR - 1e-9 && minCorr <= 4 + 1e-9, detail: Number.isFinite(minCorr) ? `${round1(minCorr)} m` : "no corridor" },
      { label: `Apartment depth ≥ ${depthNormFor(settings, false, 5)} m`, ok: Number.isFinite(minDepth) && minDepth >= depthNormFor(settings, false, 5) - 1e-9, detail: Number.isFinite(minDepth) ? `${round1(minDepth)} m` : "no apartments" },
      { label: "Daylight: ≥1 edge 100% exterior on every apartment", ok: removedDaylight === 0, detail: removedDaylight ? `${removedDaylight} without exterior side` : "all units have a fully exterior side" },
      { label: "Geometric-side prototype", info: true, ok: true, detail: JSON.stringify(metadata) },
    ],
    note: `${base.note} Prototype access-first geometric-side generation.`,
    prototype: metadata,
  };
}

function genTypology(type, bars, floorsN, rand, modular, fixedAccess, endApts = true, endRand = rand, program = null, settings = {}) {
  const floorValues = bars.map((bar) => bar.floors ?? floorsN);
  const uniformFloors = floorValues.every((value) => value === floorValues[0]);
  if (!settings.prototypeSides || type !== "corridor" || modular || !Array.isArray(program) || !program.length || !uniformFloors) {
    return baseGenTypology(type, bars, floorsN, rand, modular, fixedAccess, endApts, endRand, program, settings);
  }
  const liftRequired = (maxFloors(bars, floorsN) - 1) * FLOOR_H > 10;
  const liftEnabled = settings.liftEnabled !== false;
  const needLift = liftRequired || liftEnabled;
  const typologySettings = { ...settings, liftRequired, liftEnabled, needLift };
  const fixed = fixedAccess && fixedAccess.kind === "corridor" ? fixedAccess : null;
  const groundRequired = settings.groundRequired ?? !fixed;
  const base = genCorridorJoined(bars, floorsN, rand, false, needLift, fixed, endApts, endRand, program, typologySettings);
  const customAccess = base.rects.filter((rect) => rect.label === "S-proto" || rect.label === "P-proto");
  const access = base.rects.filter((rect) => ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"].includes(rect.kind) && !rect.overlay);
  const sideGeneration = generateGeometricSideApartments(base, bars, access, program, typologySettings, endRand);
  const apartments = sideGeneration.apartments;
  const background = bars.map((bar) => ({ x: bar.x, z: bar.z, w: bar.w, d: bar.d, kind: "residual", label: "side prototype residual" }));
  const rects = [...access, ...apartments, ...background];
  const result = prototypeCleanResult(base, bars, rects, needLift, typologySettings,
    { model: "continuous-geometric-sides", endStairsAdded: customAccess.length / 2,
      topologies: base.endStats?.topologies || [], sides: sideGeneration.stats });
  const audited = auditSharedAccess(result, bars, groundRequired, typologySettings);
  if (!audited.feasible && settings.prototypeFallback && Number.isFinite(settings.prototypeSeed)) {
    const seed = Number(settings.prototypeSeed) >>> 0;
    const legacy = baseGenTypology(type, bars, floorsN, mulberry32(seed), modular, fixedAccess, endApts,
      mulberry32((seed ^ 0x85ebca6b) >>> 0), program,
      { ...typologySettings, prototypeSides: false, prototypeTopology: null, prototypeFallback: false });
    if (legacy.feasible) {
      legacy.prototype = { model: "legacy-feasibility-fallback", rejectedTopologies: audited.prototype?.topologies || [],
        rejectedChecks: audited.checks.filter((check) => !check.ok && !check.info).map((check) => check.label) };
      legacy.note = `${legacy.note} Continuous-side prototype was infeasible; retained the feasible same-seed legacy layout.`;
      return legacy;
    }
  }
  return audited;
}
// Continuous-geometric-side apartment generation.
function prototypeSideRect(side, start, end, depth) {
  const length = end - start;
  return side.axis === "x"
    ? { x: start, z: side.inward > 0 ? side.fixed : side.fixed - depth, w: length, d: depth }
    : { x: side.inward > 0 ? side.fixed : side.fixed - depth, z: start, w: depth, d: length };
}

function prototypeSideRuns(base, bars) {
  const sides = extractGeometricSides(bars);
  const endPlan = base.access?.endZones || [];
  const runs = [];
  for (const side of sides) {
    for (const segment of side.segments) {
      const bar = bars[segment.barIndex];
      if (!bar) continue;
      const horizontal = bar.w >= bar.d;
      const desc = endPlan.find((entry) => entry && entry.bar === segment.barIndex);
      const shortEdge = horizontal ? ["minX", "maxX"].includes(segment.edge) : ["minZ", "maxZ"].includes(segment.edge);
      if (shortEdge) {
        const atStart = horizontal ? segment.edge === "minX" : segment.edge === "minZ";
        const zone = desc && (atStart ? desc.start : desc.end);
        if (!zone || !desc.prototypeSides) continue;
        const origin = horizontal ? bar.z : bar.x;
        const vStart = segment.start - origin;
        const vEnd = segment.end - origin;
        const range = zone.mode === "branch" && zone.branchRange ? zone.branchRange : { start: 0, end: desc.vLen };
        const startLocal = Math.max(vStart, range.start);
        const endLocal = Math.min(vEnd, range.end);
        if (endLocal - startLocal < 3 - 1e-9) continue;
        runs.push({ sideId: side.id, axis: side.axis, fixed: side.fixed, inward: side.inward,
          start: origin + startLocal, end: origin + endLocal, depth: zone.aptD,
          kind: "end", topology: zone.topology || (zone.mode === "direct" ? "straight" : "branch"),
          barIndex: segment.barIndex, barIndices: [segment.barIndex], floors: bar.floors ?? null,
          directUnits: zone.mode === "direct" ? zone.units.map((unit) => ({ start: origin + unit.a, end: origin + unit.a + unit.w })) : null,
          isEnd: true });
        continue;
      }
      const central = desc?.centralBar || bar;
      const centralStart = horizontal ? central.x : central.z;
      const centralEnd = horizontal ? central.x + central.w : central.z + central.d;
      const start = Math.max(segment.start, centralStart);
      const end = Math.min(segment.end, centralEnd);
      if (end - start < 3 - 1e-9) continue;
      const depth = fixedModuleDepth(base.access, segment.barIndex) ?? (Math.min(bar.w, bar.d) - CORR_W) / 2;
      if (!(depth >= 5 - 1e-9)) continue;
      runs.push({ sideId: side.id, axis: side.axis, fixed: side.fixed, inward: side.inward,
        start, end, depth, kind: "long", topology: null, barIndex: segment.barIndex,
        barIndices: [segment.barIndex], floors: bar.floors ?? null, directUnits: null, isEnd: false });
    }
  }
  runs.sort((a, b) => a.sideId.localeCompare(b.sideId) || a.start - b.start || a.end - b.end);
  const merged = [];
  for (const run of runs) {
    const last = merged[merged.length - 1];
    const compatible = last && last.sideId === run.sideId && last.axis === run.axis &&
      Math.abs(last.fixed - run.fixed) < 1e-6 && last.inward === run.inward &&
      Math.abs(last.depth - run.depth) < 1e-6 && last.kind === run.kind &&
      last.topology === run.topology && last.floors === run.floors && !last.directUnits && !run.directUnits &&
      run.start <= last.end + 1e-6;
    if (compatible) {
      last.end = Math.max(last.end, run.end);
      last.barIndices = [...new Set([...last.barIndices, ...run.barIndices])];
    } else merged.push({ ...run, barIndices: [...run.barIndices] });
  }
  return { sides, runs: merged };
}

function prototypeOutsideArea(rect, bars) {
  let pieces = [{ ...rect }];
  for (const bar of bars) pieces = pieces.flatMap((piece) => subtractRect(piece, bar));
  return pieces.reduce((sum, piece) => sum + piece.w * piece.d, 0);
}

function generateGeometricSideApartments(base, bars, access, program, settings, rand) {
  const { sides, runs } = prototypeSideRuns(base, bars);
  const circulation = access.filter((rect) => ["corridor", "gallery", "core"].includes(rect.kind) && !rect.overlay);
  const blockers = access.filter((rect) => ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"].includes(rect.kind) && !rect.overlay);
  const apartments = [];
  const rejected = { outside: 0, overlap: 0, door: 0, daylight: 0, dimensions: 0 };
  const shuffled = [...runs];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const accept = (candidate, run) => {
    if (candidate.w < 3 - 1e-9 && candidate.d < 3 - 1e-9 || Math.min(candidate.w, candidate.d) < 3 - 1e-9) {
      rejected.dimensions++; return false;
    }
    if (prototypeOutsideArea(candidate, bars) > 0.01) { rejected.outside++; return false; }
    if (blockers.some((rect) => overlapBox(candidate, rect).area > 0.01) || apartments.some((rect) => overlapBox(candidate, rect).area > 0.01)) {
      rejected.overlap++; return false;
    }
    const doorWidth = Math.max(0, ...circulation.map((rect) => sharedEdgeMid(candidate, rect)?.length || 0));
    if (doorWidth < MIN_CORR - 1e-9) { rejected.door++; return false; }
    if (!hasWindow(candidate, bars)) { rejected.daylight++; return false; }
    apartments.push({ ...candidate, kind: "apt", label: "", facade: run.axis,
      side: run.inward > 0 ? "min" : "max", end: run.isEnd, geometricSideId: run.sideId,
      runKind: run.kind, topology: run.topology, source: "geometric-side" });
    return true;
  };
  for (const run of shuffled) {
    const side = { axis: run.axis, fixed: run.fixed, inward: run.inward };
    const band = prototypeSideRect(side, run.start, run.end, run.depth);
    const proposals = [];
    if (run.directUnits) {
      for (const unit of run.directUnits) {
        const start = Math.max(run.start, unit.start), end = Math.min(run.end, unit.end);
        if (end - start >= 3 - 1e-9) proposals.push({ start, end });
      }
    } else {
      const cuts = [];
      for (const blocker of [...blockers, ...apartments]) {
        if (overlapBox(band, blocker).area <= 0.01) continue;
        const start = run.axis === "x" ? blocker.x : blocker.z;
        const end = run.axis === "x" ? blocker.x + blocker.w : blocker.z + blocker.d;
        cuts.push({ start: Math.max(run.start, start), end: Math.min(run.end, end) });
      }
      const free = subtractGeometricIntervals(run.start, run.end, cuts);
      for (const interval of free) {
        const length = interval.end - interval.start;
        if (length < 3 - 1e-9) continue;
        const split = splitProgramWidths(rand, length, false, 3, run.depth, program, settings);
        let widths = split.widths;
        if (!widths.length) continue;
        if (settings.snapGrid !== false && widths.length > 1) {
          widths = snapWidthsToStructuralGrid(widths, interval.start, { x: 0, z: 0, w: 1, d: 1 }, true, "u", 3, gridSizeFor(settings));
        }
        let cursor = interval.start;
        widths.forEach((width) => { proposals.push({ start: cursor, end: cursor + width }); cursor += width; });
      }
    }
    for (const proposal of proposals) {
      const candidate = prototypeSideRect(side, proposal.start, proposal.end, run.depth);
      accept(candidate, run);
    }
  }
  return { apartments, sides, runs, rejected,
    stats: { geometricSides: sides.length, sideRuns: runs.length, shuffledRuns: shuffled.length,
      apartments: apartments.length, endApartments: apartments.filter((rect) => rect.end).length,
      longApartments: apartments.filter((rect) => !rect.end).length, rejected } };
}

// Hard vertical continuity audit for the drawn stair rectangles. Every upper
// stair must have a one-to-one matching shaft on the immediately lower level;
// chaining those matches is what guarantees a route down to level 0.
function auditStairGroundContinuity(floors) {
  const sorted = [...(floors || [])].sort((a, b) => a.level - b.level);
  const stairsAt = (floor) => (floor.rects || []).filter((rect) => rect.kind === "stair" && !rect.overlay);
  const missing = [];
  let compared = 0;
  const angleDistance = (a, b) => {
    const aa = normalizedAngleDegrees(a), bb = normalizedAngleDegrees(b);
    return Math.min(Math.abs(aa - bb), 360 - Math.abs(aa - bb));
  };
  const ground = sorted.find((floor) => floor.level === 0);
  if (!ground) missing.push({ level: 0, reason: "missing-ground-floor" });
  for (let index = 1; index < sorted.length; index++) {
    const upper = sorted[index], lower = sorted[index - 1];
    if (upper.level !== lower.level + 1) {
      missing.push({ level: upper.level, reason: "non-consecutive-level", upperLevel: upper.level, lowerLevel: lower.level });
      continue;
    }
    const lowerStairs = stairsAt(lower), upperStairs = stairsAt(upper);
    const adjacency = upperStairs.map((stair) => {
      const center = orientedCenter(stair);
      return lowerStairs.map((candidate, candidateIndex) => {
        const other = orientedCenter(candidate);
        const distance = Math.hypot(center.x - other.x, center.z - other.z);
        const matches = distance <= VERTICAL_EVAL_TOLERANCE + 1e-9 &&
          Math.abs(stair.w - candidate.w) <= 2 * EVAL_TYPE_TOLERANCE + 1e-9 &&
          Math.abs(stair.d - candidate.d) <= 2 * EVAL_TYPE_TOLERANCE + 1e-9 &&
          angleDistance(stair.angle, candidate.angle) <= 1e-6 &&
          orientedOverlapArea(stair, candidate) > 0.01;
        return { candidateIndex, distance, matches };
      }).filter((entry) => entry.matches).sort((a, b) => a.distance - b.distance || a.candidateIndex - b.candidateIndex)
        .map((entry) => entry.candidateIndex);
    });
    // Maximum bipartite matching prevents two upper rectangles from claiming
    // the same lower shaft when complex geometry puts candidates close together.
    const lowerMatch = new Map();
    const assign = (upperIndex, seen) => {
      for (const lowerIndex of adjacency[upperIndex]) {
        if (seen.has(lowerIndex)) continue;
        seen.add(lowerIndex);
        if (!lowerMatch.has(lowerIndex) || assign(lowerMatch.get(lowerIndex), seen)) {
          lowerMatch.set(lowerIndex, upperIndex);
          return true;
        }
      }
      return false;
    };
    upperStairs.forEach((stair, upperIndex) => {
      compared++;
      assign(upperIndex, new Set());
    });
    const matchedUpper = new Set(lowerMatch.values());
    upperStairs.forEach((stair, upperIndex) => {
      if (matchedUpper.has(upperIndex)) return;
      const center = orientedCenter(stair);
      missing.push({ level: upper.level, lowerLevel: lower.level, stairIndex: upperIndex,
        x: center.x, z: center.z, w: stair.w, d: stair.d, angle: normalizedAngleDegrees(stair.angle) });
    });
  }
  const groundStairs = ground ? stairsAt(ground).length : 0;
  const upperStairs = sorted.filter((floor) => floor.level > 0).reduce((sum, floor) => sum + stairsAt(floor).length, 0);
  return { ok: sorted.length > 0 && missing.length === 0, missing, compared,
    groundStairs, upperStairs, levels: sorted.length };
}

function stairContinuityDetail(audit) {
  if (audit.ok) return `${audit.compared} upper-stair comparisons matched one-to-one · ${audit.groundStairs} ground shaft${audit.groundStairs === 1 ? "" : "s"} · continuous chain to level 0`;
  const reasons = audit.missing.slice(0, 5).map((item) => item.reason
    ? item.reason.replace(/-/g, " ")
    : `L${item.lowerLevel} to L${item.level} at (${round1(item.x)}, ${round1(item.z)})`);
  return `${audit.missing.length} vertical break${audit.missing.length === 1 ? "" : "s"} · ${reasons.join(" · ")}${audit.missing.length > 5 ? " · …" : ""}`;
}

function corridorStairKey(stair) {
  return `${stair.bar}:${Number(stair.u).toFixed(3)}:${stair.side}`;
}
function remapAccessForUpperBand(access, lowerBand, upperBand) {
  if (!access) return null;
  const lowerToFull = new Map(lowerBand.active.map((full, local) => [local, full]));
  const fullToUpper = new Map(upperBand.active.map((full, local) => [full, local]));
  const remap = (entry) => {
    const full = lowerToFull.get(entry.bar);
    const bar = fullToUpper.get(full);
    if (!Number.isInteger(bar)) return null;
    const copy = { ...entry, bar };
    // Gallery stores its end-zone descriptor inside each wing. Reindex that
    // nested descriptor too, otherwise the next band can apply one wing's end
    // zone to another wing when the active subset changes.
    if (copy.endZone) copy.endZone = { ...copy.endZone, bar };
    return copy;
  };
  const remapped = (entries) => (entries || []).map(remap).filter(Boolean);
  if (access.kind === "corridor") return { ...access,
    stairs: remapped(access.stairs), moduleDepths: remapped(access.moduleDepths), endZones: remapped(access.endZones) };
  return { ...access, wings: remapped(access.wings) };
}
function accessInFullWingCoordinates(band, bandIndex) {
  const access = band.result && band.result.access;
  if (!access) return null;
  if (bandIndex === 0) return access;
  const remap = (entry) => {
    const copy = { ...entry, bar: band.active[entry.bar] };
    if (copy.endZone) copy.endZone = { ...copy.endZone, bar: copy.bar };
    return copy;
  };
  if (access.kind === "corridor") return { ...access,
    stairs: (access.stairs || []).map(remap).filter((entry) => Number.isInteger(entry.bar)),
    moduleDepths: (access.moduleDepths || []).map(remap).filter((entry) => Number.isInteger(entry.bar)),
    endZones: (access.endZones || []).map(remap).filter((entry) => Number.isInteger(entry.bar)) };
  return { ...access, wings: (access.wings || []).map(remap).filter((entry) => Number.isInteger(entry.bar)) };
}
function sharedCorridorAccess(bands) {
  const stairs = new Map(), moduleDepths = new Map(), endZones = new Map();
  bands.forEach((band, bandIndex) => {
    const access = accessInFullWingCoordinates(band, bandIndex);
    if (!access || access.kind !== "corridor") return;
    (access.stairs || []).forEach((stair) => {
      if (!Number.isInteger(stair.bar) || !Number.isFinite(Number(stair.u))) return;
      const key = corridorStairKey(stair);
      const previous = stairs.get(key);
      stairs.set(key, { ...stair, u: Number(stair.u), lift: !!(stair.lift || (previous && previous.lift)) });
    });
    (access.moduleDepths || []).forEach((entry) => { if (!moduleDepths.has(entry.bar)) moduleDepths.set(entry.bar, { ...entry }); });
    (access.endZones || []).forEach((entry) => { if (!endZones.has(entry.bar)) endZones.set(entry.bar, { ...entry }); });
  });
  return { kind: "corridor",
    stairs: [...stairs.values()].sort((a, b) => a.bar - b.bar || a.u - b.u || String(a.side).localeCompare(String(b.side))),
    moduleDepths: [...moduleDepths.values()].sort((a, b) => a.bar - b.bar),
    endZones: [...endZones.values()].sort((a, b) => a.bar - b.bar) };
}
function corridorAccessForBand(union, band) {
  const local = new Map(band.active.map((full, index) => [full, index]));
  const remap = (entry) => ({ ...entry, bar: local.get(entry.bar) });
  const inBand = (entry) => local.has(entry.bar);
  return { kind: "corridor",
    stairs: union.stairs.filter(inBand).map(remap),
    moduleDepths: union.moduleDepths.filter(inBand).map(remap),
    endZones: union.endZones.filter(inBand).map(remap) };
}
function sharedCorridorLiftAssignments(union, sourceBands, needed) {
  const count = union.stairs.length;
  const options = [];
  const seen = new Set();
  const add = (assignment) => {
    const normalized = union.stairs.map((stair, index) => !!assignment[index]);
    const key = normalized.map(Number).join("");
    if (!seen.has(key)) { seen.add(key); options.push(normalized); }
  };
  if (!needed || count === 0) { add(Array(count).fill(false)); return options; }
  add(union.stairs.map((stair) => !!stair.lift));
  sourceBands.forEach((band, bandIndex) => {
    const access = accessInFullWingCoordinates(band, bandIndex);
    if (!access || access.kind !== "corridor") return;
    const lifts = new Set((access.stairs || []).filter((stair) => stair.lift).map(corridorStairKey));
    add(union.stairs.map((stair) => lifts.has(corridorStairKey(stair))));
  });
  for (let index = 0; index < count; index++) add(union.stairs.map((stair, stairIndex) => stairIndex === index));
  // Small networks can need one lift in each disconnected component. Exhaustive
  // assignments are cheap there; larger networks use the deterministic proposals
  // above rather than exploding the candidate search.
  if (count <= 4) for (let mask = 0; mask < (1 << count); mask++) {
    add(union.stairs.map((stair, index) => !!(mask & (1 << index))));
  }
  return options.slice(0, 16);
}

// Rebuild split-level corridor bands around the union of the stairs required by
// every band. The same full-wing shaft set is then present on the ground floor
// and on every intermediate band, rather than only on the band that needed it.
function repairCorridorStairContinuity({ bars, floorsN, seed, modular, endApts, program, settings, systemId, bands, stackingCategories }) {
  const type = bands[0].result.typology;
  const union = sharedCorridorAccess(bands);
  const liftNeeded = settings.liftEnabled !== false || (maxFloors(bars, floorsN) - 1) * FLOOR_H > 10;
  const assignments = sharedCorridorLiftAssignments(union, bands, liftNeeded);
  let bestCandidate = null;
  for (const assignment of assignments) {
    const shared = { ...union, stairs: union.stairs.map((stair, index) => ({ ...stair, lift: !!assignment[index] })) };
    const nextBands = bands.map((band) => ({ ...band, active: [...band.active], levels: [...band.levels], bars: band.bars }));
    const baseSettings = { ...settings, freezeStairs: true, groundRequired: true };
    const baseOptions = Array.from({ length: SPLIT_LEVEL_CANDIDATES }, (_, attempt) => {
      const optionSeed = attempt === 0 ? (Number(seed) >>> 0) : (seed + attempt * 104729) >>> 0;
      const result = genTypology(type, nextBands[0].bars, floorsN, mulberry32(optionSeed), modular, shared,
        endApts, mulberry32((optionSeed ^ 0x85ebca6b) >>> 0), program, baseSettings);
      const supplierAudit = systemId === "supplier" ? supplierDimensionAudit([...(result.groundRects || []), ...result.rects], settings) : { ok: true };
      const failedChecks = result.checks.filter((check) => !check.info && !check.ok).length + (supplierAudit.ok ? 0 : 1);
      const feasible = result.feasible && supplierAudit.ok && result.checks.every((check) => check.info || check.ok);
      let designScore = 0;
      if (program) {
        const previewFloors = nextBands[0].levels.map((level) => ({ level, bars: nextBands[0].bars,
          rects: level === 0 && result.groundRects ? result.groundRects : result.rects }));
        designScore = evaluateLayoutDesign({ ...result, ...layoutSystemMetadata(settings), bars: nextBands[0].bars, floors: previewFloors }, program).totalScore;
      }
      return { result, failedChecks, feasible, designScore, attempt };
    }).sort((a, b) => Number(b.feasible) - Number(a.feasible) || a.failedChecks - b.failedChecks || b.designScore - a.designScore || a.attempt - b.attempt);
    nextBands[0].result = baseOptions[0].result;
    let designScoreTotal = baseOptions[0].designScore;
    for (let k = 1; k < nextBands.length; k++) {
      const band = nextBands[k], lowerBand = nextBands[k - 1];
      const lowerLevel = lowerBand.levels[lowerBand.levels.length - 1];
      const lowerFloor = { level: lowerLevel, bars: lowerBand.bars,
        rects: lowerLevel === 0 && lowerBand.result.groundRects ? lowerBand.result.groundRects : lowerBand.result.rects };
      const fixed = corridorAccessForBand(shared, band);
      const bandSettings = { ...settings, freezeStairs: true, groundRequired: false };
      const upperOptions = Array.from({ length: SPLIT_LEVEL_CANDIDATES }, (_, attempt) => {
        const optionSeed = attempt === 0 ? (Number(seed) >>> 0) : (seed + k * 7919 + attempt * 104729) >>> 0;
        const result = genTypology(type, band.bars, floorsN, mulberry32(optionSeed), modular, fixed, endApts,
          mulberry32((optionSeed ^ 0x85ebca6b) >>> 0), program, bandSettings);
        const upperFloor = { level: band.levels[0], rects: result.rects, bars: band.bars };
        const pairContinuity = auditStairGroundContinuity([lowerFloor, upperFloor]);
        const vertical = verticalWallAlignment(lowerFloor, upperFloor);
        const stacking = stackingCategories ? verticalTypeStacking(lowerFloor, upperFloor, stackingCategories) : { score: 0, applicable: false };
        const supplierAudit = systemId === "supplier" ? supplierDimensionAudit(result.rects, settings) : { ok: true };
        const failedChecks = result.checks.filter((check) => !check.info && !check.ok).length + (supplierAudit.ok ? 0 : 1) + (pairContinuity.ok ? 0 : 1);
        const feasible = result.feasible && supplierAudit.ok && pairContinuity.ok && result.checks.every((check) => check.info || check.ok);
        let designScore = 0, preferredWallScore = 0;
        if (program) {
          const design = evaluateLayoutDesign({ ...result, ...layoutSystemMetadata(settings), bars: band.bars, floors: [lowerFloor, upperFloor] }, program);
          designScore = design.totalScore;
          preferredWallScore = Number(design.preferredSeparatingAlignment) || 0;
        }
        const rankScore = systemId === "nl600" && settings.preferredWidths.length
          ? PREFERRED_STACKING_WEIGHT * stacking.score + (1 - PREFERRED_STACKING_WEIGHT) * preferredWallScore : stacking.score;
        return { result, vertical, stacking, preferredWallScore, rankScore, failedChecks, feasible, designScore, attempt };
      }).sort((a, b) => Number(b.feasible) - Number(a.feasible) || a.failedChecks - b.failedChecks ||
        b.rankScore - a.rankScore || b.vertical.score - a.vertical.score || b.designScore - a.designScore || a.attempt - b.attempt);
      const selected = upperOptions[0];
      band.result = selected.result;
      band.result.upperWallAlignment = selected.vertical.score;
      band.result.upperTypeStacking = selected.stacking.score;
      designScoreTotal += selected.designScore;
      if (stackingCategories) {
        const stacking = selected.stacking;
        band.result.checks.push({ label: "Vertical apartment-type stacking (soft)", info: true, ok: true,
          detail: stacking.applicable
            ? `${(stacking.score * 100).toFixed(1)}% of ${stacking.comparableArea.toFixed(1)} m² supported overlap · ${stacking.mismatchedUnits} mismatched · ${stacking.entranceExceptionUnits} entrance exceptions · ${stacking.unsupportedUnits} new/unsupported units`
            : "no supported apartment overlap with the floor below" });
      }
    }
    const floors = [];
    nextBands.forEach((band) => band.levels.forEach((level) => floors.push({ level, bars: band.bars,
      rects: level === 0 && band.result.groundRects ? band.result.groundRects : band.result.rects })));
    const continuity = auditStairGroundContinuity(floors);
    const supplierDimensionsOk = systemId !== "supplier" || supplierDimensionAudit(floors.flatMap((floor) => floor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay)), settings).ok;
    const failedChecks = nextBands.reduce((sum, band) => sum + band.result.checks.filter((check) => !check.info && !check.ok).length, 0) +
      (continuity.ok ? 0 : 1) + (supplierDimensionsOk ? 0 : 1);
    const feasible = continuity.ok && supplierDimensionsOk && nextBands.every((band) => band.result.feasible && band.result.checks.every((check) => check.info || check.ok));
    const candidate = { bands: nextBands, best: nextBands[0].result, floors, continuity, feasible, failedChecks,
      designScore: designScoreTotal, assignment };
    const assignmentKey = assignment.map(Number).join("");
    const bestKey = bestCandidate ? bestCandidate.assignment.map(Number).join("") : "";
    if (!bestCandidate || Number(candidate.feasible) > Number(bestCandidate.feasible) ||
      (candidate.feasible === bestCandidate.feasible && Number(candidate.continuity.ok) > Number(bestCandidate.continuity.ok)) ||
      (candidate.feasible === bestCandidate.feasible && candidate.continuity.ok === bestCandidate.continuity.ok && candidate.failedChecks < bestCandidate.failedChecks) ||
      (candidate.feasible === bestCandidate.feasible && candidate.continuity.ok === bestCandidate.continuity.ok && candidate.failedChecks === bestCandidate.failedChecks && candidate.designScore > bestCandidate.designScore) ||
      (candidate.feasible === bestCandidate.feasible && candidate.continuity.ok === bestCandidate.continuity.ok && candidate.failedChecks === bestCandidate.failedChecks && candidate.designScore === bestCandidate.designScore && assignmentKey < bestKey)) {
      bestCandidate = candidate;
    }
  }
  return bestCandidate;
}

// ---------------------------------------------------------------------------
// Exact per-level polygon outlines. The imported ring is never replaced by a
// bounding box. Generation is deliberately conservative: only fully contained,
// audited rectangles are infilled and the rest of the exact ring remains
// visible, measured leftover area. Non-rectangular infill is not guessed.
// ---------------------------------------------------------------------------
const EXACT_POLYGON_MAX_LEVELS = 12;
const EXACT_POLYGON_MAX_VERTICES = 64;
const EXACT_POLYGON_GENERATION_VERTICES = 24;
const EXACT_POLYGON_MAX_CANDIDATES = 12;
const EXACT_POLYGON_MAX_GENERATIONS = 2;
const EXACT_POLYGON_MAX_WINGS_PER_LEVEL = 4;
const EXACT_POLYGON_TOLERANCE = 0.000001;
const EXACT_POLYGON_FACADE_TOLERANCE = 0.0001; // Supplier corridor post-transform only: 0.1 mm covers observed sub-0.00005 m import rounding, not 1 mm gaps
const EXACT_POLYGON_WING_OVERLAP_TOLERANCE = 0.000001; // m²; only floating-point contact noise is ignored

function exactPolygonPoints(value) {
  const raw = Array.isArray(value) ? value : value?.points || value?.outline;
  if (!Array.isArray(raw)) throw new Error("Each level needs an outline array of [x, z] points.");
  return raw.map((point, index) => {
    const x = Number(Array.isArray(point) ? point[0] : point?.x);
    const z = Number(Array.isArray(point) ? point[1] : point?.z ?? point?.y);
    if (!Number.isFinite(x) || !Number.isFinite(z)) throw new Error(`Outline point ${index + 1} is not a finite [x, z] coordinate.`);
    if (Math.abs(x) > 1000000 || Math.abs(z) > 1000000) throw new Error(`Outline point ${index + 1} is outside the supported coordinate range.`);
    return { x, z };
  });
}
function exactPolygonArea(points) {
  return Math.abs(polygonSignedArea(points));
}
function exactPolygonBounds(points) {
  const minX = Math.min(...points.map((point) => point.x)), maxX = Math.max(...points.map((point) => point.x));
  const minZ = Math.min(...points.map((point) => point.z)), maxZ = Math.max(...points.map((point) => point.z));
  return { minX, minZ, maxX, maxZ, W: maxX - minX, D: maxZ - minZ };
}
function exactPolygonOrientation(a, b, c) {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
}
function exactPointOnSegment(point, a, b, tolerance = EXACT_POLYGON_TOLERANCE) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const length2 = dx * dx + dz * dz;
  if (length2 <= 1e-16) return Math.hypot(point.x - a.x, point.z - a.z) <= tolerance;
  const t = ((point.x - a.x) * dx + (point.z - a.z) * dz) / length2;
  if (t < -tolerance || t > 1 + tolerance) return false;
  return Math.abs(dx * (point.z - a.z) - dz * (point.x - a.x)) / Math.sqrt(length2) <= tolerance;
}
function exactPointInPolygon(point, points) {
  for (let index = 0; index < points.length; index++) {
    if (exactPointOnSegment(point, points[index], points[(index + 1) % points.length])) return true;
  }
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index++) {
    const a = points[index], b = points[previous];
    if ((a.z > point.z) !== (b.z > point.z) && point.x < (b.x - a.x) * (point.z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
function exactSegmentsProperlyIntersect(a, b, c, d) {
  const o1 = exactPolygonOrientation(a, b, c), o2 = exactPolygonOrientation(a, b, d);
  const o3 = exactPolygonOrientation(c, d, a), o4 = exactPolygonOrientation(c, d, b);
  // Orientation values scale with edge length. Convert the geometric tolerance
  // to each edge's units so a sub-micron round-off at a shared source vertex is
  // not reported as a real crossing, while any meaningful excursion still is.
  const epsAB = EXACT_POLYGON_TOLERANCE * Math.hypot(b.x - a.x, b.z - a.z);
  const epsCD = EXACT_POLYGON_TOLERANCE * Math.hypot(d.x - c.x, d.z - c.z);
  return ((o1 > epsAB && o2 < -epsAB) || (o1 < -epsAB && o2 > epsAB)) &&
    ((o3 > epsCD && o4 < -epsCD) || (o3 < -epsCD && o4 > epsCD));
}
function exactSegmentsIntersectInclusive(a, b, c, d) {
  const eps = 1e-9;
  const o1 = exactPolygonOrientation(a, b, c), o2 = exactPolygonOrientation(a, b, d);
  const o3 = exactPolygonOrientation(c, d, a), o4 = exactPolygonOrientation(c, d, b);
  if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) && ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) return true;
  return (Math.abs(o1) <= eps && exactPointOnSegment(c, a, b)) || (Math.abs(o2) <= eps && exactPointOnSegment(d, a, b)) ||
    (Math.abs(o3) <= eps && exactPointOnSegment(a, c, d)) || (Math.abs(o4) <= eps && exactPointOnSegment(b, c, d));
}
function validateExactPolygon(value, level = 0) {
  const points = exactPolygonPoints(value);
  if (points.length < 3) throw new Error(`Level ${level} needs at least three outline vertices.`);
  if (points.length > EXACT_POLYGON_MAX_VERTICES) throw new Error(`Level ${level} has ${points.length} vertices; the exact importer supports at most ${EXACT_POLYGON_MAX_VERTICES}.`);
  for (let index = 0; index < points.length; index++) {
    const a = points[index], b = points[(index + 1) % points.length];
    if (Math.hypot(a.x - b.x, a.z - b.z) <= 1e-8) throw new Error(`Level ${level} has a duplicate consecutive outline point at vertex ${index + 1}.`);
  }
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (j === i + 1 || (i === 0 && j === points.length - 1)) continue;
      if (exactSegmentsIntersectInclusive(points[i], points[(i + 1) % points.length], points[j], points[(j + 1) % points.length])) {
        throw new Error(`Level ${level} outline self-intersects or self-touches between edges ${i + 1} and ${j + 1}.`);
      }
    }
  }
  const area = exactPolygonArea(points);
  if (!(area > 1e-7)) throw new Error(`Level ${level} outline has no positive area.`);
  return { level, points, area, bounds: exactPolygonBounds(points), source: points.map((point) => [point.x, point.z]) };
}
function parseOutlineJSON(text, name = "outline.json") {
  let data;
  try { data = JSON.parse(String(text)); } catch (error) { throw new Error(`Could not parse outline JSON: ${error.message}`); }
  if (!data || !Array.isArray(data.levels) || !data.levels.length) throw new Error("Outline JSON needs a non-empty levels array.");
  if (data.levels.length > EXACT_POLYGON_MAX_LEVELS) throw new Error(`Outline JSON has ${data.levels.length} levels; the importer supports at most ${EXACT_POLYGON_MAX_LEVELS}.`);
  const floorHeight = Number(data.floorHeight);
  if (!Number.isFinite(floorHeight) || floorHeight <= 0) throw new Error("Outline JSON needs a positive floorHeight in metres.");
  if (Math.abs(floorHeight - FLOOR_H) > 1e-9) throw new Error(`This generator's audited vertical rules use ${FLOOR_H} m floor heights. Imported floorHeight ${floorHeight} m was rejected rather than silently rescaling the geometry.`);
  const outlines = data.levels.map((level, index) => validateExactPolygon(level, index));
  const bounds = outlines.reduce((result, outline) => ({
    minX: Math.min(result.minX, outline.bounds.minX), minZ: Math.min(result.minZ, outline.bounds.minZ),
    maxX: Math.max(result.maxX, outline.bounds.maxX), maxZ: Math.max(result.maxZ, outline.bounds.maxZ),
  }), { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity });
  const W = bounds.maxX - bounds.minX, D = bounds.maxZ - bounds.minZ;
  return { bars: [], h: floorHeight * outlines.length, W, D, source: name, fallback: false,
    outlines, outlineFloorHeight: floorHeight, exactOutlines: true };
}

// Rectangle containment is checked in world coordinates, including concave
// rings. Edge samples and proper edge crossings catch a rectangle whose corners
// happen to be inside but whose edge leaves the polygon between vertices.
function exactRectangleInsidePolygon(rect, outline) {
  const points = Array.isArray(outline) ? outline : outline.points;
  const corners = orientedCorners(rect);
  if (!exactPointInPolygon(orientedCenter(rect), points)) return false;
  for (let index = 0; index < 4; index++) {
    const a = corners[index], b = corners[(index + 1) % 4];
    for (let sample = 0; sample <= 8; sample++) {
      const t = sample / 8;
      if (!exactPointInPolygon({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) }, points)) return false;
    }
    for (let edge = 0; edge < points.length; edge++) {
      if (exactSegmentsProperlyIntersect(a, b, points[edge], points[(edge + 1) % points.length])) return false;
    }
  }
  return true;
}
function exactRectangleEdgeOnPolygon(rect, edgeIndex, outline, tolerance = EXACT_POLYGON_TOLERANCE) {
  const points = Array.isArray(outline) ? outline : outline.points;
  const corners = orientedCorners(rect);
  const a = corners[edgeIndex], b = corners[(edgeIndex + 1) % 4];
  const dx = b.x - a.x, dz = b.z - a.z;
  const length = Math.hypot(dx, dz), length2 = dx * dx + dz * dz;
  if (length <= 0.05 || length2 <= 1e-16) return false;
  // Project every collinear source edge onto the rectangle edge and require
  // one continuous covered interval from 0 to 1. Unlike point sampling, this
  // cannot miss a short gap between samples or a ring with many vertices.
  const intervals = [];
  for (let index = 0; index < points.length; index++) {
    const c = points[index], d = points[(index + 1) % points.length];
    const crossC = Math.abs(dx * (c.z - a.z) - dz * (c.x - a.x)) / length;
    const crossD = Math.abs(dx * (d.z - a.z) - dz * (d.x - a.x)) / length;
    if (crossC > tolerance || crossD > tolerance) continue;
    const t0 = ((c.x - a.x) * dx + (c.z - a.z) * dz) / length2;
    const t1 = ((d.x - a.x) * dx + (d.z - a.z) * dz) / length2;
    const low = Math.max(0, Math.min(t0, t1)), high = Math.min(1, Math.max(t0, t1));
    if (high - low > 1e-12) intervals.push([low, high]);
  }
  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const parameterTolerance = tolerance / length;
  let covered = 0;
  for (const [low, high] of intervals) {
    if (low > covered + parameterTolerance) return false;
    covered = Math.max(covered, high);
    if (covered >= 1 - parameterTolerance) return true;
  }
  return false;
}
function exactApartmentPolygonDaylight(rect, outline, tolerance = EXACT_POLYGON_TOLERANCE) {
  return [0, 1, 2, 3].some((edge) => exactRectangleEdgeOnPolygon(rect, edge, outline, tolerance));
}
function exactApartmentLongestPolygonDaylight(rect, outline, tolerance = EXACT_POLYGON_TOLERANCE) {
  const longest = Math.max(rect.w, rect.d);
  return [0, 1, 2, 3].some((edge) => {
    const corners = orientedCorners(rect), a = corners[edge], b = corners[(edge + 1) % 4];
    return Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - longest) <= 1e-5 && exactRectangleEdgeOnPolygon(rect, edge, outline, tolerance);
  });
}
function exactPolygonGeometryKey(rect) {
  return orientedCorners(rect).map((point) => `${point.x.toFixed(3)},${point.z.toFixed(3)}`).sort().join("|");
}
function exactUniqueNumbers(values) {
  const result = [];
  [...values].sort((a, b) => a - b).forEach((value) => {
    if (!result.length || Math.abs(value - result[result.length - 1]) > 1e-6) result.push(value);
  });
  return result;
}
function exactPolygonEdgeAngles(points) {
  const angles = [0, 90];
  for (let index = 0; index < points.length; index++) {
    const a = points[index], b = points[(index + 1) % points.length];
    const angle = Math.atan2(b.z - a.z, b.x - a.x) * 180 / Math.PI;
    angles.push(((angle % 180) + 180) % 180);
  }
  return [...new Set(angles.map((angle) => Number(angle.toFixed(6))))].sort((a, b) => a - b);
}
function geometricSideIsNonOrthogonal(side) {
  const angle = ((Number(side.angle) % 90) + 90) % 90;
  return Math.min(angle, 90 - angle) > 1e-5;
}

function continuousSideCompatible(a, b) {
  const eps = 1e-6;
  if (Math.hypot(a.b.x - b.a.x, a.b.z - b.a.z) > eps) return false;
  const adx = a.b.x - a.a.x, adz = a.b.z - a.a.z;
  const bdx = b.b.x - b.a.x, bdz = b.b.z - b.a.z;
  const al = Math.hypot(adx, adz), bl = Math.hypot(bdx, bdz);
  if (al <= eps || bl <= eps) return false;
  return Math.abs(adx * bdz - adz * bdx) / (al * bl) <= 1e-7 && adx * bdx + adz * bdz > 0;
}

// Every source-ring edge is retained. Direction is normalized so the polygon
// interior is on the left; collinear consecutive edges merge into one side.
function extractPolygonGeometricSides(outline) {
  const points = Array.isArray(outline) ? outline : outline.points;
  const orientation = polygonSignedArea(points) >= 0 ? 1 : -1;
  const ordered = points.map((point, index) => ({ point, index }));
  if (orientation < 0) ordered.reverse();
  const edges = [];
  for (let index = 0; index < ordered.length; index++) {
    const current = ordered[index], next = ordered[(index + 1) % ordered.length];
    const a = current.point, b = next.point;
    // Reverse the complete traversal for clockwise rings, not each edge in
    // isolation, so consecutive collinear runs remain connected. Retain the
    // original source-edge index for facade audits.
    const edgeIndex = orientation >= 0 ? current.index : next.index;
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (length <= 1e-9) continue;
    edges.push({ a: { ...a }, b: { ...b }, length, edgeIndices: [edgeIndex], segments: [{ edgeIndex, a: { ...a }, b: { ...b } }] });
  }
  const merged = [];
  for (const edge of edges) {
    const last = merged[merged.length - 1];
    if (last && continuousSideCompatible(last, edge)) {
      last.b = edge.b;
      last.length += edge.length;
      last.edgeIndices.push(...edge.edgeIndices);
      last.segments.push(...edge.segments);
    } else merged.push({ ...edge, edgeIndices: [...edge.edgeIndices], segments: [...edge.segments] });
  }
  if (merged.length > 2 && continuousSideCompatible(merged[merged.length - 1], merged[0])) {
    const last = merged.pop(), first = merged[0];
    first.a = last.a;
    first.length += last.length;
    first.edgeIndices = [...last.edgeIndices, ...first.edgeIndices];
    first.segments = [...last.segments, ...first.segments];
  }
  return merged.map((side, index) => {
    const dx = side.b.x - side.a.x, dz = side.b.z - side.a.z;
    const length = Math.hypot(dx, dz);
    const angle = normalizedAngleDegrees(Math.atan2(dz, dx) * 180 / Math.PI);
    return { ...side, id: `side-${index + 1}`, dx, dz, length, angle, start: 0, end: length,
      inward: 1, normal: { x: -dz / length, z: dx / length }, axis: null, fixed: null, source: "exact-outline" };
  });
}

function exactContinuousSideCandidates(outline, sides) {
  const candidates = [];
  const bounds = outline.bounds || exactPolygonBounds(outline.points);
  const maximumDepth = Math.max(3, Math.hypot(bounds.W, bounds.D));
  for (const side of sides) {
    if (side.length < 3 - 1e-7) continue;
    const ux = side.dx / side.length, uz = side.dz / side.length;
    const attempts = [{ length: side.length, offset: 0 }];
    if (side.length > 6 + 1e-7) attempts.push({ length: side.length / 2, offset: side.length / 4 });
    if (side.length > 3 + 1e-7) {
      attempts.push({ length: 3, offset: (side.length - 3) / 2 }, { length: 3, offset: 0 }, { length: 3, offset: side.length - 3 });
    }
    let accepted = false;
    for (const attempt of attempts) {
      const make = (depth) => ({
        x: side.a.x + ux * attempt.offset,
        z: side.a.z + uz * attempt.offset,
        w: attempt.length,
        d: depth,
        angle: side.angle,
        forceOriented: true,
      });
      const minimum = make(3);
      if (!exactRectangleInsidePolygon(minimum, outline) || !exactRectangleEdgeOnPolygon(minimum, 0, outline)) continue;
      let low = 3, high = maximumDepth;
      if (!exactRectangleInsidePolygon(make(high), outline)) {
        for (let iteration = 0; iteration < 18; iteration++) {
          const middle = (low + high) / 2;
          if (exactRectangleInsidePolygon(make(middle), outline)) low = middle;
          else high = middle;
        }
      } else low = high;
      const depths = exactUniqueNumbers([3, 5, 6, 7.2, low].filter((depth) => depth >= 3 - 1e-7 && depth <= low + 1e-6));
      for (const depth of depths) {
        const rect = make(depth);
        if (!exactRectangleInsidePolygon(rect, outline) || !exactRectangleEdgeOnPolygon(rect, 0, outline)) continue;
        const exteriorEdges = [0, 1, 2, 3].filter((edge) => exactRectangleEdgeOnPolygon(rect, edge, outline)).length;
        candidates.push({ ...rect, area: rect.w * rect.d, exteriorEdges, geometryKey: exactPolygonGeometryKey(rect),
          continuousSide: true, geometricSideId: side.id, sideLength: side.length, sideOffset: attempt.offset });
      }
      accepted = true;
      break;
    }
    side.hasContinuousCandidate = accepted;
  }
  return candidates;
}

function exactPolygonCandidatesForLevel(outline, continuousSides = false, geometricSides = null) {
  const points = outline.points;
  if (points.length > EXACT_POLYGON_GENERATION_VERTICES) {
    throw new Error(`Level ${outline.level + 1} has ${points.length} vertices. Exact generation supports at most ${EXACT_POLYGON_GENERATION_VERTICES} vertices per ring; simplify the ring or keep it as an explicitly rejected import rather than approximating it.`);
  }
  const candidates = [];
  for (const angle of exactPolygonEdgeAngles(points)) {
    const radians = angle * Math.PI / 180, cos = Math.cos(radians), sin = Math.sin(radians);
    const transformed = points.map((point) => ({ x: point.x * cos + point.z * sin, z: -point.x * sin + point.z * cos }));
    const us = exactUniqueNumbers(transformed.map((point) => point.x));
    const zs = exactUniqueNumbers(transformed.map((point) => point.z));
    const localOutline = { points: transformed };
    const angleCandidates = [];
    for (let i = 0; i < us.length - 1; i++) for (let k = i + 1; k < us.length; k++) {
      const w = us[k] - us[i];
      if (w < 3 - 1e-7) continue;
      for (let j = 0; j < zs.length - 1; j++) for (let l = j + 1; l < zs.length; l++) {
        const d = zs[l] - zs[j];
        if (d < 3 - 1e-7 || w * d < 12 - 1e-7) continue;
        const local = { x: us[i], z: zs[j], w, d, angle: 0 };
        if (!exactRectangleInsidePolygon(local, localOutline)) continue;
        const origin = { x: us[i] * cos - zs[j] * sin, z: us[i] * sin + zs[j] * cos };
        const rect = { x: origin.x, z: origin.z, w, d, angle: normalizedAngleDegrees(angle), forceOriented: true };
        // Check the rigidly transformed result against the original ring too.
        if (!exactRectangleInsidePolygon(rect, outline)) continue;
        const exteriorEdges = [0, 1, 2, 3].filter((edge) => exactRectangleEdgeOnPolygon(rect, edge, outline)).length;
        angleCandidates.push({ ...rect, area: w * d, exteriorEdges, geometryKey: exactPolygonGeometryKey(rect) });
      }
    }
    angleCandidates.sort((a, b) => b.area - a.area || b.exteriorEdges - a.exteriorEdges || a.x - b.x || a.z - b.z || a.w - b.w || a.d - b.d);
    const selected = angleCandidates.slice(0, 4);
    if (!selected.some((candidate) => candidate.exteriorEdges > 0)) {
      const exterior = angleCandidates.find((candidate) => candidate.exteriorEdges > 0);
      if (exterior) selected.push(exterior);
    }
    candidates.push(...selected);
  }
  if (continuousSides) {
    const sides = geometricSides || extractPolygonGeometricSides(outline);
    candidates.push(...exactContinuousSideCandidates(outline, sides));
  }
  const unique = new Map();
  candidates.forEach((candidate) => {
    const key = `${candidate.geometryKey}|${normalizedAngleDegrees(candidate.angle).toFixed(3)}`;
    if (!unique.has(key)) unique.set(key, candidate);
    else if (candidate.continuousSide) unique.set(key, { ...unique.get(key), ...candidate });
  });
  return [...unique.values()].sort((a, b) => b.area - a.area || a.angle - b.angle || a.x - b.x || a.z - b.z);
}
function exactDiversePolygonCandidates(candidates, count) {
  const result = [], seen = new Set();
  for (const candidate of [...candidates].sort((a, b) => b.area - a.area || b.exteriorEdges - a.exteriorEdges || a.angle - b.angle || a.x - b.x || a.z - b.z)) {
    if (seen.has(candidate.geometryKey)) continue;
    seen.add(candidate.geometryKey);
    result.push(candidate);
    if (result.length >= count) break;
  }
  return result;
}
function prepareExactPolygonModel(outlines, floorHeight = FLOOR_H, continuousSides = false) {
  const levels = outlines.map((outline, index) => validateExactPolygon(outline, index));
  if (!levels.length || levels.length > EXACT_POLYGON_MAX_LEVELS) throw new Error(`Exact generation needs between 1 and ${EXACT_POLYGON_MAX_LEVELS} levels.`);
  if (Math.abs(Number(floorHeight) - FLOOR_H) > 1e-9) throw new Error(`Exact generation requires ${FLOOR_H} m floorHeight; no vertical rescaling was applied.`);
  const withCandidates = levels.map((outline) => {
    const sides = extractPolygonGeometricSides(outline);
    const candidates = exactPolygonCandidatesForLevel(outline, continuousSides, sides);
    if (!candidates.length) throw new Error(`Level ${outline.level + 1} has no fully contained 3 m × 3 m generation rectangle. Exact generation stops instead of substituting a bounding box.`);
    return { outline, candidates, sides };
  });
  const common = new Map();
  withCandidates.forEach((level) => level.candidates.forEach((candidate) => {
    if (withCandidates.every((other) => exactRectangleInsidePolygon(candidate, other.outline))) {
      if (!common.has(candidate.geometryKey) || candidate.area > common.get(candidate.geometryKey).area) common.set(candidate.geometryKey, candidate);
    }
  }));
  const bounds = levels.reduce((result, outline) => ({
    minX: Math.min(result.minX, outline.bounds.minX), minZ: Math.min(result.minZ, outline.bounds.minZ),
    maxX: Math.max(result.maxX, outline.bounds.maxX), maxZ: Math.max(result.maxZ, outline.bounds.maxZ),
  }), { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity });
  const allSides = withCandidates.flatMap((level) => level.sides);
  withCandidates.forEach((level) => {
    level.wingSetPortfolio = exactPolygonWingSetPortfolio(level.candidates, [level.outline]);
  });
  const commonCandidates = [...common.values()].sort((a, b) => b.area - a.area);
  const commonWingSetPortfolio = exactPolygonWingSetPortfolio(commonCandidates, levels);
  return { levels: withCandidates, commonCandidates, commonWingSetPortfolio, floorHeight: Number(floorHeight),
    continuousSides: !!continuousSides,
    geometricSideCount: allSides.length,
    nonOrthogonalSideCount: allSides.filter(geometricSideIsNonOrthogonal).length,
    sidesWithContinuousCandidates: allSides.filter((side) => side.hasContinuousCandidate === true).length,
    continuousSideCandidateCount: withCandidates.reduce((sum, level) => sum + level.candidates.filter((candidate) => candidate.continuousSide).length, 0),
    multiWingSetCount: withCandidates.reduce((sum, level) => sum + level.wingSetPortfolio.all.length, 0),
    commonMultiWingSetCount: commonWingSetPortfolio.all.length,
    bounds: { ...bounds, W: bounds.maxX - bounds.minX, D: bounds.maxZ - bounds.minZ } };
}
function continuousStrategyPool(level) {
  const all = level.candidates.filter((candidate) => candidate.continuousSide);
  // The reserved strategy must offer the local generator a usable facade,
  // not merely the largest area. Prefer at least the existing 4.8 m free-form
  // rowhouse frontage and a frontage no shorter than its depth. If a ring has
  // no such rectangle, retain the wider pools rather than dropping its sides.
  const frontage = all.filter((candidate) => candidate.w >= 4.8 - 1e-7);
  const balanced = frontage.filter((candidate) => candidate.w + 1e-7 >= candidate.d);
  return balanced.length ? balanced : frontage.length ? frontage : all;
}

function exactPolygonWingOverlapFailures(candidates, tolerance = EXACT_POLYGON_WING_OVERLAP_TOLERANCE) {
  const failures = [];
  for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
    const overlap = orientedOverlapArea(candidates[i], candidates[j]);
    if (overlap > tolerance) failures.push({ wings: [i + 1, j + 1], area: overlap });
  }
  return failures;
}
function exactPolygonWingSetKey(candidates) {
  return candidates.map((candidate) => candidate.geometryKey || exactPolygonGeometryKey(candidate)).sort().join("|");
}
function exactPolygonWingSetValid(candidates, outlines) {
  if (!Array.isArray(candidates) || candidates.length < 2 || candidates.length > EXACT_POLYGON_MAX_WINGS_PER_LEVEL) return false;
  if (new Set(candidates.map((candidate) => candidate.geometryKey || exactPolygonGeometryKey(candidate))).size !== candidates.length) return false;
  if (!candidates.every((candidate) => outlines.every((outline) => exactRectangleInsidePolygon(candidate, outline)))) return false;
  return exactPolygonWingOverlapFailures(candidates).length === 0;
}
function exactPolygonWingSet(candidates) {
  const angles = exactUniqueNumbers(candidates.map((candidate) => ((normalizedAngleDegrees(candidate.angle) % 180) + 180) % 180));
  const nonOrthogonalAngleCount = angles.filter((angle) => {
    const withinQuarter = ((angle % 90) + 90) % 90;
    return Math.min(withinQuarter, 90 - withinQuarter) > 1e-5;
  }).length;
  return { key: exactPolygonWingSetKey(candidates), candidates: [...candidates],
    area: candidates.reduce((sum, candidate) => sum + candidate.w * candidate.d, 0), wingCount: candidates.length,
    angleCount: angles.length, nonOrthogonalAngleCount };
}

// Build several deterministic packings instead of accepting only the largest
// rectangle. Seeding the greedy fill with different sides and angles finds
// pairs that a single largest-first pass would otherwise block.
function exactPolygonWingSetPortfolio(candidates, outlines) {
  const byArea = (a, b) => b.area - a.area || b.exteriorEdges - a.exteriorEdges || a.angle - b.angle || a.x - b.x || a.z - b.z || a.w - b.w || a.d - b.d;
  const byAngle = (a, b) => a.angle - b.angle || byArea(a, b);
  const byFrontage = (a, b) => Number(b.continuousSide) - Number(a.continuousSide) || (b.w - b.d) - (a.w - a.d) || byArea(a, b);
  const pool = [], poolKeys = new Set();
  for (const candidate of [...candidates].sort(byArea)) {
    if (!(candidate.exteriorEdges > 0)) continue;
    const key = candidate.geometryKey || exactPolygonGeometryKey(candidate);
    if (poolKeys.has(key)) continue;
    poolKeys.add(key);
    pool.push(candidate);
  }
  const empty = { all: [], byArea: [], byAngles: [], bySourceFacades: [], pairs: [] };
  if (pool.length < 2) return empty;
  const seeds = [], seedKeys = new Set();
  const addSeed = (candidate) => {
    const key = candidate.geometryKey || exactPolygonGeometryKey(candidate);
    if (seedKeys.has(key) || seeds.length >= 40) return;
    seedKeys.add(key);
    seeds.push(candidate);
  };
  [...pool].sort(byArea).slice(0, 16).forEach(addSeed);
  const angleCounts = new Map();
  for (const candidate of [...pool].sort(byArea)) {
    const angleKey = (((normalizedAngleDegrees(candidate.angle) % 180) + 180) % 180).toFixed(3);
    const count = angleCounts.get(angleKey) || 0;
    if (count < 2) addSeed(candidate);
    angleCounts.set(angleKey, count + 1);
  }
  const sideKeys = new Set();
  for (const candidate of [...pool].sort(byArea)) {
    if (!candidate.continuousSide) continue;
    const key = candidate.geometricSideId || candidate.geometryKey;
    if (sideKeys.has(key)) continue;
    sideKeys.add(key);
    addSeed(candidate);
  }
  const orderings = [byArea, byAngle, byFrontage];
  const orderedPools = orderings.map((ordering) => [...pool].sort(ordering));
  const greedy = (first, ordered) => {
    const chosen = first ? [first] : [];
    for (const candidate of ordered) {
      if (chosen.length >= EXACT_POLYGON_MAX_WINGS_PER_LEVEL) break;
      const key = candidate.geometryKey || exactPolygonGeometryKey(candidate);
      if (chosen.some((other) => (other.geometryKey || exactPolygonGeometryKey(other)) === key)) continue;
      if (chosen.some((other) => orientedOverlapArea(other, candidate) > EXACT_POLYGON_WING_OVERLAP_TOLERANCE)) continue;
      chosen.push(candidate);
    }
    return exactPolygonWingSet(chosen);
  };
  const sets = new Map();
  const addSet = (set) => {
    if (set.wingCount < 2 || sets.has(set.key) || !exactPolygonWingSetValid(set.candidates, outlines)) return;
    // Rowhouses generate on local edge 0 for horizontal wings and edge 3 for
    // vertical wings. Continuous-side candidates always retain edge 0. A set
    // whose candidates cover those exact source edges cannot place a rowhouse
    // facade on an interior or non-source edge after the rigid transform.
    set.sourceFacadeCount = set.candidates.filter((candidate) => {
      const horizontal = candidate.continuousSide ? true : candidate.w >= candidate.d;
      const facadeEdge = horizontal ? 0 : 3;
      return outlines.every((outline) => exactRectangleEdgeOnPolygon(candidate, facadeEdge, outline));
    }).length;
    set.sourceFacadeCompatible = set.sourceFacadeCount === set.wingCount;
    sets.set(set.key, set);
  };
  orderedPools.forEach((ordered) => addSet(greedy(null, ordered)));
  seeds.forEach((seed) => {
    addSet(greedy(seed, orderedPools[0]));
    addSet(greedy(seed, orderedPools[1]));
  });
  const areaRanked = [...sets.values()].sort((a, b) => b.area - a.area || b.wingCount - a.wingCount || b.angleCount - a.angleCount || a.key.localeCompare(b.key));
  const angleRanked = [...sets.values()].sort((a, b) => b.nonOrthogonalAngleCount - a.nonOrthogonalAngleCount || b.angleCount - a.angleCount || b.area - a.area || a.key.localeCompare(b.key));
  return { all: areaRanked, byArea: areaRanked, byAngles: angleRanked,
    bySourceFacades: areaRanked.filter((set) => set.sourceFacadeCompatible), pairs: areaRanked.filter((set) => set.wingCount === 2) };
}

function exactPolygonMultiStrategies(model, count) {
  const strategies = [], signatures = new Set();
  const add = (id, common, sets) => {
    if (!sets.every(Boolean)) return;
    const signature = sets.map((set) => set.key).join("||");
    if (signatures.has(signature)) return;
    signatures.add(signature);
    // Multi-wing strategies deliberately do not masquerade as the reserved
    // single-wing continuous strategy; callers can still select that fallback.
    strategies.push({ id, common, continuous: false, multiWing: true, choices: sets.map((set) => set.candidates) });
  };
  add("multi-wing-area-1", false, model.levels.map((level) => level.wingSetPortfolio.byArea[0]));
  add("multi-wing-source-facades-1", false, model.levels.map((level) => level.wingSetPortfolio.bySourceFacades[0]));
  add("common-multi-wing-source-facades-1", true, model.levels.map(() => model.commonWingSetPortfolio.bySourceFacades[0]));
  add("common-multi-wing-area-1", true, model.levels.map(() => model.commonWingSetPortfolio.byArea[0]));
  add("multi-wing-area-2", false, model.levels.map((level) => level.wingSetPortfolio.byArea[1]));
  add("multi-wing-pair-1", false, model.levels.map((level) => level.wingSetPortfolio.pairs[0]));
  add("multi-wing-angles-1", false, model.levels.map((level) => level.wingSetPortfolio.byAngles[0]));
  add("common-multi-wing-pair-1", true, model.levels.map(() => model.commonWingSetPortfolio.pairs[0]));
  return strategies.slice(0, count);
}

function exactPolygonStrategies(model, count, includeCommon) {
  const reserveContinuous = model.continuousSides && count > 1 ? 1 : 0;
  const reserveCommon = includeCommon && count > 2 ? 1 : 0;
  const multiCount = count >= 4 ? Math.min(3, Math.max(0, count - 1 - reserveCommon - reserveContinuous)) : 0;
  const independentCount = Math.max(1, count - reserveCommon - reserveContinuous - multiCount);
  const lists = model.levels.map((level) => exactDiversePolygonCandidates(level.candidates, independentCount));
  const strategies = [];
  for (let index = 0; index < independentCount; index++) {
    const choices = lists.map((list) => list[index]);
    if (choices.every(Boolean)) strategies.push({ id: `independent-${index + 1}`, common: false, continuous: false, choices });
  }
  if (reserveContinuous) {
    const continuousLists = model.levels.map((level) => exactDiversePolygonCandidates(continuousStrategyPool(level), 1));
    const choices = continuousLists.map((list) => list[0]);
    if (choices.every(Boolean)) strategies.push({ id: "continuous-geometric-sides-1", common: false, continuous: true, choices });
  }
  if (multiCount) strategies.push(...exactPolygonMultiStrategies(model, multiCount));
  if (reserveCommon && model.commonCandidates.length) {
    const common = exactDiversePolygonCandidates(model.commonCandidates, 1)[0];
    strategies.push({ id: "common-shaft-footprint", common: true, continuous: false, choices: model.levels.map(() => common) });
  }
  return strategies.slice(0, count);
}

function exactCorridorSupplierDepthFit(candidate, settings) {
  // Supplier corridor generation uses the short local axis for two apartment
  // bands and the remaining clear corridor. Filter packings by the actual
  // selected module depths instead of letting largest-area rectangles crowd
  // out every constructible 3 m × 5 m corridor wing.
  const crossDepth = candidate.continuousSide ? candidate.d : Math.min(candidate.w, candidate.d);
  return depthOptionsFor(settings, true).some((depth) => {
    const corridorWidth = crossDepth - 2 * depth;
    return corridorWidth >= MIN_CORR - 1e-7 && corridorWidth <= 4 + 1e-7 &&
      depth >= depthNormFor(settings, true, 5) - 1e-7;
  });
}

function exactPolygonCorridorSupplierStrategies(model, count, settings) {
  const generic = exactPolygonStrategies(model, count, true);
  // Retain the established independent, continuous and common-shaft fallback
  // strategies. Replace only the generic multi-wing slots when a constructible
  // shared lower-level corridor packing is available.
  const strategies = generic.filter((strategy) => !strategy.multiWing).slice(0, count);
  if (model.levels.length > 1 && strategies.length < count) {
    const lowerLevels = model.levels.slice(0, -1);
    const lowerOutlines = lowerLevels.map((level) => level.outline);
    const common = new Map();
    lowerLevels.forEach((level) => level.candidates.forEach((candidate) => {
      if (!exactCorridorSupplierDepthFit(candidate, settings)) return;
      if (!lowerOutlines.every((outline) => exactRectangleInsidePolygon(candidate, outline))) return;
      const key = exactPolygonGeometryKey(candidate);
      if (!common.has(key) || candidate.area > common.get(key).area) common.set(key, candidate);
    }));
    const portfolio = exactPolygonWingSetPortfolio([...common.values()], lowerOutlines);
    const topCandidate = exactDiversePolygonCandidates(model.levels[model.levels.length - 1].candidates, 1)[0];
    let added = 0;
    for (const set of portfolio.all) {
      if (strategies.length >= count || !topCandidate) break;
      added++;
      strategies.push({
        id: `corridor-lower-common-${added}`, common: true, continuous: false, multiWing: true,
        // The different top ring deliberately retains its existing single-wing
        // fallback. Shared lower footprints and one common seed keep their
        // stair positions aligned; the separate top audit remains authoritative.
        choices: model.levels.map((level, index) => index < lowerLevels.length ? set.candidates : topCandidate),
        daylightResidualLevels: lowerLevels.map((level, index) => index),
        seedOffset: 15 + (added - 1) * 7,
        corridorSupplierLowerCommon: true,
        corridorSupplierJoined: set.candidates.length === 2,
      });
    }
  }
  for (const fallback of generic) {
    if (strategies.length >= count) break;
    if (!strategies.includes(fallback)) strategies.push(fallback);
  }
  return strategies.slice(0, count);
}

function generateExactPolygonLevel(model, levelIndex, candidate, typology, seed, settings, program) {
  const levelCount = model.levels.length;
  const wing = { x: candidate.x, z: candidate.z, w: candidate.w, d: candidate.d, angle: normalizedAngleDegrees(candidate.angle), forceOriented: true };
  // Portiek eligibility is audited once against the complete imported building
  // below, so its local plan is one level to avoid multiplying dwellings and GO.
  // Other typologies retain their local access template; shared lower-level
  // corridor strategies use common footprints and seeds to align vertical shafts.
  const localLevelCount = typology === "portiek" ? 1 : levelCount;
  const localBar = { x: 0, z: 0, w: candidate.w, d: candidate.d, floors: localLevelCount };
  const ground = levelIndex === 0;
  const localSettings = { ...settings, layoutSystem: settings.layoutSystem || (settings.modular ? "legacy" : "free"),
    prototypeSides: false, prototypeFallback: false, cornerStairMerge: false, groundRequired: ground,
    forceHorizontal: candidate.continuousSide ? true : undefined };
  const local = baseGenTypology(typology, [localBar], localLevelCount, mulberry32(seed >>> 0), !!settings.modular, null, true,
    mulberry32((seed ^ 0x85ebca6b) >>> 0), program, localSettings);
  const source = ground ? (local.groundRects || local.rects) : local.rects;
  const rects = source.map((rect) => {
    const transformed = transformOrientedRect(rect, wing, 0);
    // A local rectangular wing can call a side exterior when that side is
    // interior to the imported concave ring. For the shared lower-level
    // corridor strategies, conserve that impossible apartment as explicit
    // residual area, then rerun the hard source-ring daylight audit below.
    if (transformed.kind === "apt" && !transformed.overlay && settings.exactDaylightResidualLevels?.includes(levelIndex) &&
      !exactApartmentPolygonDaylight(transformed, model.levels[levelIndex].outline, EXACT_POLYGON_FACADE_TOLERANCE)) {
      return { ...transformed, kind: "residual", label: "no window", exactDaylightConverted: true };
    }
    return transformed;
  });
  const bar = { ...transformOrientedRect({ x: 0, z: 0, w: candidate.w, d: candidate.d }, wing, 0), forceOriented: true };
  const designLayout = { ...local, ...layoutSystemMetadata(localSettings), bars: [localBar], floors: [{ level: 0, bars: [localBar], rects: local.rects }] };
  evaluateLayoutDesign(designLayout, program);
  return { candidate, wing, bar, local, design: designLayout.design, rects, feasible: local.feasible, seed, level: levelIndex,
    daylightConverted: rects.filter((rect) => rect.exactDaylightConverted).length,
    daylightResidualArea: rects.filter((rect) => rect.exactDaylightConverted).reduce((sum, rect) => sum + area(rect), 0) };
}
function generateExactPolygonWingSetLevel(model, levelIndex, candidates, typology, seed, settings, program) {
  const outline = model.levels[levelIndex].outline;
  if (!exactPolygonWingSetValid(candidates, [outline])) {
    const overlaps = exactPolygonWingOverlapFailures(candidates);
    throw new Error(`Level ${levelIndex + 1} wing set was rejected: ${overlaps.length ? `overlap ${overlaps.map((failure) => `W${failure.wings[0]}/W${failure.wings[1]} ${failure.area.toFixed(6)} m²`).join(", ")}` : "containment, duplicate or wing-count audit failed"}.`);
  }
  const parts = candidates.map((candidate, wingIndex) => generateExactPolygonLevel(model, levelIndex, candidate, typology,
    (Number(seed) + wingIndex * 104729) >>> 0, settings, program));
  // Each local plan is generated in its own coordinates. Reindex the rigidly
  // transformed rectangles so cross-wing contact and vertical audits can
  // distinguish the wings instead of treating every part as wing zero.
  const rects = parts.flatMap((part, wingIndex) => part.rects.map((rect) => ({ ...rect, wingIndex })));
  const bars = parts.map((part, wingIndex) => ({ ...part.bar, wingIndex }));
  const local = {
    checks: parts.flatMap((part, wingIndex) => part.local.checks.map((check) => ({ ...check, label: `W${wingIndex + 1}: ${check.label}` }))),
    feasible: parts.every((part) => part.feasible),
    maxTravel: Math.max(...parts.map((part) => part.local.maxTravel ?? 0)),
  };
  return { candidate: parts[0].candidate, candidates, wing: parts[0].wing, wings: parts.map((part) => part.wing),
    bar: bars[0], bars, local, locals: parts.map((part) => part.local), design: parts[0].design,
    designs: parts.map((part) => ({ design: part.design })), rects, feasible: local.feasible, seed, level: levelIndex,
    generationArea: candidates.reduce((sum, candidate) => sum + candidate.w * candidate.d, 0),
    daylightConverted: parts.reduce((sum, part) => sum + (part.daylightConverted || 0), 0),
    daylightResidualArea: parts.reduce((sum, part) => sum + (part.daylightResidualArea || 0), 0),
    wingCount: candidates.length, multiWing: true };
}
function exactJoinedRectSummary(rect) {
  const center = orientedCenter(rect);
  return { kind: rect.kind, label: rect.label || "", wingIndex: rect.wingIndex, x: rect.x, z: rect.z,
    w: rect.w, d: rect.d, angle: normalizedAngleDegrees(rect.angle), center };
}
function exactJoinedCorridorPoint(rect, u) {
  return orientedPoint(rect, u, rect.d / 2);
}
function exactJoinedCorridorProjection(rect, point) {
  const origin = exactJoinedCorridorPoint(rect, 0);
  const radians = normalizedAngleDegrees(rect.angle) * Math.PI / 180;
  return (point.x - origin.x) * Math.cos(radians) + (point.z - origin.z) * Math.sin(radians);
}
function exactJoinedAttachmentCandidates(option, wingIndex) {
  const corridor = option.rects.find((rect) => rect.kind === "corridor" && !rect.overlay && (rect.wingIndex ?? 0) === wingIndex);
  if (!corridor) return [];
  const values = [0, corridor.w];
  for (const rect of option.rects) {
    if ((rect.wingIndex ?? 0) !== wingIndex || rect.overlay) continue;
    if (!["stair", "portal", "lift", "lobby", "entrance"].includes(rect.kind) && !(rect.kind === "residual" && rect.label === "no window")) continue;
    const projection = exactJoinedCorridorProjection(corridor, orientedCenter(rect));
    values.push(projection, projection - 1.5, projection + 1.5, projection - 3, projection + 3);
  }
  return [...new Set(values.filter((value) => value >= -1e-7 && value <= corridor.w + 1e-7)
    .map((value) => Math.round(Math.max(0, Math.min(corridor.w, value)) * 1000) / 1000))].sort((a, b) => a - b);
}
function exactJoinedStairPolicy(option, policy) {
  const rects = option.rects;
  const corridors = [0, 1].map((wingIndex) => rects.find((rect) => rect.kind === "corridor" && !rect.overlay && (rect.wingIndex ?? 0) === wingIndex));
  const stairs = rects.map((rect, index) => ({ rect, index })).filter((entry) => entry.rect.kind === "stair" && !entry.rect.overlay);
  const removed = new Set(), removedStairs = [], attachmentTargets = [];
  const modes = [policy % 3, Math.floor(policy / 3) % 3];
  for (const wingIndex of [0, 1]) {
    const wingStairs = stairs.filter((entry) => (entry.rect.wingIndex ?? 0) === wingIndex);
    if (wingStairs.length < 2 || !corridors[1 - wingIndex] || modes[wingIndex] === 0) continue;
    const otherCenter = orientedCenter(corridors[1 - wingIndex]);
    wingStairs.sort((a, b) => {
      const ac = orientedCenter(a.rect), bc = orientedCenter(b.rect);
      return Math.hypot(ac.x - otherCenter.x, ac.z - otherCenter.z) - Math.hypot(bc.x - otherCenter.x, bc.z - otherCenter.z);
    });
    const selected = wingStairs[modes[wingIndex] === 1 ? 0 : wingStairs.length - 1];
    removed.add(selected.index); removedStairs.push(selected.rect);
    const corridor = corridors[wingIndex];
    const portal = rects.find((rect) => rect.kind === "portal" && !rect.overlay && (rect.wingIndex ?? 0) === wingIndex && orientedSharedEdge(selected.rect, rect));
    const coveredEndpoints = [0, corridor.w].filter((u) => portal && orientedCirculationLink(corridor, portal) &&
      orientedCirculationJoinCoversEnd(corridor, portal, exactJoinedCorridorPoint(corridor, u)));
    const target = coveredEndpoints.length ? coveredEndpoints[0] : exactJoinedCorridorProjection(corridor, orientedCenter(portal || selected.rect));
    attachmentTargets.push({ wingIndex, u: target, stair: exactJoinedRectSummary(selected.rect) });
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (let index = 0; index < rects.length; index++) {
      if (removed.has(index) || rects[index].overlay || !["portal", "lobby"].includes(rects[index].kind)) continue;
      for (const removedIndex of removed) {
        const shaft = rects[removedIndex];
        if (!shaft || shaft.kind !== "stair") continue;
        if (orientedSharedEdge(rects[index], shaft) || orientedOverlapArea(rects[index], shaft) > 0.01) {
          removed.add(index); changed = true; break;
        }
      }
    }
  }
  return { rects: rects.filter((rect, index) => !removed.has(index)).map((rect) => ({ ...rect })),
    removed: [...removed].map((index) => exactJoinedRectSummary(rects[index])), removedStairs, attachmentTargets,
    keptStairs: stairs.filter((entry) => !removed.has(entry.index)).map((entry) => exactJoinedRectSummary(entry.rect)) };
}
function exactJoinedConnector(a, b, uA, uB, extension, width, policy) {
  const pa = exactJoinedCorridorPoint(a, uA), pb = exactJoinedCorridorPoint(b, uB);
  const dx = pb.x - pa.x, dz = pb.z - pa.z, length = Math.hypot(dx, dz);
  if (length <= 0.1) return null;
  const ux = dx / length, uz = dz / length, vx = -uz, vz = ux;
  return { x: pa.x - ux * extension - vx * width / 2, z: pa.z - uz * extension - vz * width / 2,
    w: length + 2 * extension, d: width, angle: normalizedAngleDegrees(Math.atan2(uz, ux) * 180 / Math.PI),
    kind: "corridor", label: "J", exactCorridorConnector: true, corridorJoinPolicy: policy,
    joinedWingIndices: [0, 1], wingIndex: 0, overlay: false };
}
function exactJoinedWindowlessResidualRemaining(option, descriptor) {
  const corridors = [0, 1].map((wingIndex) => option.rects.find((rect) => rect.kind === "corridor" && !rect.overlay && (rect.wingIndex ?? 0) === wingIndex));
  if (corridors.some((rect) => !rect)) return Infinity;
  const removal = exactJoinedStairPolicy(option, descriptor.policy);
  const connector = exactJoinedConnector(corridors[0], corridors[1], descriptor.uA, descriptor.uB, descriptor.extension, descriptor.width, descriptor.policy);
  if (!connector) return Infinity;
  return removal.rects.filter((rect) => rect.kind === "residual" && rect.label === "no window" && !rect.overlay &&
    orientedOverlapArea(rect, connector) <= 0.05).reduce((sum, rect) => sum + area(rect), 0);
}
function exactJoinedOverlapAllowed(a, b) {
  return !!(a.exactCorridorConnector || b.exactCorridorConnector) &&
    [a, b].every((rect) => ["corridor", "gallery", "core"].includes(rect.kind) && !rect.overlay);
}
function exactJoinedApartmentSignature(rects) {
  return rects.filter((rect) => rect.kind === "apt" && !rect.overlay).map((rect) => [
    rect.wingIndex ?? 0, rect.x, rect.z, rect.w, rect.d, normalizedAngleDegrees(rect.angle),
    rect.localX, rect.localZ, rect.fac, rect.u, rect.wu, rect.dv, rect.side, ...(rect.moduleWidths || []),
  ]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
function auditExactJoinedSupplierModules(option, rects, settings, levelIndex) {
  const apartments = rects.filter((rect) => rect.kind === "apt" && !rect.overlay);
  const dimensionAudit = supplierDimensionAudit(apartments, settings);
  const depths = apartments.map((rect) => apartmentDepth(rect)).filter(Number.isFinite);
  const minDepth = depths.length ? Math.min(...depths) : Infinity;
  const depthNorm = depthNormFor(settings, true, 5);
  const depthOk = apartments.length > 0 && minDepth >= depthNorm - 1e-9;
  const wingIndices = [...new Set(apartments.map((rect) => rect.wingIndex ?? 0))].sort((a, b) => a - b);
  let moduleGridOk = true, moduleWings = 0, comparisons = 0;
  const gridFailures = [];
  for (const wingIndex of wingIndices) {
    const localRects = apartments.filter((rect) => (rect.wingIndex ?? 0) === wingIndex && rect.fac === "u" &&
      ["min", "max"].includes(rect.side) && Number.isFinite(rect.u)).map((rect) => ({
        kind: "apt", fac: "u", u: rect.u, wu: rect.wu ?? rect.w, side: rect.side, moduleWidths: rect.moduleWidths,
      }));
    if (localRects.length) moduleWings++;
    const alignment = auditOppositeModuleAlignment(localRects);
    comparisons += alignment.comparisons;
    if (!alignment.ok) moduleGridOk = false;
    const modules = option.locals?.[wingIndex]?.access?.moduleDepths?.[0]?.modules || [];
    const gridCuts = modules.flatMap((module) => [module.u, module.u + module.width]);
    for (const rect of localRects) {
      const cuts = [rect.u];
      (rect.moduleWidths?.length ? rect.moduleWidths : [rect.wu]).forEach((width) => cuts.push(cuts[cuts.length - 1] + width));
      if (!gridCuts.length || cuts.some((cut) => !gridCuts.some((gridCut) => Math.abs(cut - gridCut) <= 0.051))) {
        moduleGridOk = false;
        gridFailures.push({ wingIndex, u: rect.u, side: rect.side });
      }
    }
  }
  moduleGridOk = moduleGridOk && moduleWings > 0;
  const checks = [
    { label: `L${levelIndex} joined apartment depth ≥ ${depthNorm} m (allowed depths)`, ok: depthOk,
      detail: Number.isFinite(minDepth) ? `${minDepth.toFixed(3)} m minimum on ${apartments.length} post-join apartments` : "no post-join apartments" },
    { label: `L${levelIndex} joined opposite module sides and grid cuts`, ok: moduleGridOk,
      detail: `${comparisons} facing pairs · ${moduleWings} module wings · ${gridFailures.length} grid-cut failures rerun in bar-local coordinates` },
    { label: `L${levelIndex} joined exact supplier modules and depths`, ok: dimensionAudit.ok,
      detail: `${dimensionAudit.apartmentCount} apartments · ${dimensionAudit.moduleCount} modules · ${dimensionAudit.missingModules} missing · ${dimensionAudit.badWidths} bad widths · ${dimensionAudit.badDepths} bad depths` },
  ];
  return { ok: checks.every((check) => check.ok), checks, dimensionAudit, depthOk, minDepth,
    moduleGridOk, moduleWings, comparisons, gridFailures };
}
function evaluateExactJoinedCorridor(model, option, levelIndex, descriptor, settings) {
  const { policy, uA, uB, extension, width } = descriptor;
  const outline = model.levels[levelIndex].outline;
  const corridors = [0, 1].map((wingIndex) => option.rects.find((rect) => rect.kind === "corridor" && !rect.overlay && (rect.wingIndex ?? 0) === wingIndex));
  if (corridors.some((rect) => !rect)) return { ok: false, reason: "missing-corridor" };
  const removal = exactJoinedStairPolicy(option, policy);
  const connector = exactJoinedConnector(corridors[0], corridors[1], uA, uB, extension, width, policy);
  if (!connector || !exactRectangleInsidePolygon(connector, outline)) return { ok: false, reason: "outside-outline", removal, connector };
  const conflicts = [];
  for (const rect of removal.rects) {
    const overlap = orientedOverlapArea(rect, connector);
    if (overlap <= 0.05 || rect.overlay || rect.kind === "residual" || exactJoinedOverlapAllowed(rect, connector)) continue;
    conflicts.push({ rect: exactJoinedRectSummary(rect), overlap });
  }
  if (conflicts.length) return { ok: false, reason: "connector-conflict", conflicts, removal, connector };
  const removedResidual = removal.rects.filter((rect) => rect.kind === "residual" && !rect.overlay && orientedOverlapArea(rect, connector) > 0.05);
  const rects = removal.rects.filter((rect) => !(rect.kind === "residual" && !rect.overlay && orientedOverlapArea(rect, connector) > 0.05));
  rects.push(connector);
  const overlapFailures = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const overlap = orientedOverlapArea(rects[i], rects[j]);
    if (overlap > 0.05 && !exactJoinedOverlapAllowed(rects[i], rects[j])) overlapFailures.push({ a: i, b: j, overlap });
  }
  if (overlapFailures.length) return { ok: false, reason: "overlap", overlapFailures, removal, connector };
  const apartmentsBefore = exactJoinedApartmentSignature(option.rects);
  const apartmentsAfter = exactJoinedApartmentSignature(rects);
  if (JSON.stringify(apartmentsBefore) !== JSON.stringify(apartmentsAfter)) return { ok: false, reason: "apartment-geometry-changed", removal, connector };
  const audit = auditExactJoinedCorridorFloor({ level: levelIndex, rects, bars: option.bars, outline }, levelIndex, settings);
  const modules = auditExactJoinedSupplierModules(option, rects, settings, levelIndex);
  const ok = audit.ok && modules.ok;
  const removedResidualArea = removedResidual.reduce((sum, rect) => sum + area(rect), 0);
  if (!ok) return { ok: false, reason: audit.ok ? "supplier-audit" : "joined-floor-audit", audit, modules, removal, connector };
  return { ok: true, reason: "pass", audit, modules, removal, connector, rects,
    removedResidual: removedResidual.map(exactJoinedRectSummary), removedResidualArea,
    union: audit.union, commUnion: audit.commUnion, aptArea: audit.aptArea, residualArea: audit.residualArea,
    implicitResidual: audit.implicitResidual, areaDelta: audit.areaDelta,
    apartments: apartmentsAfter.length, stairs: rects.filter((rect) => rect.kind === "stair" && !rect.overlay).length };
}
function joinExactCorridorSupplierLowerWings(model, options, settings, strategy) {
  const lowerLevels = strategy.daylightResidualLevels || model.levels.map((level, index) => index).slice(0, -1);
  if (lowerLevels.length < 2 || lowerLevels.some((levelIndex) => (options[levelIndex].bars || []).length !== 2)) return options;
  const first = options[lowerLevels[0]];
  const attachments = [0, 1].map((wingIndex) => exactJoinedAttachmentCandidates(first, wingIndex));
  const descriptors = [];
  for (let policy = 1; policy < 9; policy++) {
    const removal = exactJoinedStairPolicy(first, policy);
    const stairCount = first.rects.filter((rect) => rect.kind === "stair" && !rect.overlay).length - removal.removedStairs.length;
    if (stairCount < 2) continue;
    for (const uA of attachments[0]) for (const uB of attachments[1]) {
      const us = [uA, uB];
      if (removal.attachmentTargets.some((target) => Math.abs(us[target.wingIndex] - target.u) > 1.5 + 1e-9)) continue;
      for (const extension of [0.25, 0.75, 1.5]) for (const width of [2, 1.2]) {
        const corridors = [0, 1].map((wingIndex) => first.rects.find((rect) => rect.kind === "corridor" && !rect.overlay && (rect.wingIndex ?? 0) === wingIndex));
        const connector = exactJoinedConnector(corridors[0], corridors[1], uA, uB, extension, width, policy);
        const descriptor = { policy, uA, uB, extension, width, stairCount, length: connector ? connector.w : Infinity };
        // Prefer the fewest stairs, then the least windowless rectangular
        // residual across both lower floors, then the shortest connector.
        // Every candidate still has to pass the full fresh audits below.
        descriptor.windowlessResidualRemaining = lowerLevels.reduce((sum, levelIndex) =>
          sum + exactJoinedWindowlessResidualRemaining(options[levelIndex], descriptor), 0);
        descriptors.push(descriptor);
      }
    }
  }
  descriptors.sort((a, b) => a.stairCount - b.stairCount || a.windowlessResidualRemaining - b.windowlessResidualRemaining ||
    a.length - b.length || b.width - a.width || a.extension - b.extension || a.policy - b.policy || a.uA - b.uA || a.uB - b.uB);
  const failureReasons = new Map();
  let evaluated = 0;
  const maxTrials = Math.min(2048, descriptors.length);
  for (const descriptor of descriptors) {
    if (evaluated >= maxTrials) break;
    evaluated++;
    const reports = lowerLevels.map((levelIndex) => evaluateExactJoinedCorridor(model, options[levelIndex], levelIndex, descriptor, settings));
    if (reports.every((report) => report.ok)) {
      const joined = options.slice();
      reports.forEach((report, reportIndex) => {
        const levelIndex = lowerLevels[reportIndex], option = options[levelIndex];
        // Pre-join local checks are not carried forward: the assembly step adds
        // fresh oriented floor and supplier audits for this changed geometry.
        joined[levelIndex] = { ...option, rects: report.rects,
          local: { ...option.local, checks: [], maxTravel: report.audit.escape.maxNearest },
          feasible: report.ok,
          join: { ok: true, strategy: strategy.id, ...descriptor, trialCount: evaluated, supplierOk: report.modules.ok,
            connector: exactJoinedRectSummary(report.connector), removedAccess: report.removal.removed,
            removedResidual: report.removedResidual, removedResidualArea: report.removedResidualArea,
            windowlessResidualRemaining: report.rects.filter((rect) => rect.kind === "residual" && rect.label === "no window" && !rect.overlay)
              .reduce((sum, rect) => sum + area(rect), 0),
            stairsBefore: option.rects.filter((rect) => rect.kind === "stair" && !rect.overlay).length,
            stairsAfter: report.stairs, apartments: report.apartments, areaDelta: report.areaDelta,
            maxTravel: report.audit.escape.maxTravel, maxNearest: report.audit.escape.maxNearest,
            minStairDistance: report.audit.minStairDistance, deadEnds: report.audit.escape.deadEnds.length } };
      });
      return joined;
    }
    reports.forEach((report) => failureReasons.set(report.reason, (failureReasons.get(report.reason) || 0) + 1));
  }
  const detail = `no constructible joined corridor passed the oriented audits in ${evaluated} deterministic connector trials${failureReasons.size ? ` · ${[...failureReasons.entries()].map(([reason, count]) => `${reason}: ${count}`).join(" · ")}` : ""}`;
  return options.map((option, levelIndex) => lowerLevels.includes(levelIndex)
    ? { ...option, feasible: false, join: { ok: false, strategy: strategy.id, trialCount: evaluated, reason: detail } }
    : option);
}

function auditExactJoinedCorridorFloor(floor, levelIndex, settings) {
  const rects = (floor.rects || []).filter((rect) => !rect.overlay);
  const apartments = rects.filter((rect) => rect.kind === "apt");
  const stairs = rects.filter((rect) => rect.kind === "stair");
  const lifts = rects.filter((rect) => rect.kind === "lift");
  const portals = rects.filter((rect) => rect.kind === "portal");
  const lobbies = rects.filter((rect) => rect.kind === "lobby");
  const outline = floor.outline;
  const circulation = rects.filter((rect) => ["corridor", "gallery", "core"].includes(rect.kind));
  const doorCirculation = circulation;
  const containmentFailures = rects.filter((rect) => !exactRectangleInsidePolygon(rect, outline));
  const daylightFailures = apartments.filter((rect) => !exactApartmentPolygonDaylight(rect, outline, EXACT_POLYGON_FACADE_TOLERANCE));
  const overlapFailures = [];
  let approvedCirculationOverlaps = 0;
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const overlap = orientedOverlapArea(rects[i], rects[j]);
    if (overlap <= 0.05) continue;
    if (exactJoinedOverlapAllowed(rects[i], rects[j])) approvedCirculationOverlaps++;
    else overlapFailures.push({ a: i, b: j, overlap });
  }
  const union = exactOrientedUnionArea(rects);
  const commUnion = exactOrientedUnionArea(rects.filter((rect) => ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"].includes(rect.kind)));
  const aptArea = apartments.reduce((sum, rect) => sum + area(rect), 0);
  const residualArea = rects.filter((rect) => rect.kind === "residual").reduce((sum, rect) => sum + area(rect), 0);
  const implicitResidual = outline.area - union.area;
  const areaDelta = aptArea + commUnion.area + residualArea + implicitResidual - outline.area;
  const areaOk = union.ok && commUnion.ok && implicitResidual >= -0.1 && Math.abs(areaDelta) <= 0.25;
  const connector = rects.find((rect) => rect.exactCorridorConnector);
  const wingCorridors = [0, 1].map((wingIndex) => circulation.find((rect) => !rect.exactCorridorConnector && (rect.wingIndex ?? 0) === wingIndex));
  const connectorWidthsOk = !!connector && wingCorridors.every((rect) => !!rect) && wingCorridors.every((rect) =>
    Math.abs(connector.d - Math.min(rect.w, rect.d)) <= 0.051);
  const escape = coreEscapeTravel(rects, true);
  const system = escape.systems.length === 1 ? escape.systems[0] : null;
  const liftRequired = settings.liftEnabled !== false;
  const systemsOk = !!system && system.stairs >= 2 && system.portaledStairs === system.stairs && system.directStairs === 0 &&
    system.apartments === apartments.length && apartments.length > 0 &&
    (!liftRequired || (system.lifts >= 1 && system.liftPortaled === system.lifts)) &&
    (liftRequired || system.liftPortaled === system.lifts);
  const failedDeadEnds = escape.deadEnds.filter((deadEnd) => !deadEndRuleOk(deadEnd));
  const weakDoors = apartments.filter((apartment) => Math.max(0, ...doorCirculation.map((circulation) =>
    orientedSharedEdge(apartment, circulation)?.length || 0)) < MIN_CORR - 1e-9);
  const weakAccessLinks = [];
  const accessNodes = rects.filter((rect) => ORIENTED_ACCESS_KINDS.includes(rect.kind) && Number.isInteger(rect.wingIndex));
  for (let i = 0; i < accessNodes.length; i++) for (let j = i + 1; j < accessNodes.length; j++) {
    const a = accessNodes[i], b = accessNodes[j];
    if (![a, b].some((rect) => ["stair", "lift", "portal", "lobby", "entrance"].includes(rect.kind))) continue;
    const shared = orientedSharedEdge(a, b);
    if (shared && shared.length < MIN_CORR - 1e-9) weakAccessLinks.push({ a: a.kind, b: b.kind, width: shared.length });
  }
  const requiredLinksOk = stairs.every((stair) => portals.some((portal) => (orientedSharedEdge(stair, portal)?.length || 0) >= MIN_CORR - 1e-9)) &&
    portals.every((portal) => doorCirculation.some((circulation) => (orientedSharedEdge(portal, circulation)?.length || 0) >= MIN_CORR - 1e-9)) &&
    lifts.every((lift) => lobbies.some((lobby) => (orientedSharedEdge(lift, lobby)?.length || 0) >= MIN_CORR - 1e-9)) &&
    lobbies.every((lobby) => doorCirculation.some((circulation) => (orientedSharedEdge(lobby, circulation)?.length || 0) >= MIN_CORR - 1e-9));
  const badCirculationWidths = circulation.filter((rect) => Math.min(rect.w, rect.d) < MIN_CORR - 1e-9 || Math.min(rect.w, rect.d) > 4 + 1e-9);
  let minStairDistance = stairs.length > 1 ? Infinity : 0;
  for (let i = 0; i < stairs.length; i++) for (let j = i + 1; j < stairs.length; j++) {
    const a = orientedCenter(stairs[i]), b = orientedCenter(stairs[j]);
    minStairDistance = Math.min(minStairDistance, Math.hypot(a.x - b.x, a.z - b.z));
  }
  const components = orientedAccessComponents(rects);
  const joinedComponent = components.find((members) => members.some((rect) => rect.exactCorridorConnector)) || components[0] || [];
  const joinedComponentSet = new Set(joinedComponent);
  const entrances = levelIndex === 0 ? rects.filter((rect) => rect.kind === "entrance") : [];
  const entranceReports = entrances.map((entrance) => {
    const center = orientedCenter(entrance);
    return { entrance, connected: joinedComponentSet.has(entrance),
      width: Math.max(0, ...doorCirculation.map((circulation) => orientedSharedEdge(entrance, circulation)?.length || 0)),
      facade: [0, 1, 2, 3].some((edge) => exactRectangleEdgeOnPolygon(entrance, edge, outline, EXACT_POLYGON_FACADE_TOLERANCE)),
      apartmentHits: apartments.filter((apartment) => orientedOverlapArea(entrance, apartment) > 0.01).length,
      snapOk: !entrance.snapRequired || entrance.snapOk === true,
      nearestStair: stairs.length ? Math.min(...stairs.map((stair) => {
        const other = orientedCenter(stair); return Math.hypot(center.x - other.x, center.z - other.z);
      })) : Infinity };
  });
  const groundOk = levelIndex !== 0 || (entranceReports.length > 0 && entranceReports.every((report) =>
    report.connected && report.facade && report.width >= MIN_CORR - 1e-9 && report.nearestStair <= MAX_ENTRANCE_STAIR + 1e-9));
  const groundImpactOk = levelIndex !== 0 || (entranceReports.length > 0 && entranceReports.every((report) =>
    report.apartmentHits <= 1 && report.snapOk));
  const routesOk = escape.unconnected === 0 && Number.isFinite(escape.maxTravel);
  const checks = [
    { label: `L${levelIndex} joined containment on the exact source ring`, ok: containmentFailures.length === 0,
      detail: `${rects.length} drawn rectangles checked · ${containmentFailures.length} outside` },
    { label: `L${levelIndex} joined source-ring apartment daylight`, ok: daylightFailures.length === 0,
      detail: `${apartments.length} apartments checked · ${daylightFailures.length} without a source facade` },
    { label: `L${levelIndex} joined access geometry without unapproved overlaps`, ok: overlapFailures.length === 0,
      detail: `${approvedCirculationOverlaps} approved circulation junctions · ${overlapFailures.length} unapproved overlaps` },
    { label: `L${levelIndex} joined footprint and union area reconciled`, ok: areaOk,
      detail: `Δ ${areaDelta.toFixed(6)} m² · ${implicitResidual.toFixed(3)} m² exact residual · union ${union.ok && commUnion.ok ? "ok" : "failed"}` },
    { label: `L${levelIndex} joined corridor system, stairs and lifts`, ok: systemsOk,
      detail: system ? `${system.apartments} apartments · ${system.portaledStairs}/${system.stairs} portaled stairs · ${system.liftPortaled}/${system.lifts} portaled lifts · ${escape.systems.length} system` : `${escape.systems.length} separate circulation systems` },
    { label: `L${levelIndex} joined second escape direction`, ok: routesOk,
      detail: `${escape.unconnected} unconnected doors · second stair ${Number.isFinite(escape.maxTravel) ? `${escape.maxTravel.toFixed(1)} m` : "not everywhere"}` },
    { label: `L${levelIndex} joined drawn dead-end rule`, ok: failedDeadEnds.length === 0,
      detail: `${escape.deadEnds.length} drawn dead ends · ${failedDeadEnds.length} without a landing stair or one-apartment exception` },
    { label: `L${levelIndex} joined apartment and access door widths ≥ ${MIN_CORR} m`, ok: weakDoors.length === 0 && weakAccessLinks.length === 0 && requiredLinksOk,
      detail: `${weakDoors.length} weak apartment doors · ${weakAccessLinks.length} weak access contacts · portals and lobbies ${requiredLinksOk ? "pass" : "fail"}` },
    { label: `L${levelIndex} joined circulation widths ${MIN_CORR}–4 m`, ok: badCirculationWidths.length === 0,
      detail: badCirculationWidths.length ? `${badCirculationWidths.length} circulation rectangles outside the width band` : `${circulation.length} corridor rectangles checked` },
    { label: `L${levelIndex} joined connector continues both corridor widths`, ok: connectorWidthsOk,
      detail: connector && wingCorridors.every((rect) => !!rect) ? `connector ${connector.d.toFixed(3)} m · wings ${wingCorridors.map((rect) => Math.min(rect.w, rect.d).toFixed(3)).join(" / ")} m` : "connector or one wing corridor missing" },
    { label: `L${levelIndex} joined stair spacing ≥ ${MIN_STAIR_GAP} m`, ok: minStairDistance >= MIN_STAIR_GAP - 1e-9,
      detail: `closest pair ${Number.isFinite(minStairDistance) ? `${minStairDistance.toFixed(2)} m` : "n/a"}` },
  ];
  if (levelIndex === 0) checks.push(
    { label: "L0 joined ground entrances, facades and stair proximity", ok: groundOk,
      detail: entranceReports.length ? entranceReports.map((report) => `${report.connected ? "connected" : "disconnected"} · ${report.facade ? "facade" : "no facade"} · ${report.width.toFixed(2)} m door · ${Number.isFinite(report.nearestStair) ? `${report.nearestStair.toFixed(1)} m to stair` : "no stair"}`).join(" · ") : "no ground entrance" },
    { label: "L0 joined ground entrance impact and module snap", ok: groundImpactOk,
      detail: entranceReports.length ? entranceReports.map((report) => `${report.apartmentHits} apartment hits · ${report.snapOk ? "grid/modules ok" : "snap failed"}`).join(" · ") : "no ground entrance" }
  );
  return { ok: checks.every((check) => check.ok), checks, escape, systemsOk, routesOk, failedDeadEnds,
    weakDoors, weakAccessLinks, requiredLinksOk, badCirculationWidths, minStairDistance, entranceReports, groundOk, groundImpactOk,
    containmentFailures, daylightFailures, overlapFailures, approvedCirculationOverlaps, connectorWidthsOk,
    union, commUnion, aptArea, residualArea, implicitResidual, areaDelta, areaOk };
}

function exactPolygonFailureLayout(model, typology, seed, settings, message) {
  const floors = model.levels.map((level, index) => ({ level: index, rects: [], bars: [], outline: level.outline,
    apts: 0, aptArea: 0, commArea: 0, otherArea: level.outline.area, outlineResidualArea: level.outline.area, allocated: 0 }));
  return { typology, label: `${TYPE_LABEL[typology] || typology} · exact polygon outline`, seed, bars: [], W: model.bounds.W, D: model.bounds.D,
    floors, footprintArea: model.levels[0].outline.area, outlineAreaTotal: model.levels.reduce((sum, level) => sum + level.outline.area, 0),
    unallocatedOutlineArea: floors.reduce((sum, floor) => sum + Math.max(0, floor.outlineResidualArea), 0),
    topFloorM: (model.levels.length - 1) * model.floorHeight, liftEnabled: settings.liftEnabled !== false, liftMandatory: false, liftCount: 0,
    layoutSystem: settings.layoutSystem || "free", gridSize: settings.gridSize || DEFAULT_GRID, allowedWidths: settings.allowedWidths || [],
    allowedDepths: settings.allowedDepths || [], preferredWidths: settings.preferredWidths || [], rects: [], groundRects: [],
    checks: [{ label: "Exact polygon generation", ok: false, detail: message }], feasible: false,
    stairContinuity: auditStairGroundContinuity(floors), note: "Exact outline generation failed explicitly; no rectangular substitution was made.",
    maxTravel: Infinity, aptCount: 0, aptTotal: 0, commTotal: 0, otherTotal: floors.reduce((sum, floor) => sum + floor.otherArea, 0),
    daylightLongest: 0, efficiency: 0, polygonMode: true, oriented: true, orientedDesignParts: [], polygonEvaluationCount: 1,
    polygonWingCounts: floors.map(() => 0), multiWing: false, maxPolygonWingsPerLevel: 0,
    polygonResidualRegions: floors.length, polygonSmallResidualRegions: floors.filter((floor) => floor.outlineResidualArea < SMALL_RESIDUAL_MIN_AREA).length };
}
function assembleExactPolygonLayout(model, options, typology, seed, settings, program, strategy) {
  const commKinds = ["corridor", "gallery", "stair", "portal", "lift", "lobby", "core", "entrance"];
  const facadeTolerance = typology === "corridor" && settings.modular && settings.layoutSystem === "supplier"
    ? EXACT_POLYGON_FACADE_TOLERANCE : EXACT_POLYGON_TOLERANCE;
  const floors = options.map((option, levelIndex) => {
    const outline = model.levels[levelIndex].outline;
    const rects = option.rects;
    const apartments = rects.filter((rect) => rect.kind === "apt" && !rect.overlay);
    const circulation = rects.filter((rect) => commKinds.includes(rect.kind) && !rect.overlay);
    const residual = rects.filter((rect) => rect.kind === "residual" && !rect.overlay);
    const sum = (list) => list.reduce((total, rect) => total + area(rect), 0);
    const joined = !!option.join?.ok;
    const union = joined ? exactOrientedUnionArea(rects) : null;
    const commUnion = joined ? exactOrientedUnionArea(circulation) : null;
    const aptArea = sum(apartments), residualArea = sum(residual);
    const commArea = joined ? commUnion.area : sum(circulation);
    const allocated = joined ? union.area : rects.filter((rect) => !rect.overlay).reduce((total, rect) => total + area(rect), 0);
    const implicitResidual = outline.area - allocated;
    const reconciliationDelta = aptArea + commArea + residualArea + implicitResidual - outline.area;
    const floorBars = option.bars || [option.bar];
    return { level: levelIndex, rects, bars: floorBars, outline, apts: apartments.length, aptArea, commArea,
      otherArea: residualArea + Math.max(0, implicitResidual), outlineResidualArea: implicitResidual, allocated,
      joined, join: option.join || null, unionOk: joined ? union.ok && commUnion.ok : true, reconciliationDelta,
      generationArea: option.generationArea ?? option.candidate.area, wingCount: floorBars.length,
      exteriorDaylight: apartments.filter((rect) => exactApartmentPolygonDaylight(rect, outline, facadeTolerance)).length,
      longestDaylight: apartments.filter((rect) => exactApartmentLongestPolygonDaylight(rect, outline, facadeTolerance)).length };
  });
  const checks = [];
  options.forEach((option, levelIndex) => {
    if (option.join?.ok) return;
    option.local.checks.forEach((check) => checks.push({ ...check, label: `L${levelIndex}: ${check.label}` }));
  });
  const containmentFailures = [];
  floors.forEach((floor) => floor.rects.forEach((rect, rectIndex) => {
    if (!rect.overlay && !exactRectangleInsidePolygon(rect, floor.outline)) containmentFailures.push(`L${floor.level} rect ${rectIndex + 1}`);
  }));
  const overlapFailures = [];
  let approvedCirculationOverlaps = 0;
  floors.forEach((floor) => {
    const drawn = floor.rects.filter((rect) => !rect.overlay);
    for (let i = 0; i < drawn.length; i++) for (let j = i + 1; j < drawn.length; j++) {
      const overlap = orientedOverlapArea(drawn[i], drawn[j]);
      if (overlap <= 0.05) continue;
      if (floor.joined && exactJoinedOverlapAllowed(drawn[i], drawn[j])) { approvedCirculationOverlaps++; continue; }
      overlapFailures.push(`L${floor.level} rect ${i + 1}/${j + 1}: ${overlap.toFixed(2)} m²`);
    }
  });
  const coverageFailures = floors.filter((floor) => {
    const outlineDelta = Math.abs(floor.aptArea + floor.commArea + floor.otherArea - floor.outline.area) > 0.25;
    if (floor.joined) return floor.outlineResidualArea < -0.1 || outlineDelta || !floor.unionOk || Math.abs(floor.reconciliationDelta) > 0.25;
    return floor.outlineResidualArea < -0.1 || Math.abs(floor.allocated - floor.generationArea) > 0.2 || outlineDelta;
  });
  const daylightFailures = floors.flatMap((floor) => floor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay && !exactApartmentPolygonDaylight(rect, floor.outline, facadeTolerance))
    .map((rect) => `L${floor.level} apartment at (${round1(orientedCenter(rect).x)}, ${round1(orientedCenter(rect).z)})`));
  const continuity = auditStairGroundContinuity(floors);
  const maxWingCount = Math.max(0, ...floors.map((floor) => floor.bars.length));
  const crossWing = maxWingCount > 1 ? orientedCrossWingAudit(floors, Array.from({ length: maxWingCount }, () => typology)) : null;
  checks.push(
    { label: "Drawn geometry inside each exact imported outline", ok: containmentFailures.length === 0,
      detail: containmentFailures.length ? containmentFailures.slice(0, 8).join(" · ") : `${floors.length} per-level rings checked without bounding-box substitution` },
    { label: approvedCirculationOverlaps ? "Drawn rectangles do not overlap except approved circulation junctions" : "Drawn rectangles do not overlap inside the exact outline", ok: overlapFailures.length === 0,
      detail: overlapFailures.length ? overlapFailures.slice(0, 8).join(" · ") : approvedCirculationOverlaps
        ? `${approvedCirculationOverlaps} circulation-only junction overlaps counted as union area · every apartment, shaft, portal, lift, lobby, entrance and residual pair remains overlap-free`
        : "every non-overlay drawn rectangle pair has no positive-area overlap" },
    { label: "Exact polygon area reconciliation", ok: coverageFailures.length === 0,
      detail: coverageFailures.length ? coverageFailures.map((floor) => `L${floor.level}: ${floor.outlineResidualArea.toFixed(2)} m² unallocated · Δ ${floor.reconciliationDelta.toFixed(3)} m² · union ${floor.unionOk ? "ok" : "failed"}`).join(" · ") : floors.map((floor) => `L${floor.level} ${floor.outline.area.toFixed(3)} m² = ${floor.allocated.toFixed(3)} drawn + ${Math.max(0, floor.outlineResidualArea).toFixed(3)} exact residual`).join(" · ") },
    { label: "Apartment daylight on imported exterior edges", ok: daylightFailures.length === 0,
      detail: daylightFailures.length ? daylightFailures.slice(0, 8).join(" · ") : "every drawn apartment has a full edge on its own level's source ring" },
    { label: "Stair shafts continuous to ground floor", ok: continuity.ok, detail: stairContinuityDetail(continuity) },
    { label: "Exact outline generation scope", info: true, ok: true,
      detail: "Conservative fully contained rectangular infill only · all remaining source-polygon area is explicit leftover · non-rectangular infill is rejected, never approximated" }
  );
  options.forEach((option, levelIndex) => {
    if (!option.join) return;
    if (!option.join.ok) {
      checks.push({ label: `L${levelIndex} joined lower corridor connection`, ok: false, detail: option.join.reason });
      return;
    }
    const audit = auditExactJoinedCorridorFloor(floors[levelIndex], levelIndex, settings);
    const supplierAudit = auditExactJoinedSupplierModules(option, floors[levelIndex].rects, settings, levelIndex);
    floors[levelIndex].joinedAudit = audit;
    floors[levelIndex].joinedSupplierAudit = supplierAudit;
    checks.push(...audit.checks, ...supplierAudit.checks);
    checks.push({ label: `L${levelIndex} joined corridor connector`, info: true, ok: audit.ok && supplierAudit.ok,
      detail: `${option.join.connector.w.toFixed(2)} m long × ${option.join.connector.d.toFixed(2)} m wide · stairs ${option.join.stairsBefore} → ${option.join.stairsAfter} · ${option.join.removedAccess.filter((rect) => rect.kind === "stair").length} inner stair/portal set removed · ${option.join.removedResidualArea.toFixed(1)} m² residual replaced · ${option.join.windowlessResidualRemaining.toFixed(1)} m² windowless residual remains · ${option.join.trialCount} deterministic trials · area Δ ${option.join.areaDelta.toFixed(3)} m²` });
  });
  const daylightConverted = options.reduce((sum, option) => sum + (option.daylightConverted || 0), 0);
  const daylightResidualArea = options.reduce((sum, option) => sum + (option.daylightResidualArea || 0), 0);
  if (daylightConverted > 0) checks.push({ label: "Exact-outline daylight residual conversion", info: true, ok: true,
    detail: `${daylightConverted} local apartment${daylightConverted === 1 ? "" : "s"} without a source-ring facade became explicit residual · ${daylightResidualArea.toFixed(3)} m² · every remaining drawn apartment passes the hard daylight audit` });
  if (strategy.corridorSupplierLowerCommon) {
    const emptiedWings = (strategy.daylightResidualLevels || []).flatMap((levelIndex) => {
      const floor = floors[levelIndex];
      return floor.bars.map((bar, wingIndex) => ({ bar, wingIndex: bar.wingIndex ?? wingIndex })).filter(({ wingIndex }) =>
        !floor.rects.some((rect) => rect.kind === "apt" && !rect.overlay && (rect.wingIndex ?? 0) === wingIndex))
        .map(({ wingIndex }) => `L${levelIndex} W${wingIndex + 1}`);
    });
    checks.push({ label: "Daylight conversion leaves apartments in every lower-level corridor wing", ok: emptiedWings.length === 0,
      detail: emptiedWings.length ? emptiedWings.join(" · ") : "every shared lower-level generation wing retains at least one source-daylit apartment" });
  }
  if (maxWingCount > 1) {
    const wingOverlapFailures = floors.flatMap((floor) => exactPolygonWingOverlapFailures(floor.bars)
      .map((failure) => `L${floor.level} W${failure.wings[0]}/W${failure.wings[1]}: ${failure.area.toFixed(6)} m²`));
    checks.push(
      { label: "Generation wing footprints do not overlap", ok: wingOverlapFailures.length === 0,
        detail: wingOverlapFailures.length ? wingOverlapFailures.slice(0, 8).join(" · ") : `${floors.map((floor) => `L${floor.level} ${floor.bars.length}`).join(" / ")} wings per level · touching is allowed, positive-area overlap is rejected` },
      { label: "Cross-wing stair spacing ≥ 15 m within connected systems", ok: crossWing.spacing.length === 0,
        detail: crossWing.spacing.length ? crossWing.spacing.slice(0, 8).map((item) => `L${item.level} wings ${item.wings.join("/")}: ${round1(item.distance)} m`).join(" · ") : `${crossWing.connections} connected cross-wing level system${crossWing.connections === 1 ? "" : "s"} checked` }
    );
    if (typology === "portiek") checks.push({ label: "Portiek wings remain disconnected", ok: crossWing.portiek.length === 0,
      detail: crossWing.portiek.length ? crossWing.portiek.slice(0, 8).map((item) => `L${item.level} wings ${item.wings.join("/")}`).join(" · ") : "no shared access geometry between portiek wings" });
  }
  if (model.continuousSides) checks.push({
    label: "Continuous geometric sides at arbitrary angles", info: true, ok: true,
    detail: `${model.geometricSideCount} sides extracted · ${model.nonOrthogonalSideCount} non-orthogonal · ${model.sidesWithContinuousCandidates}/${model.geometricSideCount} sides with contained candidates · ${model.continuousSideCandidateCount} side-aligned candidates · ${strategy.multiWing ? `multi-wing strategy selected · ${strategy.id}` : strategy.continuous ? "continuous-side strategy selected" : "base strategy selected; continuous alternatives remain in the search"}`
  });
  if (typology === "rowhouses" && model.levels.length > 3) checks.push({ label: "Rowhouse level cap", ok: false, detail: `${model.levels.length} imported levels exceed the existing three-level rowhouse generator cap.` });
  if (typology === "portiek") {
    const topM = (model.levels.length - 1) * model.floorHeight;
    const dwellings = floors.reduce((sum, floor) => sum + floor.apts, 0);
    const go = floors.reduce((sum, floor) => sum + floor.outline.area, 0);
    const maxApt = Math.max(0, ...floors.flatMap((floor) => floor.rects.filter((rect) => rect.kind === "apt").map((rect) => area(rect))));
    const variantA = dwellings <= 6 && topM <= 6 + 1e-9;
    const variantB = go <= 800 + 1e-9 && maxApt <= 150 + 1e-9 && topM <= 12.5 + 1e-9;
    checks.push({ label: "Portiek eligibility against exact outline area", ok: variantA || variantB,
      detail: `${variantA ? "variant A passes" : "variant A fails"} · ${variantB ? "variant B passes" : "variant B fails"} · ${dwellings} dwellings · ${go.toFixed(1)} m² exact GO · top ${topM.toFixed(1)} m` });
  }
  if (settings.layoutSystem === "supplier") {
    const apartments = floors.flatMap((floor) => floor.rects.filter((rect) => rect.kind === "apt" && !rect.overlay));
    const audit = supplierDimensionAudit(apartments, settings);
    checks.push({ label: "Exact supplier modules and depths after polygon transform", ok: audit.ok,
      detail: `${audit.apartmentCount} apartments · ${audit.moduleCount} modules · ${audit.missingModules} missing module data · ${audit.badWidths} invalid widths · ${audit.badDepths} invalid depths` });
  }
  const aptCount = floors.reduce((sum, floor) => sum + floor.apts, 0);
  const aptTotal = floors.reduce((sum, floor) => sum + floor.aptArea, 0);
  const commTotal = floors.reduce((sum, floor) => sum + floor.commArea, 0);
  const otherTotal = floors.reduce((sum, floor) => sum + floor.otherArea, 0);
  const apartmentUnits = floors.reduce((sum, floor) => sum + floor.apts, 0);
  const longestOk = floors.reduce((sum, floor) => sum + floor.longestDaylight, 0);
  const topFloorM = (model.levels.length - 1) * model.floorHeight;
  const liftMandatory = typology === "core" || (["corridor", "gallery"].includes(typology) && topFloorM > 10);
  const hardChecksOk = checks.every((check) => check.info || check.ok);
  const feasible = options.every((option) => option.feasible) && hardChecksOk && continuity.ok && aptCount > 0;
  const outlineAreaTotal = floors.reduce((sum, floor) => sum + floor.outline.area, 0);
  const joinedCorridors = options.map((option, levelIndex) => option.join ? { level: levelIndex, ...option.join } : null).filter(Boolean);
  const joinedSummary = joinedCorridors.filter((join) => join.ok).map((join) =>
    `L${join.level} ${join.stairsBefore}→${join.stairsAfter} stairs · ${join.connector.w.toFixed(1)}×${join.connector.d.toFixed(1)} m connector`).join(" · ");
  return { typology, label: `${TYPE_LABEL[typology] || typology} · exact polygon outline`, seed: Number(seed) >>> 0,
    bars: floors[0]?.bars || [], W: model.bounds.W, D: model.bounds.D, modular: !!settings.modular, snapGrid: settings.snapGrid !== false,
    liftEnabled: settings.liftEnabled !== false, floors, footprintArea: model.levels[0].outline.area, outlineAreaTotal,
    unallocatedOutlineArea: floors.reduce((sum, floor) => sum + Math.max(0, floor.outlineResidualArea), 0), topFloorM, liftMandatory,
    liftMandatoryReason: liftMandatory ? (typology === "core" ? "central core layouts always need one" : `the top floor is ${round1(topFloorM)} m, above 10 m`) : "",
    liftCount: Math.max(0, ...floors.map((floor) => floor.rects.filter((rect) => rect.kind === "lift" && !rect.overlay).length)),
    ...layoutSystemMetadata(settings), ...(settings.endApts === false ? {} : { endApts: true }), rects: floors[0]?.rects || [], groundRects: floors[0]?.rects || [],
    checks, feasible, stairContinuity: continuity, note: `${strategy.id} · exact per-level source rings preserved · ${floors.map((floor) => `L${floor.level} ${floor.outline.area.toFixed(1)} m² / ${floor.bars.length} wing${floor.bars.length === 1 ? "" : "s"}`).join(" · ")}${joinedSummary ? ` · joined ${joinedSummary}` : ""} · unallocated source-polygon area remains leftover`,
    maxTravel: Math.max(...options.map((option) => option.local.maxTravel ?? 0)), access: { kind: "exact-polygon-levels", strategy: strategy.id, wingCounts: floors.map((floor) => floor.bars.length) },
    joinedCorridors,
    oriented: true, orientedDesignParts: options.flatMap((option) => option.designs || [{ design: option.design }]), polygonMode: true, polygonStrategy: strategy.id,
    polygonWingCounts: floors.map((floor) => floor.bars.length), multiWing: maxWingCount > 1, maxPolygonWingsPerLevel: maxWingCount,
    continuousSides: !!model.continuousSides, continuousStrategySelected: !!strategy.continuous,
    geometricSideCount: model.geometricSideCount, nonOrthogonalSideCount: model.nonOrthogonalSideCount,
    sidesWithContinuousCandidates: model.sidesWithContinuousCandidates,
    continuousSideCandidateCount: model.continuousSideCandidateCount,
    polygonResidualRegions: floors.filter((floor) => floor.outlineResidualArea > 1e-6).length,
    polygonSmallResidualRegions: floors.filter((floor) => floor.outlineResidualArea > 1e-6 && floor.outlineResidualArea < SMALL_RESIDUAL_MIN_AREA).length,
    exactDaylightConverted: daylightConverted, exactDaylightResidualArea: daylightResidualArea,
    nFloors: floors.length, aptCount, aptTotal, commTotal, otherTotal, daylightLongest: apartmentUnits ? longestOk / apartmentUnits : 0,
    efficiency: aptTotal / Math.max(1, aptTotal + commTotal + otherTotal), outlineFloorHeight: model.floorHeight };
}
function generateExactPolygonLayout({ model, typology, seed, modular, endApts = true, program = DEFAULT_PROGRAM, snapGrid = true, liftEnabled = true,
  layoutSystem = "free", gridSize = DEFAULT_GRID, allowedWidths = [], allowedDepths = [], preferredWidths = [], targetAptCount = null }) {
  const settings = { modular: !!modular, endApts, snapGrid, liftEnabled, layoutSystem, gridSize: gridSizeFor({ gridSize }),
    prototypeSides: !!model.continuousSides,
    allowedWidths: normalizedDimensions(allowedWidths), allowedDepths: normalizedDimensions(allowedDepths), preferredWidths: normalizedDimensions(preferredWidths) };
  const types = typology === "auto" ? GEN_TYPES : [typology];
  if (types.some((type) => !GEN_TYPES.includes(type))) throw new Error(`Unknown typology ${typology}.`);
  const strategyCount = typology === "auto" ? 5 : 7;
  const strategies = typology === "corridor" && settings.modular && settings.layoutSystem === "supplier"
    ? exactPolygonCorridorSupplierStrategies(model, strategyCount, settings)
    : exactPolygonStrategies(model, strategyCount, typology !== "auto");
  const candidates = [];
  let evaluationCount = 0;
  for (const strategy of strategies) {
    const strategySeedOffset = Number.isFinite(strategy.seedOffset) ? strategy.seedOffset : strategy.id.length;
    const strategySettings = strategy.daylightResidualLevels
      ? { ...settings, exactDaylightResidualLevels: strategy.daylightResidualLevels }
      : settings;
    for (const [typeIndex, type] of types.entries()) {
      try {
        const generatedOptions = model.levels.map((level, levelIndex) => {
          const optionSeed = strategy.common
            ? (Number(seed) + typeIndex * 15485863 + strategySeedOffset * 7919) >>> 0
            : (Number(seed) + typeIndex * 15485863 + levelIndex * 104729 + strategySeedOffset * 7919) >>> 0;
          const choice = strategy.choices[levelIndex];
          return Array.isArray(choice)
            ? generateExactPolygonWingSetLevel(model, levelIndex, choice, type, optionSeed, strategySettings, program)
            : generateExactPolygonLevel(model, levelIndex, choice, type, optionSeed, strategySettings, program);
        });
        const options = strategy.corridorSupplierJoined && type === "corridor"
          ? joinExactCorridorSupplierLowerWings(model, generatedOptions, strategySettings, strategy)
          : generatedOptions;
        const layout = assembleExactPolygonLayout(model, options, type, seed, strategySettings, program, strategy);
        evaluateLayoutEvaluation(layout, program, { targetAptCount });
        layout.polygonEvaluationCount = 1;
        candidates.push(layout);
        evaluationCount++;
      } catch (error) {
        const failure = exactPolygonFailureLayout(model, type, seed, settings, error instanceof Error ? error.message : String(error));
        evaluateLayoutEvaluation(failure, program, { targetAptCount });
        candidates.push(failure);
        evaluationCount++;
      }
    }
  }
  if (!candidates.length) return exactPolygonFailureLayout(model, typology === "auto" ? "rowhouses" : typology, seed, settings, "No exact polygon strategy could be evaluated.");
  const best = rankLayouts(candidates)[0].layout;
  best.polygonEvaluationCount = evaluationCount;
  best.polygonStrategyCount = strategies.length;
  return best;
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

function PlanSVG({ floor, W, D, bars, exactModules, program }) {
  const outline = floor.outline || null;
  const drawnBars = outline ? [] : bars;
  const contentBounds = orientedBounds([...drawnBars, ...floor.rects]);
  const hasDrawnContent = drawnBars.length > 0 || floor.rects.length > 0;
  const bounds = outline ? (hasDrawnContent ? {
    minX: Math.min(outline.bounds.minX, contentBounds.minX), minZ: Math.min(outline.bounds.minZ, contentBounds.minZ),
    maxX: Math.max(outline.bounds.maxX, contentBounds.maxX), maxZ: Math.max(outline.bounds.maxZ, contentBounds.maxZ),
  } : { ...outline.bounds }) : contentBounds;
  bounds.W = bounds.maxX - bounds.minX;
  bounds.D = bounds.maxZ - bounds.minZ;
  const planW = bounds.W || W, planD = bounds.D || D;
  const pad = Math.max(planW, planD) * 0.04;
  const fs = Math.max(planW, planD) * 0.032;
  const residualPatternId = `exact-residual-${floor.level}`;
  return (
    <svg viewBox={`${bounds.minX - pad} ${bounds.minZ - pad} ${planW + 2 * pad} ${planD + 2 * pad}`} className="w-full h-auto bg-white rounded-lg" role="img" aria-label={outline ? `Exact imported outline for level ${floor.level}; hatched source-polygon area is unallocated leftover` : exactModules ? "Floorplan with dashed supplier module boundaries" : "Floorplan"}>
      {outline && <>
        <defs>
          <pattern id={residualPatternId} width={fs * 0.8} height={fs * 0.8} patternUnits="userSpaceOnUse" patternTransform={`rotate(45)`}>
            <rect width={fs * 0.8} height={fs * 0.8} fill="#f1f5f9" />
            <line x1={0} y1={0} x2={0} y2={fs * 0.8} stroke="#cbd5e1" strokeWidth={fs * 0.09} />
          </pattern>
        </defs>
        <polygon points={outline.points.map((point) => `${point.x},${point.z}`).join(" ")} fill={`url(#${residualPatternId})`} stroke="#0f172a" strokeWidth={fs * 0.14} strokeLinejoin="round" />
      </>}
      {drawnBars.map((b, i) => (
        <g key={`base${i}`} transform={`translate(${b.x} ${b.z}) rotate(${normalizedAngleDegrees(b.angle)})`}>
          <rect x={0} y={0} width={b.w} height={b.d} fill="#f8fafc" stroke="#0f172a" strokeWidth={fs * 0.12} />
        </g>
      ))}
      {floor.rects.map((r, i) => {
        const st = KIND_STYLE[r.kind] || KIND_STYLE.residual;
        const apartmentStyle = r.kind === "apt" ? apartmentRectStyle(r, program, floor.level, i) : null;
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
              fill={apartmentStyle?.fill || st.fill} stroke={apartmentStyle?.stroke || st.stroke} strokeWidth={fs * 0.08}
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
  if (p.outlineJSON) return parseOutlineJSON(p.outlineJSON, p.name);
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
  const [presetId, setPresetId] = useState("l60");
  const [volume, setVolume] = useState(() => volumeFromPreset(PRESETS.find((preset) => preset.id === "l60")));
  const [typology, setTypology] = useState("auto");
  const [seedInput, setSeedInput] = useState("1");
  const [layoutSystem, setLayoutSystem] = useState("free");
  const [widthInput, setWidthInput] = useState(formatDimensions(DEFAULT_PREFERRED_WIDTHS));
  const [depthInput, setDepthInput] = useState(formatDimensions(DEFAULT_SUPPLIER_DEPTHS));
  const [gridInput, setGridInput] = useState(String(DEFAULT_GRID));
  const [snapGrid, setSnapGrid] = useState(true);
  const [liftEnabled, setLiftEnabled] = useState(true);
  const [continuousSides, setContinuousSides] = useState(true);
  const [cornerOptimize, setCornerOptimize] = useState(true);
  const [program, setProgram] = useState(() => DEFAULT_PROGRAM.map((category) => ({ ...category })));
  const [targetAptCount, setTargetAptCount] = useState("");
  const [candidateCount, setCandidateCount] = useState(32);
  const [generationCount, setGenerationCount] = useState(DEFAULT_GENERATIONS);
  const [candidatePool, setCandidatePool] = useState([]);
  const [layout, setLayout] = useState(null);
  const [tab, setTab] = useState("input");
  const [level, setLevel] = useState(0);
  const [objError, setObjError] = useState("");
  const [outlineError, setOutlineError] = useState("");
  const [pendingOutline, setPendingOutline] = useState(false);
  const [programError, setProgramError] = useState("");

  const isPolygon = !!volume.exactOutlines && Array.isArray(volume.outlines);
  const extractedSides = isPolygon ? volume.outlines.flatMap((outline) => extractPolygonGeometricSides(outline)) : [];
  const nonOrthogonalSides = extractedSides.filter(geometricSideIsNonOrthogonal).length;
  const modular = layoutSystem === "supplier";
  const cornerEligible = !isPolygon && cornerOptimizationEligible({ bars: volume.bars, floorsN: Math.max(1, Math.min(12, Math.round(volume.h / FLOOR_H))),
    typology, modular, endApts: true, program, layoutSystem });
  const candidateLimit = isPolygon ? EXACT_POLYGON_MAX_CANDIDATES : 128;
  const generationLimit = isPolygon ? EXACT_POLYGON_MAX_GENERATIONS : MAX_GENERATIONS;
  const plannedCandidateCount = Math.max(1, Math.min(candidateLimit, Math.round(Number(candidateCount)) || 1));
  const plannedGenerationCount = Math.max(1, Math.min(generationLimit, Math.round(Number(generationCount)) || 1));
  const plannedEvaluations = plannedCandidateCount * plannedGenerationCount + (cornerOptimize && cornerEligible ? plannedCandidateCount : 0);
  const doGenerate = (vol = volume, typ = typology, seedStr = seedInput, system = layoutSystem, showPlans = false, snap = snapGrid, lift = liftEnabled, programInput = program, countInput = candidateCount, targetInput = targetAptCount, generationsInput = generationCount, sidesInput = continuousSides, cornerInput = cornerOptimize) => {
    const seed = String(seedStr).trim() === "" ? Math.floor(Math.random() * 1e9) : Number(seedStr) || 0;
    const floorsN = Math.max(1, Math.min(12, Math.round(vol.h / FLOOR_H)));
    const polygonInput = !!vol.exactOutlines && Array.isArray(vol.outlines);
    const count = Math.max(1, Math.min(128, Math.round(Number(countInput)) || 1));
    const generations = Math.max(1, Math.min(MAX_GENERATIONS, Math.round(Number(generationsInput)) || 1));
    try {
      const targetCount = String(targetInput).trim() === "" ? null : Number(targetInput);
      if (targetCount !== null && (!Number.isInteger(targetCount) || targetCount < 1 || targetCount > 10000)) {
        throw new Error("Target apartments must be a whole number between 1 and 10,000, or left blank.");
      }
      const categories = validateProgramInput(programInput);
      const mod = system === "supplier";
      const widths = system === "free" ? [] : parseDimensionInput(widthInput, system === "supplier" ? "Module widths" : "Preferred widths");
      const depths = mod ? parseDimensionInput(depthInput, "Module depths") : [];
      const gridSize = mod ? DEFAULT_GRID : Number(gridInput);
      if (!Number.isFinite(gridSize) || gridSize <= 0 || gridSize > 10) throw new Error("Grid increment must be greater than 0 and at most 10 m.");
      const result = generateDesignCandidates({
        bars: vol.bars, floorsN, typology: typ, baseSeed: seed, modular: mod, endApts: true,
        snapGrid: mod ? true : snap, liftEnabled: lift, program: categories, count, generations,
        layoutSystem: system, gridSize,
        allowedWidths: mod ? widths : null, allowedDepths: mod ? depths : null,
        preferredWidths: system === "nl600" ? widths : null,
        targetAptCount: targetCount,
        prototypeSides: sidesInput,
        cornerStairMerge: cornerInput && !polygonInput,
        outlines: polygonInput ? vol.outlines : null,
        outlineFloorHeight: polygonInput ? vol.outlineFloorHeight : FLOOR_H,
      });
      setLayout(result.best);
      setCandidatePool(result.pool);
      setProgramError("");
      setPendingOutline(false);
      setCandidateCount(result.search.populationSize);
      setGenerationCount(result.search.generationCount);
      setLevel(0);
      setSeedInput(String(seed));
      if (showPlans) setTab("plans");
    } catch (error) {
      setProgramError(error instanceof Error ? error.message : "Could not generate with these settings.");
    }
  };

  const changeLiftEnabled = () => {
    setLiftEnabled((current) => !current);
  };

  const selectCandidate = (candidateId, showPlans = false) => {
    const selected = candidatePool.find((candidate) => String(candidate.candidateId ?? candidate.seed) === String(candidateId));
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

  useEffect(() => { doGenerate(); }, []); // Initial layout only; later parameter changes wait for Generate.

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
    setTypology((current) => typologyForPreset(p.id, current));
    setObjError("");
    setOutlineError("");
    setPendingOutline(false);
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
        setOutlineError("");
        setPendingOutline(true);
        setProgramError("");
      } catch (err) {
        setObjError(err instanceof Error ? err.message : "Could not parse the OBJ mesh.");
        setPendingOutline(false);
      }
    };
    reader.onerror = () => setObjError("Could not read the selected OBJ file.");
    reader.readAsText(f);
    e.target.value = "";
  };

  const onOutlineFile = (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const v = parseOutlineJSON(String(reader.result), f.name);
        setPresetId("custom");
        setVolume(v);
        setOutlineError("");
        setObjError("");
        setPendingOutline(true);
        setProgramError("");
      } catch (err) {
        setOutlineError(err instanceof Error ? err.message : "Could not import the exact outline JSON.");
        setPendingOutline(false);
      }
    };
    reader.onerror = () => setOutlineError("Could not read the selected outline JSON file.");
    reader.readAsText(f);
    e.target.value = "";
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
              {!isPolygon && <div className="mt-3 space-y-2">
                <div className="text-sm font-semibold">Wing geometry</div>
                <p className="text-xs text-slate-400">Edit each wing origin X/Z in metres and its rotation around that origin. Any finite angle is accepted. Press Generate to apply changes; positive-area overlaps are reported, not hidden.</p>
                {volume.bars.map((bar, index) => (
                  <div key={`wing-${index}`} className="rounded-lg border border-slate-700 bg-slate-900 p-2">
                    <div className="mb-2 text-xs font-medium">Wing {index + 1} · {round1(bar.w)} × {round1(bar.d)} m</div>
                    <div className="grid grid-cols-3 gap-2">
                      <label className="text-[10px] text-slate-400">Origin X m
                        <input aria-label={`Wing ${index + 1} origin X`} type="number" step="0.1" value={round1(bar.x)}
                          onChange={(e) => updateWingGeometry(index, "x", e.target.value)}
                          className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
                      </label>
                      <label className="text-[10px] text-slate-400">Origin Z m
                        <input aria-label={`Wing ${index + 1} origin Z`} type="number" step="0.1" value={round1(bar.z)}
                          onChange={(e) => updateWingGeometry(index, "z", e.target.value)}
                          className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
                      </label>
                      <label className="text-[10px] text-slate-400">Angle degrees
                        <input aria-label={`Wing ${index + 1} angle`} type="number" step="1" value={round1(normalizedAngleDegrees(bar.angle))}
                          onChange={(e) => updateWingGeometry(index, "angle", e.target.value)}
                          className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
                      </label>
                    </div>
                  </div>
                ))}
              </div>}
              {isPolygon && <div className="mt-3 rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs">
                <div className="font-semibold text-slate-200">Exact per-level outlines</div>
                <p className="mt-1 text-slate-400">Rectangular wing editing is disabled. Each imported ring is the hard footprint for its own level; press Generate to apply this pending import.</p>
                <p className="mt-2 rounded border border-slate-700 bg-slate-950/60 px-2 py-1.5 text-slate-300">Automatic extraction: {extractedSides.length} sides · {nonOrthogonalSides} non-orthogonal. Every ring edge is retained at its actual angle; collinear runs are merged.</p>
                <ul className="mt-2 space-y-1">
                  {volume.outlines.map((outline) => <li key={outline.level} className="flex justify-between gap-3 border-t border-slate-800 pt-1">
                    <span>{outline.level === 0 ? "Ground" : `L${outline.level}`} · {outline.points.length} vertices</span>
                    <span className="text-right text-slate-300">{outline.area.toFixed(3)} m²</span>
                  </li>)}
                </ul>
              </div>}
              <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-600 bg-slate-900 px-3 py-3 text-xs cursor-pointer">
                <span>⬆ Import OBJ file</span>
                <input type="file" accept=".obj" className="hidden" onChange={onFile} />
              </label>
              <label className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-amber-700 bg-amber-400/5 px-3 py-3 text-xs cursor-pointer">
                <span>⬆ Import exact outline JSON</span>
                <input aria-label="Import exact outline JSON" type="file" accept=".json,application/json" className="hidden" onChange={onOutlineFile} />
              </label>
              </div>
              {objError && <p className="mt-1 text-xs text-red-400">{objError}</p>}
              {outlineError && <p role="alert" className="mt-1 text-xs text-red-400">{outlineError}</p>}
              {pendingOutline && <p className="mt-2 rounded-lg border border-amber-700/50 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">Exact per-level outlines imported. The current plan is unchanged until you press Generate.</p>}
              <p className="mt-2 text-xs text-slate-400">
                Active: <span className="text-slate-200">{volume.source}</span>: {volume.W} × {volume.D} m overall, height {volume.h} m ≈ {floorsN} floors
                {isPolygon ? ` · ${volume.outlines.length} exact per-level ring${volume.outlines.length === 1 ? "" : "s"} · floor height ${volume.outlineFloorHeight} m` : ` · ${volume.bars.length} wing${volume.bars.length === 1 ? "" : "s"}`}
                {!isPolygon && volume.bars.some((b) => b.floors !== undefined) && ` · wing floors: ${volume.bars.map((b) => b.floors ?? floorsN).join(" + ")}`}
                {!isPolygon && needsOrientedGeneration(volume.bars) && " · oriented geometry"}
                {!isPolygon && hasOrientedBars(volume.bars) && ` · angles: ${volume.bars.map((b) => `${round1(normalizedAngleDegrees(b.angle))}°`).join(", ")}`}
                {!isPolygon && presetId === "custom" && (volume.source === "Custom oriented wings" ? " (edited wing geometry)" : volume.fallback ? " (no faces found: bounding box used)" : " (actual footprint from mesh)")}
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
                <button onClick={() => { setProgram(DEFAULT_PROGRAM.map((category) => ({ ...category }))); setTargetAptCount(""); setProgramError(""); }}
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
              <label className="mt-3 block text-xs font-medium" htmlFor="target-apartments">Target apartments (optional)</label>
              <input id="target-apartments" type="number" min="1" max="10000" step="1" value={targetAptCount}
                placeholder="Blank = report only" onChange={(e) => { setTargetAptCount(e.target.value); setProgramError(""); }}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
              <p className="mt-1 text-[11px] text-slate-500">When entered, target-count fit contributes 20% of the program component. Without a target, apartment count is reported but not rewarded.</p>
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
              <label className="text-sm font-semibold block mb-2" htmlFor="candidate-count">Population size (candidates per generation)</label>
              <div className="flex items-center gap-3">
                <input id="candidate-count" type="number" min="1" max={candidateLimit} step="1" value={candidateCount}
                  onChange={(e) => setCandidateCount(e.target.value)}
                  className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <span className="text-xs text-slate-400">1 to {candidateLimit} · feasible layouts rank first{isPolygon ? " · exact-outline cap" : ""}</span>
              </div>
            </section>

            <section>
              <label className="text-sm font-semibold block mb-2" htmlFor="generation-count">Generations</label>
              <div className="flex items-center gap-3">
                <input id="generation-count" type="number" min="1" max={generationLimit} step="1" value={generationCount}
                  onChange={(e) => setGenerationCount(e.target.value)}
                  className="w-24 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <span className={`text-xs ${plannedEvaluations > MAX_PLANNED_EVALUATIONS ? "text-red-400" : "text-slate-400"}`}>
                  1 to {generationLimit} · {plannedEvaluations} planned {isPolygon ? "outer " : ""}evaluations
                </span>
              </div>
              <p className={`mt-1 text-[11px] ${plannedEvaluations > MAX_PLANNED_EVALUATIONS ? "text-red-400" : "text-slate-500"}`}>
                {isPolygon ? `Exact-outline search is capped at ${EXACT_POLYGON_MAX_CANDIDATES} outer candidates and ${EXACT_POLYGON_MAX_GENERATIONS} generations. Each outer evaluation tries deterministic per-level strategies and, in Auto, every typology; Data reports the actual internal evaluation count. Rectangular corner variants are disabled.` : `Later generations retain the top 20% as elites, with at least one elite, and fill other slots through tournament selection, uniform seed crossover and one to three bit mutations. Population × generations, plus one possible same-seed counterpart per final candidate when corner relocation is on, must not exceed ${MAX_PLANNED_EVALUATIONS}.`}
              </p>
            </section>

            <section>
              <label className="text-sm font-semibold block mb-2" htmlFor="layout-system">Layout system</label>
              <select id="layout-system" value={layoutSystem} onChange={(e) => { const system = e.target.value; setLayoutSystem(system); setWidthInput(formatDimensions(system === "supplier" ? DEFAULT_MODULE_WIDTHS : DEFAULT_PREFERRED_WIDTHS)); setProgramError(""); }}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm">
                {LAYOUT_SYSTEMS.map((system) => <option key={system.id} value={system.id}>{system.label}</option>)}
              </select>
              <p className="mt-2 text-xs text-slate-400">
                {layoutSystem === "free" && "Flexible widths and depths, with optional grid snapping."}
                {layoutSystem === "nl600" && "A 600 mm planning increment with preferred widths. A 70% same-type stacking / 30% separating-wall alignment soft balance guides selection; other widths and necessary exceptions remain possible."}
                {layoutSystem === "supplier" && "Exact module widths and depths, defaulting to 3 × 6 m. Consecutive modules join into program-sized apartments, opposite module walls line up across the corridor, and dashed lines show the modules."}
              </p>
            </section>

            {layoutSystem !== "free" && (
              <section>
                <label className="text-sm font-semibold block mb-2" htmlFor="dimension-widths">{modular ? "Module widths (m)" : "Preferred widths (m)"}</label>
                <input id="dimension-widths" value={widthInput} onChange={(e) => { setWidthInput(e.target.value); setProgramError(""); }}
                  placeholder="3 or 3, 5.4, 7.2"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <p className="mt-1 text-xs text-slate-400">{modular ? "Exact structural modules in metres · default 3 m. Consecutive whole modules are joined using the apartment program; ground entrances use the same module cuts." : "Soft width preference plus a 70% same-type stacking / 30% separating-wall alignment soft balance within and between floors. Feasibility ranks first; exceptions remain possible."}</p>
              </section>
            )}

            {modular && (
              <section>
                <label className="text-sm font-semibold block mb-2" htmlFor="dimension-depths">Module depths (m)</label>
                <input id="dimension-depths" value={depthInput} onChange={(e) => { setDepthInput(e.target.value); setProgramError(""); }}
                  placeholder="6 or 5.5, 6, 7.2"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm" />
                <p className="mt-1 text-xs text-slate-400">Default 6 m · one allowed depth is selected per wing. Upper split-level bands reuse the lower depth.</p>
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
                    <div className="text-xs text-slate-400">Default on · internal apartment party walls and ground-entrance widths/cuts use the active grid · valid entrance leftovers can become apartments · oriented wings use their local grid · outer edges and stair and lift shafts stay fixed</div>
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
                <div className="text-xs text-slate-400">Default on · applies when you press Generate · mandatory lifts stay on above 10 m and in core layouts · rowhouses and portiek keep their existing access</div>
              </div>
              <button role="switch" aria-label="Optional elevator" aria-checked={liftEnabled} onClick={changeLiftEnabled}
                className={`w-12 h-7 shrink-0 rounded-full p-1 transition-colors ${liftEnabled ? "bg-amber-400" : "bg-slate-700"}`}>
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${liftEnabled ? "translate-x-5" : ""}`} />
              </button>
            </section>

            <section>
              <div className="text-sm font-semibold">Short-side apartments: always on</div>
              <div className="text-xs text-slate-400">Every exposed end keeps its seeded 50% chance · straight, left, right and T ends are available with continuous sides · escape-checked</div>
            </section>

            <section className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">Continuous geometric sides (experimental)</div>
                <div className="text-xs text-slate-400">{isPolygon ? "Default on · extracts every exact-ring side at any angle and adds contained side-aligned candidates · up to four audited non-overlapping generation wings per level · all other source area remains explicit residual" : "Default on · non-modular corridor layouts with a program and uniform floors · compatible exposed edges continue across wing boundaries · other modes keep legacy generation"}</div>
              </div>
              <button role="switch" aria-label="Continuous geometric sides" aria-checked={continuousSides} onClick={() => setContinuousSides(!continuousSides)}
                className={`w-12 h-7 shrink-0 rounded-full p-1 transition-colors ${continuousSides ? "bg-amber-400" : "bg-slate-700"}`}>
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${continuousSides ? "translate-x-5" : ""}`} />
              </button>
            </section>

            <section className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">Corner stair relocation (experimental)</div>
                <div className="text-xs text-slate-400">{isPolygon ? "Disabled for exact polygon outlines · no rectangular corner variant is added to the candidate pool" : "Default on · adds same-seed variants that move redundant second-escape stairs away from close corners · existing candidates stay in the ranking · a net stair deletion is not guaranteed · eligible non-modular corridor layouts only"}</div>
              </div>
              <button role="switch" aria-label="Corner stair relocation" aria-checked={cornerOptimize && !isPolygon} disabled={isPolygon} onClick={() => setCornerOptimize(!cornerOptimize)}
                className={`w-12 h-7 shrink-0 rounded-full p-1 transition-colors disabled:cursor-not-allowed disabled:opacity-30 ${cornerOptimize && !isPolygon ? "bg-amber-400" : "bg-slate-700"}`}>
                <div className={`w-5 h-5 rounded-full bg-white transition-transform ${cornerOptimize ? "translate-x-5" : ""}`} />
              </button>
            </section>

            <p className="text-xs text-slate-400">Volume, exact-outline imports, program, seed, access, continuous-side and corner-relocation changes stay pending until you press Generate. The current plan is not regenerated while you edit.</p>
            <button onClick={() => doGenerate(volume, typology, seedInput, layoutSystem, true, snapGrid, liftEnabled, program, candidateCount, targetAptCount, generationCount, continuousSides, cornerOptimize)}
              className="w-full rounded-lg bg-amber-400 py-3 text-sm font-bold text-slate-950 active:bg-amber-300">
              Generate and rank candidates
            </button>
            {layout && (
              <p className="text-xs text-slate-400 -mt-2">
                Current: {layout.label} · seed {layout.seed} · {layout.aptCount} apartments · {Math.round(layout.efficiency * 100)}% efficient
                {layout.search?.cornerVariantsEnabled ? ` · ${layout.cornerVariant ? "corner variant" : "base variant"}` : ""}
                {layout.evaluation ? ` · evaluation ${layout.evaluation.totalScore.toFixed(1)}/100` : layout.design ? ` · design ${layout.design.totalScore.toFixed(1)}/100` : ""}
                {layout.polygonMode ? ` · exact outline · ${layout.polygonStrategy || "no valid strategy"}${layout.multiWing ? ` · multi-wing ${(layout.polygonWingCounts || []).join(" / ")}` : " · single-wing fallback"}` : ""}
                {layout.search ? ` · ${layout.search.generationCount ?? 1} generation${(layout.search.generationCount ?? 1) === 1 ? "" : "s"} · ${layout.search.evaluatedCount ?? layout.search.candidateCount} outer evaluated${layout.search.polygonMode ? ` / ${layout.search.internalEvaluationCount} internal` : ""} · ${layout.search.feasibleCount}/${layout.search.candidateCount} feasible in final population${layout.search.polygonMode ? ` · caps ${layout.search.polygonCandidateCap} × ${layout.search.polygonGenerationCap}` : ""}${layout.search.cornerVariantsEnabled ? ` · ${layout.search.cornerVariantsAdded} corner variants added` : ""}` : ""}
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
            {!layout.polygonMode && floor.bars && floor.bars.length < layout.bars.length && (
              <p className="text-xs text-slate-400">Split-level: {floor.bars.length} of {layout.bars.length} wings exist on this level. This level band is generated for the remaining wing{ floor.bars.length === 1 ? "" : "s"} only, so units above the lower roof get their own window judgment. Six upper-band variants are ranked against the walls on the immediately lower floor.</p>
            )}
            {layout.polygonMode && floor.outline && <div className="rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs">
              <div className="font-semibold">Exact imported ring · {floor.outline.points.length} vertices · {floor.outline.area.toFixed(3)} m²</div>
              <div className="mt-1 text-slate-400">Drawn allocation {floor.allocated.toFixed(3)} m² · explicit unallocated residual {floor.outlineResidualArea.toFixed(3)} m². Hatched source-polygon area is leftover; it is not a fabricated rectangular decomposition.</div>
              <div className="mt-1 text-slate-300">Generation: {floor.bars.length} non-overlapping wing{floor.bars.length === 1 ? "" : "s"} · {floor.generationArea.toFixed(3)} m² rectangular infill · angles {floor.bars.map((bar) => `${round1(bar.angle)}°`).join(", ")}</div>
            </div>}
            <PlanSVG floor={floor} W={layout.W} D={layout.D} bars={floor.bars || layout.bars} exactModules={layout.layoutSystem === "supplier"} program={layout.program || DEFAULT_PROGRAM} />
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {(layout.program || DEFAULT_PROGRAM).map((category) => {
                const style = apartmentTypeStyle(category.id, layout.program || DEFAULT_PROGRAM);
                return (
                  <span key={`apt-${category.id}`} className="flex items-center gap-1 text-[11px] text-slate-300">
                    <span className="inline-block w-3 h-3 rounded-sm" style={{ background: style.fill, border: `1px solid ${style.stroke}` }} />
                    {category.name}
                  </span>
                );
              })}
              {Object.keys(KIND_LABEL).filter((k) => k !== "apt").map((k) => (
                <span key={k} className="flex items-center gap-1 text-[11px] text-slate-300">
                  <span className="inline-block w-3 h-3 rounded-sm" style={{ background: KIND_STYLE[k].fill, border: `1px solid ${KIND_STYLE[k].stroke}` }} />
                  {KIND_LABEL[k]}
                </span>
              ))}
              {layout.polygonMode && <span className="flex items-center gap-1 text-[11px] text-slate-300">
                <span className="inline-block w-3 h-3 rounded-sm border border-slate-400 bg-[repeating-linear-gradient(45deg,#f1f5f9,#f1f5f9_2px,#cbd5e1_2px,#cbd5e1_3px)]" />
                Exact source polygon · hatched unallocated residual
              </span>}
              {layout.layoutSystem === "supplier" && (
                <span className="flex items-center gap-1 text-[11px] text-slate-300">
                  <span className="inline-block w-4 border-t-2 border-dashed border-amber-700" />
                  Dashed apartment outlines and internal module cuts · labels show module counts
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400">{layout.note} {layout.polygonMode ? "Only fully contained, audited rectangles are infilled. Every remaining part of each exact source ring stays explicit leftover; non-rectangular infill is rejected rather than approximated. Any failed access, daylight, geometry or stair-continuity audit makes the candidate infeasible." : layout.typology === "rowhouses" ? "Every dwelling keeps its individual exterior exit" : "Ground entrances snap to the active grid/modules, affect at most one original apartment, recover valid leftover fragments and stay within 15 m of a stair; every shared stair is audited as a continuous shaft to level 0"}{!layout.polygonMode && layout.floors.some((f) => f.bars.length < layout.bars.length) ? " · split-level bands follow the wings present" : ""} · seed {layout.seed}{layout.layoutSystem === "supplier" ? ` · module widths ${formatDimensions(layout.allowedWidths)} m · depths ${formatDimensions(layout.allowedDepths)} m · opposite module walls aligned across the corridor` : ` · ${layout.layoutSystem === "nl600" ? "NL 600 mm preferred widths" : "Free-form"} · grid ${layout.gridSize} m${layout.snapGrid ? "" : " (snap off)"}`}.</p>
          </div>
        )}

        {tab === "data" && layout && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Apartments", layout.aptCount],
                ["Apartment area", `${Math.round(layout.aptTotal)} m²`],
                ["Communication", `${Math.round(layout.commTotal)} m²`],
                ["Leftover space", `${Math.round(layout.otherTotal)} m²`],
                ["Efficiency", `${Math.round(layout.efficiency * 100)} %`],
                ["Footprint", `${Math.round(layout.footprintArea)} m²`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-lg border border-slate-800 bg-slate-900 p-3">
                  <div className="text-[11px] text-slate-400">{k}</div>
                  <div className="text-xl font-bold">{v}</div>
                </div>
              ))}
            </div>

            <FlexibleDepthStudy layout={layout} />

            {layout.polygonMode && <section>
              <h2 className="text-sm font-semibold mb-2">Exact polygon outline</h2>
              <div className="grid grid-cols-2 gap-2">
                {[
                  ["Source outline area", `${layout.outlineAreaTotal.toFixed(3)} m²`],
                  ["Exact unallocated residual", `${layout.unallocatedOutlineArea.toFixed(3)} m²`],
                  ["Polygon strategy", layout.polygonStrategy || "none"],
                  ["Generation wings / level", (layout.polygonWingCounts || []).join(" / ") || "0"],
                  ["Wing set preference", layout.multiWing ? (layout.feasible ? "feasible multi-wing selected" : "multi-wing selected · hard failures remain") : "single-wing fallback"],
                  ["Extracted sides / non-orthogonal", `${layout.geometricSideCount ?? 0} / ${layout.nonOrthogonalSideCount ?? 0}`],
                  ["Sides with contained candidates", `${layout.sidesWithContinuousCandidates ?? 0} / ${layout.geometricSideCount ?? 0}`],
                  ["Side-aligned candidates", layout.continuousSideCandidateCount ?? 0],
                  ["Outer / internal evaluations", `${layout.search?.evaluatedCount ?? 0} / ${layout.search?.internalEvaluationCount ?? layout.polygonEvaluationCount ?? 0}`],
                  ["Minimum residual regions", `${layout.polygonResidualRegions ?? 0} · at least one per affected level`],
                  ["Small residual regions", layout.polygonSmallResidualRegions ?? 0],
                ].map(([label, value]) => <div key={label} className="rounded-lg border border-slate-700 bg-slate-900 p-3">
                  <div className="text-[11px] text-slate-400">{label}</div>
                  <div className="text-sm font-bold text-slate-100">{value}</div>
                </div>)}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">Residual area is measured against the exact source ring. Region count is a conservative minimum, not a claimed polygon decomposition; no bounding-box or rasterized substitute is used.</p>
            </section>}

            {layout.evaluation && (
              <section>
                <h2 className="text-sm font-semibold mb-2">Evaluation score <span className="font-normal text-slate-400">(soft ranking heuristic)</span></h2>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ["Total", `${layout.evaluation.totalScore.toFixed(1)}/100`],
                    ["Program", `${Math.round(layout.evaluation.programScore * 100)}%`],
                    ["Spatial efficiency", `${Math.round(layout.evaluation.efficiencyScore * 100)}%`],
                    ["Leftover space", `${Math.round((layout.evaluation.leftoverScore ?? layout.evaluation.residualScore ?? 0) * 100)}%`],
                    ["Structure / repetition", `${Math.round(layout.evaluation.structureScore * 100)}%`],
                    ["Core cost", `${Math.round(layout.evaluation.coreCostScore * 100)}%`],
                    ["Liveability", `${Math.round(layout.evaluation.liveabilityScore * 100)}%`],
                    ["Escape penalty", `−${(layout.evaluation.escapePenalty ?? 0).toFixed(1)} pts`],
                    ["Stair load penalty", `−${(layout.evaluation.stairLoadPenalty ?? 0).toFixed(1)} pts`],
                  ].map(([label, value]) => (
                    <div key={label} className={`rounded-lg border p-3 ${(label === "Escape penalty" && layout.evaluation.escapePenalty > 0) || (label === "Stair load penalty" && layout.evaluation.stairLoadPenalty > 0) ? "border-red-500/50 bg-red-500/10" : "border-emerald-700/40 bg-emerald-400/5"}`}>
                      <div className="text-[11px] text-slate-400">{label}</div>
                      <div className={`text-xl font-bold ${(label === "Escape penalty" && layout.evaluation.escapePenalty > 0) || (label === "Stair load penalty" && layout.evaluation.stairLoadPenalty > 0) ? "text-red-300" : "text-emerald-300"}`}>{value}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border border-slate-800 bg-slate-900 p-3 text-[11px] text-slate-300">
                  {[
                    ["Apartments", layout.evaluation.aptCount],
                    ["Target count", layout.evaluation.targetAptCount ?? "not set"],
                    ["Count fit", layout.evaluation.apartmentCountScore === null ? "n/a" : `${(layout.evaluation.apartmentCountScore * 100).toFixed(1)}%`],
                    ["Circulation / apartment area", Number.isFinite(layout.evaluation.circulationRatio) ? `${(layout.evaluation.circulationRatio * 100).toFixed(1)}%` : "n/a"],
                    ["Leftover area", `${Math.round(layout.evaluation.leftoverArea ?? layout.otherTotal)} m²`],
                    ["Leftover share", `${((layout.evaluation.leftoverRatio ?? layout.evaluation.residualRatio) * 100).toFixed(1)}%`],
                    ...(layout.polygonMode ? [
                      ["Exact source outline area", `${layout.outlineAreaTotal.toFixed(3)} m²`],
                      ["Exact unallocated residual", `${layout.unallocatedOutlineArea.toFixed(3)} m²`],
                      ["Polygon strategy / internal evaluations", `${layout.polygonStrategy || "none"} / ${layout.search?.internalEvaluationCount ?? layout.polygonEvaluationCount ?? 0}`],
                    ] : []),
                    ["Worst-floor efficiency", `${(layout.evaluation.worstFloorEfficiency * 100).toFixed(1)}%`],
                    ["Stairs / elevators / entrances", `${layout.evaluation.stairCount} / ${layout.evaluation.liftCount} / ${layout.evaluation.entranceCount}`],
                    ["Stair shafts to ground", layout.stairContinuity ? (layout.stairContinuity.ok ? `Continuous · ${layout.stairContinuity.compared} upper / ${layout.stairContinuity.groundStairs} ground` : `${layout.stairContinuity.missing.length} breaks · ${layout.stairContinuity.compared} upper checked`) : "n/a"],
                    ["Core cost units", `${layout.evaluation.coreCostUnits} · ${layout.evaluation.coreCostPerApartment.toFixed(3)}/apt`],
                    ["Max apartments / entrance", layout.evaluation.maxApartmentsPerEntrance ?? "n/a"],
                    ["Average apartments / entrance", layout.evaluation.averageApartmentsPerEntrance === null ? "n/a" : layout.evaluation.averageApartmentsPerEntrance.toFixed(1)],
                    ["Max apartments / stair", layout.evaluation.maxApartmentsPerStair ?? "n/a"],
                    ["Average apartments / stair", layout.evaluation.averageApartmentsPerStair === null ? "n/a" : layout.evaluation.averageApartmentsPerStair.toFixed(1)],
                    ["Stair excess over 25", layout.evaluation.stairCommunityExcess ?? 0],
                    ["Stair load penalty", `−${(layout.evaluation.stairLoadPenalty ?? 0).toFixed(1)} pts`],
                    ["Community excess over 50", layout.evaluation.communityExcess],
                    ["Core / circulation types", `${layout.evaluation.coreTypeCount} / ${layout.evaluation.circulationTypeCount}`],
                    [layout.polygonMode ? "Leftover regions minimum / small" : "Leftover rectangles / small", `${layout.evaluation.residualCount} / ${layout.evaluation.smallResidualCount}`],
                    ["Maximum travel", layout.evaluation.maxTravel === null ? "n/a" : Number.isFinite(layout.evaluation.maxTravel) ? `${layout.evaluation.maxTravel.toFixed(1)} m` : "not connected"],
                    ["Weighted score before penalty", `${(layout.evaluation.weightedScore ?? layout.evaluation.totalScore).toFixed(1)}/100`],
                    ["Escape check failures", layout.evaluation.escapeFailureCount ?? 0],
                    ["Travel distance cutoff", "none · disconnected routes still fail"],
                    ["Daylight: longest side exterior", layout.evaluation.daylight === null ? "n/a" : `${(layout.evaluation.daylight * 100).toFixed(1)}%`],
                    ["Unassigned apartments", layout.evaluation.unassignedApartments],
                  ].map(([label, value]) => (
                    <React.Fragment key={label}><span>{label}</span><span className="text-right text-slate-100">{value}</span></React.Fragment>
                  ))}
                </div>

                {layout.evaluation.escapeFailureCount > 0 && (
                  <div className="mt-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-[11px] text-red-200">
                    Penalized escape/access checks: {layout.evaluation.escapeFailureLabels.join(" · ")}
                  </div>
                )}

                <details className="mt-3 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs">
                  <summary className="cursor-pointer font-medium">Entrance and stair loads · evaluation formula</summary>
                  <div className="mt-2 text-[11px] text-slate-300">
                    {layout.evaluation.applicable ? (
                      <div className="flex flex-wrap gap-1">
                        {layout.evaluation.apartmentsPerEntrance.map((entrance) => (
                          <span key={`entrance-${entrance.id}`} className={`rounded-full px-2 py-1 ${entrance.count > layout.evaluation.communityLimit ? "bg-amber-400/15 text-amber-200" : "bg-slate-800"}`}>
                            Entrance {entrance.id}: {entrance.count} apartments
                          </span>
                        ))}
                        {!layout.evaluation.apartmentsPerEntrance.length && <span>No exterior entrance detected.</span>}
                      </div>
                    ) : <p>Individual exits: shared-entrance community scoring is not applicable.</p>}
                  </div>
                  <div className="mt-2 text-[11px] text-slate-300">
                    {layout.evaluation.stairApplicable ? (
                      <div className="flex flex-wrap gap-1">
                        {layout.evaluation.apartmentsPerStair.map((stair) => (
                          <span key={`stair-${stair.id}`} className={`rounded-full px-2 py-1 ${stair.count > layout.evaluation.stairAptLimit ? "bg-amber-400/15 text-amber-200" : "bg-slate-800"}`}>
                            Stair {stair.id}: {stair.count} apartments
                          </span>
                        ))}
                        <span className="text-slate-500">Assigned {layout.evaluation.stairAssignedApartments} · unassigned {layout.evaluation.stairUnassignedApartments}</span>
                      </div>
                    ) : <p>No shared stair distribution is applicable to this access type.</p>}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                    Weighted total = 25% program + 20% spatial efficiency + 20% leftover space + 15% structure/repetition + 10% core cost + 10% liveability. Escape penalty = min(80, 20 × failed escape/access checks); travel distance has no cutoff or travel penalty, but a disconnected route still fails its hard check. Stair load penalty = up to 20 points, calculated from apartments above the soft 25-apartment-per-stair threshold. Final score = max(0, weighted total − escape penalty − stair load penalty). Spatial efficiency equally combines whole-building efficiency, worst-floor efficiency and circulation score 1/(1 + circulation/apartment area). Leftover score = (1 − leftover/gross area) / (1 + small leftover rectangles/apartments), penalizing both area and fragmentation. Structure combines 35% wall alignment, 35% apartment repetition, 15% core repetition and 15% circulation repetition, renormalized when a measure is not applicable. Core cost = 1/(1 + (stairs + 2×elevators + entrances)/apartments). Liveability averages available daylight and entrance-community scores; travel is reported but not scored. Entrance community scoring softly penalizes more than 50 apartments per entrance. Feasible candidates and fewer hard failures rank first, followed by evaluation score, lower leftover share, original design score, efficiency and seed. Soft penalties never make an invalid layout feasible.
                  </p>
                </details>
              </section>
            )}

            {layout.design && (
              <section>
                <h2 className="text-sm font-semibold mb-2">Original design score <span className="font-normal text-slate-400">(comparison subscore)</span></h2>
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
                    <span>Same-type vertical stacking</span><span className="text-right">{layout.design.verticalTypeApplicable ? `${(layout.design.verticalTypeScore * 100).toFixed(1)}%` : "n/a"}</span>
                    <span>Stacked overlap matched / measured</span><span className="text-right">{(layout.design.verticalTypeMatchedArea ?? 0).toFixed(1)} / {(layout.design.verticalTypeComparableArea ?? 0).toFixed(1)} m²</span>
                    <span>Stacking comparisons / outline changes</span><span className="text-right">{layout.design.verticalTypePairs ?? 0} / {layout.design.verticalTypeOutlineChanges ?? 0}</span>
                    <span>Entrance stacking exceptions</span><span className="text-right">{layout.design.verticalTypeEntranceExceptions ?? 0}</span>
                    {Number.isFinite(layout.design.preferredSeparatingAlignment) && (
                      <><span>Preferred-mode separating walls aligned</span><span className="text-right">{(layout.design.preferredSeparatingAlignment * 100).toFixed(1)}%</span></>
                    )}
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
                  Original weight: 50% program, 25% structural alignment, 25% repetition. Program fit combines 60% target-mix fit and 40% ideal-area fit. Alignment combines 55% within-plan and 45% vertical wall continuity. Repetition normally combines 65% limited frontage variety and 35% cluster precision. NL 600 mm mode reweights this to 55% variety, 25% precision and 20% preferred-width closeness. This original score remains visible for comparison. Candidate ranking uses same-type vertical stacking next. Preferred Widths mode combines 70% stacking and 30% separating-wall alignment before the separate evaluation score; other modes use stacking alone at this step. Entrance-affected apartments and unsupported new outline area are excluded from stacking mismatches. These soft objectives never override a hard failure. Generational optimization retains elites and uses fitness-biased seed crossover plus bit mutation. It is a heuristic search over generator seeds, not recombination of floorplan genes or a guarantee of global optimality.
                </p>
              </section>
            )}

            {layout.candidateSummaries && layout.search && (
              <section>
                <h2 className="text-sm font-semibold mb-1">Candidate ranking</h2>
                <p className="text-[11px] text-slate-400 mb-2">Base seed {layout.search.baseSeed} · {layout.search.generationCount ?? 1} generation{(layout.search.generationCount ?? 1) === 1 ? "" : "s"} · {layout.search.evaluatedCount ?? layout.search.candidateCount} outer layouts evaluated{layout.search.polygonMode ? ` · ${layout.search.internalEvaluationCount} actual internal strategy/typology evaluations · requested ${layout.search.requestedCandidateCount} × ${layout.search.requestedGenerationCount}, capped to ${layout.search.populationSize} × ${layout.search.generationCount}` : ""} · {layout.search.feasibleCount} of {layout.search.candidateCount} feasible in the final population. Ranked by feasibility, fewer failures, feasible multi-wing infill before single-wing fallback in exact-outline mode, same-type vertical stacking (combined 70% with 30% separating-wall alignment in Preferred Widths mode), evaluation score, lower leftover share, original design score, efficiency, then seed. {layout.search.cornerVariantsEnabled ? `${layout.search.cornerVariantsAdded} changed same-seed corner variants are ranked alongside the unchanged base pool; base and corner rows with the same seed are distinct.` : ""} Select a candidate to open its floorplans.</p>
                {!!layout.search.generationHistory?.length && (
                  <div className="mb-2 overflow-hidden rounded-lg border border-slate-800 bg-slate-900 text-[10px] text-slate-400">
                    {layout.search.generationHistory.map((item) => (
                      <div key={item.generation} className="flex flex-wrap gap-x-3 gap-y-1 border-b border-slate-800 px-3 py-1.5 last:border-b-0">
                        <span className="font-semibold text-slate-200">G{item.generation}</span>
                        <span>best {item.bestEvaluationScore.toFixed(1)}</span>
                        <span>seed {item.bestSeed}</span>
                        <span>{item.feasibleCount}/{item.populationSize} feasible</span>
                        <span>{item.newEvaluations} new · {item.totalEvaluations} outer total{layout.search.polygonMode ? ` · ${item.internalTotalEvaluations} internal` : ""}</span>
                      </div>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-slate-500 mb-2">Target apartments: {layout.search.targetAptCount ?? "not set (count reported only)"} · social soft thresholds: {STAIR_APT_LIMIT} apartments per stair and {COMMUNITY_APT_LIMIT} per entrance · no maximum travel-distance cutoff.</p>
                <p className="text-[11px] text-slate-500 mb-2">Short sides always on · {layout.search.layoutSystem === "supplier" ? "opposite module-wall alignment on" : `grid snap ${layout.search.snapGrid ? "on" : "off"}`} · elevator setting {layout.search.liftEnabled ? "on" : "off"} (mandatory lifts remain)</p>
                {layout.search.cornerVariantsEnabled && <p className="text-[11px] text-slate-500 mb-2">Corner relocation on · {layout.search.cornerVariantsAdded} of {layout.search.cornerVariantsGenerated} counterparts changed the stair selection · existing base candidates are retained · relocation can improve feasibility, but a net stair deletion is not guaranteed.</p>}
                <p className="text-[11px] text-slate-500 mb-2">
                  {layout.search.layoutSystem === "supplier" ? `Exact module widths ${formatDimensions(layout.search.allowedWidths)} m · depths ${formatDimensions(layout.search.allowedDepths)} m · consecutive modules joined by program fit` : `${layout.search.layoutSystem === "nl600" ? "NL 600 mm" : "Free-form"} · grid ${layout.search.gridSize} m${layout.search.preferredWidths.length ? ` · preferred widths ${formatDimensions(layout.search.preferredWidths)} m` : ""}`}
                </p>
                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {layout.candidateSummaries.map((candidate) => (
                    <button key={candidate.candidateId ?? candidate.seed} onClick={() => selectCandidate(candidate.candidateId ?? candidate.seed, true)}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-xs ${String(candidate.candidateId ?? candidate.seed) === String(layout.candidateId ?? layout.seed) ? "border-amber-400 bg-amber-400/10" : candidate.feasible ? "border-emerald-700/50 bg-slate-900" : "border-slate-700 bg-slate-900"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">#{candidate.rank} · seed {candidate.seed}{layout.search.cornerVariantsEnabled ? (candidate.cornerVariant ? " · corner variant" : " · base") : ""}{candidate.generation !== undefined ? ` · G${candidate.generation + 1}${candidate.elite ? " · elite" : ""}` : ""}{String(candidate.candidateId ?? candidate.seed) === String(layout.candidateId ?? layout.seed) ? " · current" : ""}</span>
                        <span className="font-bold text-amber-300">{candidate.evaluationScore === undefined ? candidate.totalScore.toFixed(1) : candidate.evaluationScore.toFixed(1)}</span>
                      </div>
                      <div className="text-slate-300 mt-0.5">{candidate.label}</div>
                      {candidate.polygonMode && <div className="text-[10px] text-slate-500 mt-0.5">Exact outline · strategy {candidate.polygonStrategy || "none"} · wings {(candidate.polygonWingCounts || []).join(" / ") || "0"} · {candidate.polygonEvaluationCount ?? 0} internal evaluations for this outer seed</div>}
                      {!!candidate.geneticOrigin && <div className="text-[10px] text-slate-500 mt-0.5">
                        {candidate.geneticOrigin === "initial" ? "Initial population" : `Crossover + mutation · parents ${candidate.parentSeeds.join(" + ")}`}{candidate.elite ? " · retained elite" : ""}
                      </div>}
                      <div className={candidate.feasible ? "text-emerald-400" : "text-red-400"}>
                        {candidate.feasible ? "Feasible" : `${candidate.failedChecks} failed checks`} · {candidate.aptCount} apartments · {Math.round(candidate.efficiency * 100)}% efficient
                      </div>
                      {candidate.evaluationScore !== undefined && <>
                        <div className="text-[10px] text-slate-500 mt-0.5">Program {(candidate.evaluationProgramScore * 100).toFixed(0)}% · efficiency {(candidate.efficiencyScore * 100).toFixed(0)}% · leftover {candidate.leftoverScore === undefined ? "n/a" : `${(candidate.leftoverScore * 100).toFixed(0)}%`} · structure {(candidate.structureScore * 100).toFixed(0)}% · core cost {(candidate.coreCostScore * 100).toFixed(0)}% · liveability {(candidate.liveabilityScore * 100).toFixed(0)}%</div>
                        <div className="text-[10px] text-slate-500 mt-0.5">{candidate.stairCount} stairs · {candidate.liftCount} lifts · {candidate.entranceCount} entrances · max {candidate.maxApartmentsPerEntrance ?? "n/a"} apt/entrance · max {candidate.maxApartmentsPerStair ?? "n/a"} apt/stair · avg {candidate.averageApartmentsPerStair === null || candidate.averageApartmentsPerStair === undefined ? "n/a" : candidate.averageApartmentsPerStair.toFixed(1)} · leftover {candidate.leftoverArea === undefined ? "n/a" : `${Math.round(candidate.leftoverArea)} m² / ${(candidate.leftoverRatio * 100).toFixed(1)}%`} · worst floor {(candidate.worstFloorEfficiency * 100).toFixed(0)}%</div>
                        {candidate.stairLoadPenalty > 0 && <div className="text-[10px] text-amber-300 mt-0.5">Stair social-load penalty −{candidate.stairLoadPenalty.toFixed(1)} pts · {candidate.stairCommunityExcess} apartments above the {candidate.stairAptLimit ?? STAIR_APT_LIMIT}/stair soft threshold</div>}
                        {candidate.innerCorners !== null && candidate.innerCorners !== undefined && <div className="text-[10px] text-slate-500 mt-0.5">Gravity: {candidate.innerCorners} inner corner{candidate.innerCorners === 1 ? "" : "s"} detected · {candidate.selectedGravityNodes ?? 0} selected gravity-node stairs · entrance proximity weighted</div>}
                        {candidate.escapePenalty > 0 && <div className="text-[10px] text-red-300 mt-0.5">Escape penalty −{candidate.escapePenalty.toFixed(1)} pts · {candidate.escapeFailureCount} failed escape/access checks · weighted score {(candidate.evaluationWeightedScore ?? candidate.evaluationScore).toFixed(1)}</div>}
                      </>}
                      <div className="text-[10px] text-slate-500 mt-0.5">Original design {candidate.totalScore.toFixed(1)} · program {(candidate.programScore * 100).toFixed(0)}% · alignment {(candidate.alignmentScore * 100).toFixed(0)}% · repetition {(candidate.repetitionScore * 100).toFixed(0)}%</div>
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

            {layout.polygonMode && <section>
              <h2 className="text-sm font-semibold mb-2">Exact outline area by level</h2>
              <table className="w-full text-[11px]">
                <thead><tr className="text-slate-400 text-left"><th className="py-1">Level</th><th>Vertices</th><th>Exact outline m²</th><th>Drawn allocation m²</th><th>Exact residual m²</th></tr></thead>
                <tbody>
                  {layout.floors.map((f) => <tr key={`outline-${f.level}`} className="border-t border-slate-800">
                    <td className="py-1">{f.level === 0 ? "Ground" : `L${f.level}`}</td>
                    <td>{f.outline?.points.length ?? 0}</td>
                    <td>{f.outline?.area.toFixed(3) ?? "n/a"}</td>
                    <td>{Number.isFinite(f.allocated) ? f.allocated.toFixed(3) : "n/a"}</td>
                    <td>{Number.isFinite(f.outlineResidualArea) ? f.outlineResidualArea.toFixed(3) : "n/a"}</td>
                  </tr>)}
                  <tr className="border-t border-slate-600 font-bold"><td className="py-1">Total</td><td>all</td><td>{layout.outlineAreaTotal.toFixed(3)}</td><td>{layout.floors.reduce((sum, f) => sum + (f.allocated || 0), 0).toFixed(3)}</td><td>{layout.unallocatedOutlineArea.toFixed(3)}</td></tr>
                </tbody>
              </table>
            </section>}

            <p className="text-[11px] leading-relaxed text-slate-500">
              Experimental social-layout mode: the former 30 m maximum-travel heuristic is removed. Travel is still measured and reported, and every door must retain the required connected escape route(s); Infinity/disconnected geometry still fails. A fire-door strategy is not modeled and this is not a code-compliance certification. The dead-end, two-route, stair-spacing, door-width, daylight and footprint audits remain authoritative.
              Lift required when the top floor is over 10 m (one per connected circulation system: touching corridor or gallery wings share a single lift), corridor ≥ 1.2 m, gallery ≥ 1.5 m, stair width ≥ 0.87 m.
              Corridor and gallery access uses circulation → entrance portal → shaft: stairs and lifts are recessed toward the facade, and the lift portal + shaft need only 3 m of frontage. Portals are up to 3 m deep and shallower where the apartment band is tight.
              Feasibility is audited on the drawn rectangles, not only on the planning graph: apartment doors, circulation connections, portals, lobbies, stairs, dead ends and ground entrances must all connect. Every apartment needs a shared circulation edge of at least 1.2 m, or 1.5 m for galleries. Non-core stairs within one connected system must be at least 15 m apart. A drawn dead end needs a landing stair within 1.5 m, or must serve exactly one apartment and stay within 15 m. Portiek is excepted from this general dead-end heuristic. In rectangular wing mode, overlapping access geometry or an unallocated footprint gap fails the plan. Exact polygon mode instead requires every drawn rectangle to stay inside its own source ring and rejects positive-area drawn overlaps except explicitly audited circulation-only junctions in joined Supplier corridor mode, whose union area is counted once; apartments, shafts, portals, lifts, lobbies, entrances and residual rectangles still reject every positive-area overlap, and all unallocated source area is reconciled as explicit residual. Every upper shared stair must match a distinct shaft on the immediately lower level, forming a one-to-one chain down to level 0; any vertical break is a hard failure, including after wing rotation.
              Joined corridor and gallery stair placement uses detected concave inner corners of axis-aligned rectangular wing unions and likely facade-entrance midpoints as soft gravity points. Nearby graph nodes become candidates, additional stairs can relocate toward them only while the required connected route coverage (two routes for corridor, one for gallery), dead-end landings and graph spacing remain satisfied, and corridor shaft sides use the same preference with seeded tie-breaking. These are preferences, not automatic replacements: a protected landing stair or a drawn geometry conflict can leave an inner corner unused. Oriented/angled access retains its local placement rules. Fixed split-level shafts keep their lower-band positions, and an upper wing subset may add audited stairs when newly exposed dead ends or two-route coverage require them; those additions must also join the continuous ground-floor shaft chain.
              Core towers place a centered service core inside a continuous four-segment corridor ring. The core contains two opposite stairs, each with its own portal, plus one lift with a lobby. Thin separation strips prevent direct shaft openings that would bypass the portal or lobby. Every perimeter apartment, including every corner unit, opens directly onto the outer ring with at least 1.2 m of shared edge. The two core stairs are exempt from the 15 m separation rule; this exception is shown explicitly in the checks.
              Level 0 receives one exterior entrance per shared circulation system in the strip between that circulation and the outer facade. Entrance widths and both facade cuts snap to the active planning grid or the drawn supplier-module boundaries. Only candidates affecting at most one original apartment are eligible, and the audit independently recounts that impact on the drawn upper plan. Side fragments return to the apartment stock when they retain minimum frontage and depth, a fully exterior window side, the required circulation door width and, in supplier mode, complete original modules; all other fragments remain leftover. Candidates are ranked by central distance plus half the straight-line distance to the nearest associated stair, with a soft penalty for unrecovered leftover, all layout heuristics rather than cited rules. The audit independently remeasures stair distance and rejects entrances over 15 m. Entrance connections must be at least 1.2 m wide, or 1.5 m for galleries. Entrances consume apartment or leftover space only, never corridor, gallery or core area. Upper floors keep their apartments and shaft positions. Rowhouses retain individual exterior exits instead of a shared entrance.
              Within one connected gallery system, stairs less than 15 m apart (straight-line between shaft centers) are merged where every door keeps a connected route to a stair; distance is reported without a maximum. The drawn audit rejects any remaining non-core pair below 15 m. A gallery dead end needs a landing stair within 1.5 m, unless it serves exactly one apartment and stays within 15 m.
              Short-side apartments are always enabled; the continuous-side switch does not disable them. Every exposed short end retains a seeded 50% selection chance, so “always on” enables the feature rather than guaranteeing an apartment at every end. In rectangular wing mode, Continuous geometric sides applies to eligible axis-aligned, non-modular corridor layouts with a program and uniform floors and extracts exposed geometric edges, subtract covered edges, and merge compatible collinear segments across wing boundaries. Runs still split at depth, floor, corner or access changes, so the preset L/U corners need not produce cross-wing apartments. Seeded run order is retained. Selected ends propose straight, left-turning, right-turning or T-shaped access; turning and T branches receive drawn landing stairs and portals and must pass the same drawn escape, dead-end, stair-spacing, door, daylight and footprint audits. Adaptive T proposals are suppressed below an 18 m facade because two landing stairs would violate the 15 m spacing check; forced invalid prototypes still fail their audit and may trigger the fixed-corridor fallback. If a fixed-corridor prototype is infeasible, a feasible same-seed legacy layout is retained; Auto has no such fallback. Switching the option off restores legacy generation on the next Generate press. Other modes retain the wider-circulation direct-door chance and transverse branches. Direct doors and apartment frontages must meet the applicable 1.2 m or 1.5 m minimum shared-edge width. End doors join the same escape network: corridor doors retain two connected escape directions and gallery doors retain a connected stair route, with no maximum travel-distance cutoff. Drawn dead ends follow the landing-stair or exactly-one-apartment rule above. The 1.5 m gallery landing-stair target and 0.2 m core separation are design heuristics, not cited legal minimums. End zones shorten the central long-side bands, so they can replace several smaller units, increase leftover area and reduce the total count; feasibility and the outer candidate ranking remain authoritative. Split-level upper bands reuse the lower end zones and shaft positions.
              Portiek (portico access): one stair per disconnected wing, no lift, within either Bbl single-stair variant. Variant A (≤ 6 dwellings and top floor ≤ 6 m) or variant B (≤ 800 m² GO, dwelling ≤ 150 m², top floor ≤ 12.5 m) can pass; the other variant is shown as advisory information. Portiek is excepted from the general drawn dead-end heuristic under its single-escape-route regime (Bbl art. 4.69(4)). The single-route connection check, portiek eligibility, apartment connections, entrances and geometry checks remain enforced; single-route distance is reported without a maximum in this experimental mode.
              "Leftover space" is unused area from exact supplier fitting, access interruptions, corridor branches, units without a fully exterior window side, and slivers that cannot be recovered safely
              (a side that is only partially covered by another wing does not count). In exact polygon mode it also includes every unallocated part of the imported source ring, measured as exact residual area rather than forced into rectangular fragments.
              Daylight: every apartment must have at least one edge that is 100% exterior; the advisory preference is that one of the
              longest sides is fully exterior (shown as a neutral • check). Auto uses the same feasibility-first design ranking as the other typologies.
              Layout systems: Free-form allows flexible dimensions with optional grid snapping. NL 600 mm uses a 600 mm default increment and treats the entered widths as soft preferences, so other multiples remain possible. Supplier/custom defaults to 3 m module widths and 6 m depths; entered widths are exact structural modules and entered depths are exact module depths. A seeded dynamic program finds a maximum-coverage combination of whole modules instead of filling greedily. Consecutive modules are joined with weighted fit against the program's ideal areas and target shares. Modules narrower than 3 m can be joined; an unfinished trailing group joins the previous apartment where possible, otherwise it remains leftover space rather than becoming an undersized apartment. Where adjacent leftover space is free of apartments, shafts, circulation and connectors, an entrance portal can grow by up to 1.5 m per side and 6 m total frontage. This recovery is best-effort, so some slivers must remain. One allowed depth is selected per wing and unused facade length becomes leftover space. Both apartment bands along a corridor or portiek wing use the same module-cut sequence. Every pair of individual modules facing each other across the corridor must also have identical start and end positions; staggered or partially overlapping module walls fail a hard check. Stairs, lifts and other interruptions leave leftover partial modules rather than shifting the grid. Dashed apartment outlines and internal dashed cuts show the modules, and labels plus the Data table report module counts. Ground entrances use the same drawn module cuts, and corridor connectors inherit the clear width of the corridor they continue instead of forcing the legacy 1.4 m width.
              Split-level volumes: each wing keeps its own floor count; every level band is generated separately against the wings present there, so upper levels are not trimmed copies and units above a lower roof are judged with their new exterior sides. The U-shape split-level preset assigns 2 floors to the left wing, 3 to the connecting wing and 4 to the right wing. Choosing it while Auto is active switches Typology to Corridor so the legacy three-floor rowhouse cap cannot hide the fourth level; an explicitly selected typology is not overridden. Each upper band tries six deterministic variants, beginning with a same-seed continuity proposal, ranked by feasibility, fewer failed checks, same-type vertical stacking (combined 70% with 30% separating-wall alignment in Preferred Widths mode), wall alignment with the immediately lower floor, design score, then attempt order. This comparison also applies when the floors have different wings, not only when their plans match exactly. Upper walls above a lower roof are excluded when no lower apartment supports them. Existing stairs, entrance portals, lifts and lobbies keep their lower-band position when their wing remains, with access remapped through full-wing indices so changed subsets cannot reassign a shaft or nested gallery end zone to another wing. If the drawn corridor chain is discontinuous, a deterministic repair rebuilds the bands around the union of their required stairs, freezes that shared shaft set and tries deterministic lift assignments. Every upper-band candidate must also match the immediately lower floor. Any remaining vertical break makes the whole layout infeasible rather than leaving an upper-only stair labeled feasible. Supplier depth selections and corridor module grids, including opposite-side alignment, are reused, and the lift is placed in a wing that reaches the top. Totals sum all levels.
              Program, structure, repetition and leftover space are soft design objectives, not additional legal checks. The editable program supplies ideal areas and target shares, plus an optional target apartment count. Program-aware widths derive from ideal area divided by apartment depth, using the selected grid increment in flexible modes. When every rowhouse category collapses onto one minimum frontage, lower-weight neighbouring grid widths let the seed propose different house counts and sizes; count rounding cannot take a free-form house below 4.8 m. Different base seeds can still converge on the same best-scoring layout, so compare the ranked alternatives rather than expecting every run to have a different winner. Supplier mode first builds an exact module sequence, then joins consecutive whole modules with weighted fit against ideal areas and target shares. Each run starts with a deterministic population from the base seed, with 32 candidates per generation by default and an adjustable limit of 1 to 128. The UI defaults to four generations, allows 1 to 16, and caps population × generations at 512 planned evaluations. It ranks feasible layouts first, followed by fewer failed checks and, in exact-outline mode, feasible multi-wing infill ahead of single-wing fallbacks, then higher same-type vertical stacking (combined as 70% stacking plus 30% separating-wall alignment in Preferred Widths mode), higher evaluation score, lower leftover share, higher original design score, higher efficiency and lower seed. Later generations retain the top 20% as elites, with at least one elite, then use fitness-biased tournament selection, uniform seed crossover and one to three bit mutations. The final population is ranked and the best elite is retained. This is evolutionary search over generator seeds, not recombination of floorplan genes. Auto and upper-band generation use the same stacking and Preferred Widths wall-alignment priorities, while the original design score remains visible for comparability. Wall alignment uses a 0.20 m tolerance and measures both collinear runs within a plan and continuity between levels. Same-type stacking compares the drawn apartment category over supported overlap between immediate floors, weights partial outline changes by area, and excludes entrance-affected units and unsupported new area rather than treating them as mismatches. Repetition clusters apartment frontages within 0.25 m and rewards a limited number of precise, repeated sizes. The original design score weights are 50% program, 25% alignment and 25% repetition. The separate evaluation score uses 25% program, 20% spatial efficiency, 20% leftover space, 15% structure/repetition, 10% core cost and 10% liveability, with raw apartment, circulation, leftover, stair, elevator, entrance, travel and daylight measures shown in Data. Failed escape/access checks subtract 20 points each, capped at 80 points total; travel distance itself has no score or penalty, while disconnected routes still fail the hard audits. A separate stair social-load penalty subtracts up to 20 points based on apartments above the soft 25-per-stair threshold. The final score is the weighted score minus these penalties, floored at zero, while feasibility and failed hard checks still rank first. Leftover scoring penalizes both its share of gross area and small fragmented rectangles. Entrance community scoring softly penalizes more than 50 apartments per entrance; stair scoring reports each stair's building-wide assigned apartment count and softly penalizes counts above 25. Larger populations can find better candidates, but these heuristics do not guarantee the target program, minimum leftover, lowest cost or an optimal structural grid. Multi-objective optimization remains deferred; generations optimize the same ranked heuristic and do not guarantee a global optimum.
              Snap to grid is on by default in flexible modes, with a 600 mm default increment. It uses a constrained sequence search on the selected grid, moving only internal apartment party-wall cuts while preserving total coverage, apartment count and minimum widths. Oriented wings snap in their local coordinates and the grid rotates rigidly with the wing. Outer edges and stair and lift shafts are not snap targets. Dense plans can therefore remain partly off grid rather than creating narrow units. Supplier mode instead builds exact module sequences and does not apply flexible grid snapping to shafts or outer edges. Corridor and portiek bands on opposite sides of the same wing share that module sequence and are audited pairwise so their facing module walls have identical positions. Ground-entrance widths and facade cuts use that same active grid or supplier-module sequence, and valid recovered fragments are audited as apartments. Connector corridors use the clear width of the continuing wing. Grid adherence, allowed-module adherence, exact depth adherence and preferred-width closeness are reported separately.
              Arbitrary-angle wings: every wing has editable origin X/Z and rotation controls. A nonzero angle, a negative origin, or an edited wing origin uses the oriented generator, including positive edited origins. Connected axis-aligned presets retain the joined generator. Each wing is first generated and audited in its own local rectangle, then rigidly rotated and translated, preserving apartment areas, supplier modules, access geometry and escape distances. The combined audit rejects positive-area wing overlaps, reconciles drawn area on every level, rechecks daylight against all rotated wings, applies cross-wing stair-spacing and portiek-disconnection rules to shared access geometry, and verifies one-to-one stair continuity through consecutive levels to ground. Wing origins can be edited to place disjoint or point-connected shapes. The L-60 preset now loads the supplied three-level exact JSON outlines instead of rectangular angled wings; arbitrary-angle rectangular wings remain available through custom wing editing, while OBJ import creates exact per-level outlines. Except for the explicitly audited Supplier corridor junctions described below, angled connectors, mitered joints and polygon unions are not generated automatically; other positive-area overlaps fail with a measured reason, while disjoint and point-connected wings remain independent unless their drawn access geometry connects. OBJ import uses Y-up closed-mesh horizontal slices at each 3 m floor mid-height. It requires one connected, closed boundary ring per level and a height matching an integer number of 3 m levels within 0.25 m; open, non-manifold, ambiguous, disconnected or multi-ring cross-sections are rejected explicitly rather than approximated. Structural alignment scores for oriented layouts aggregate the local wing scores rather than treating rotated world coordinates as axis-aligned walls.
              Exact per-level polygon outlines: Import exact outline JSON accepts <code>{'{ "floorHeight": 3, "levels": [{ "outline": [[x, z], ...] }, ...] }'}</code> with coordinates in metres. The floor height must equal the generator's audited 3 m, with at most 12 levels and 64 vertices per imported ring. Every level keeps its own exact vertices and area; rings are never replaced by bounding boxes, rasterization or rectangular approximations. Generation is deliberately conservative and supports at most 24 vertices per ring. It infills only fully contained rectangles that pass containment, pairwise overlap, area, facade-daylight, access, supplier-module and continuous-stair audits. Containment uses a scale-aware 0.000001 m tolerance for floating-point round-off, while meaningful outside excursions fail. Daylight requires continuous collinear coverage by a source facade edge, not merely a contained interior rectangle. Explicit Supplier corridor mode uses a separate 0.0001 m post-transform facade tolerance for observed sub-0.00005 m import rounding; a 0.001 m facade gap still fails. Rowhouses, Auto and other modes retain the stricter 0.000001 m facade tolerance. All remaining exact polygon area stays visible as hatched, explicitly measured leftover. Non-rectangular infill is rejected rather than guessed, and a level with no contained 3 m by 3 m generation rectangle stops with an explicit error. Portiek eligibility uses whole-building exact outline area while each level is generated locally to avoid double-counting dwellings or GO. Polygon search is capped at 12 outer candidates and 2 generations; Data reports requested and applied caps plus actual outer and internal strategy/typology evaluation counts. Rectangular wing editing and corner relocation are disabled in this mode. Continuous geometric sides is available: every source edge is extracted at its actual angle with interior-left orientation, consecutive collinear edges merge across ring closure, and contained side-aligned rectangle candidates prefer the full side before half-side and 3 m fallbacks. The reserved continuous strategy favors usable frontage rather than area alone, and local generation keeps the extracted facade axis even for deep rectangles. Multi-wing search builds deterministic sets of up to four fully contained rectangles per level, including exactly two-wing alternatives and different source angles. Every pair is tested for positive-area overlap; touching is allowed. Source-facade-compatible sets keep rowhouse dwellings on imported exterior edges, and combined levels rerun containment, rectangle-overlap, area, daylight, access, cross-wing stair-spacing and continuous-stair audits. Explicit supplier corridor mode also filters wing packings by the selected apartment depths plus clear corridor width, shares lower-level footprints and seeds for stair continuity, and leaves a different top ring on its single-wing fallback. In these shared lower-level strategies, a local apartment whose transformed edge is not on the source ring becomes labeled residual area; the hard daylight audit reruns and every lower wing must retain a source-daylit apartment. For exactly two lower Supplier corridor wings, deterministic connector trials join the wings and may remove redundant inner stair, portal and lobby sets plus overlapped residual, never apartments, lifts or entrances. Connector order prefers the fewest stairs, then the least remaining windowless residual across both lower floors, then the shortest length; every trial must still pass the full audits. Every joined floor discards stale pre-join local checks and reruns oriented access, second-escape, dead-end, door-width, circulation-width, connector-width continuity, stair-spacing, ground-entrance, containment, daylight, continuous-shaft, apartment-depth, exact Supplier dimension, opposite-module and grid-cut audits; full apartment geometry signatures must remain unchanged, and the connector must match both wing corridor clear widths within 0.051 m. Only flagged corridor, gallery and core junction overlaps are allowed, with union-area accounting that prevents double counting; if no connector passes, the candidate remains explicitly infeasible. The different top ring is not forced onto the lower footprints. Feasible multi-wing layouts rank ahead of single-wing fallbacks, with stacking and evaluation ranking within that group. This is not simultaneous infill of every side; unsupported area remains exact residual. Imports and all other edits remain pending until Generate is pressed. Exact residual area contributes to soft leftover scoring; residual region count is only a minimum of one per affected level, not a fabricated polygon decomposition. These are conservative geometric studies, not a certification that the imported shape or resulting plan is feasible or compliant.
              Both experimental switches, Continuous geometric sides and Corner stair relocation, are on by default; eligibility and the drawn audits still decide whether a variant can be used. The default one-bedroom ideal area is 35 m². Apartment types have distinct hues with deterministic subtle shade differences per unit, while stairs, lifts, portals, lobbies, entrances, corridors, galleries and cores share one light-gray communication color. The elevator setting is on by default and applies when Generate is pressed. It controls optional lifts in low-rise corridor and gallery layouts; lifts remain mandatory when the top floor is over 10 m and in central core layouts. Switching optional lifts off therefore cannot remove a mandatory lift; an explanation banner identifies any that remain. Rowhouses keep individual exits and portiek keeps its single-stair, no-lift access regime. Every infeasible result lists its failed hard checks and measured details at the top of the result area; soft scores never override them.
              Vertical stack study: Data also provides an opt-in, read-only analysis of the drawn plan. It derives candidate stacks, requires three reference sides to align on participating levels, fits fixed or flexible depths against each level envelope, and exposes signed envelope exceptions, size/deviation limits and yield/adherence/structural score terms. Flexible depths are off by default; feature-off scoring is exactly the existing base minus existing escape/stair penalties. Numerical facade round-off is 0.0001 m only for explicit Supplier corridor post-transform layouts and 0.000001 m elsewhere; a real 0.001 m gap is not round-off. This study does not place apartments, mutate the plan, replace the default placement method or rerank candidates, and it is not a structural certification.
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
