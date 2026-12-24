import React, { useState } from "react";
import { ENVELOPE_EXCEPTION_MODES, FLEXIBLE_DEPTH_DEFAULTS, normalizeFlexibleDepthSettings } from "../model/flexibleDepths.js";
import { analyzeLayoutFlexibility } from "../model/analyzeFlexibility.js";

const LIMIT_FIELDS = [
  ["minDepth", "Minimum depth m", 0.25],
  ["maxDepth", "Maximum depth m", 0.25],
  ["depthStep", "Depth step m", 0.05],
  ["minUnitWidth", "Minimum unit width m", 0.1],
  ["minUnitDepth", "Minimum unit depth m", 0.1],
  ["minUnitArea", "Minimum unit area m²", 1],
  ["maxSizeShortfallM", "Max width/depth shortfall m", 0.05],
  ["maxAreaShortfallM2", "Max area shortfall m²", 0.5],
  ["maxEnvelopeDeviationM", "Max envelope deviation m", 0.05],
  ["maxDepthDeviationM", "Max depth deviation m", 0.05],
  ["alignmentToleranceM", "Stack alignment tolerance m", 0.01],
];

const WEIGHT_FIELDS = [
  ["yield", "Additional apartment"],
  ["frontDeviation", "Front deviation / m"],
  ["depthChange", "Depth-changing stack"],
  ["cantilever", "Cantilevered stack"],
  ["adherence", "Envelope adherence"],
  ["envelopeDeviation", "Envelope deviation / m"],
  ["sizeShortfall", "Small-unit shortfall"],
  ["depthDeviation", "Depth deviation / m"],
];

const EXCEPTION_LABELS = {
  contained: "Exact envelope only, no exception",
  interior: "Allow interior shortfall only",
  outward: "Allow outward protrusion only",
  both: "Allow interior and outward deviations",
};

function initialForm() {
  return {
    ...FLEXIBLE_DEPTH_DEFAULTS,
    allowedDepths: [],
    weights: { ...FLEXIBLE_DEPTH_DEFAULTS.weights },
  };
}

function parseAllowedDepths(value) {
  if (!String(value).trim()) return [];
  const parts = String(value).split(/[,;]+/).map((part) => part.trim()).filter(Boolean);
  const values = parts.map(Number);
  if (!values.length || values.some((item) => !Number.isFinite(item) || item <= 0 || item > 100)) {
    throw new Error("Reference depths must be blank or a comma-separated list of positive dimensions in metres.");
  }
  return [...new Set(values)];
}

function fixed(value, digits = 2) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : "n/a";
}

function StudyNumberField({ label, value, step, onChange }) {
  return (
    <label className="text-[10px] text-slate-400">{label}
      <input aria-label={label} type="number" min="0" step={step} value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
    </label>
  );
}

export function FlexibleDepthStudy({ layout }) {
  const [form, setForm] = useState(initialForm);
  const [allowedDepthsText, setAllowedDepthsText] = useState(() => (layout?.allowedDepths || []).join(", "));
  const [referenceCount, setReferenceCount] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  if (!layout) return null;

  const snapshot = JSON.stringify({ form, allowedDepthsText, referenceCount });
  const dirty = !!result && result.snapshot !== snapshot;
  const stalePlan = !!result && result.layout !== layout;
  const analysis = result?.analysis || null;
  const score = analysis?.score || null;

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
  };
  const updateWeight = (key, value) => {
    setForm((current) => ({ ...current, weights: { ...current.weights, [key]: value } }));
    setError("");
  };
  const reset = () => {
    setForm(initialForm());
    setAllowedDepthsText((layout.allowedDepths || []).join(", "));
    setReferenceCount("");
    setResult(null);
    setError("");
  };
  const analyze = () => {
    try {
      const settings = normalizeFlexibleDepthSettings({ ...form, allowedDepths: parseAllowedDepths(allowedDepthsText) });
      const next = analyzeLayoutFlexibility(layout, { ...settings, referenceApartmentCount: referenceCount });
      setResult({ layout, analysis: next, snapshot });
      setError("");
    } catch (caught) {
      setResult(null);
      setError(caught instanceof Error ? caught.message : "Could not analyze the current plan.");
    }
  };

  return (
    <section className="rounded-lg border border-amber-700/50 bg-amber-400/5 p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-amber-200">Vertical stack study (read-only)</h2>
          <p className="mt-1 text-[11px] text-slate-400">Setback and cantilever analysis of the current drawn plan. This is not a replacement placement method and does not regenerate or rerank candidates.</p>
        </div>
        <button type="button" role="switch" aria-label="Flexible depths study" aria-checked={form.enabled}
          onClick={() => updateField("enabled", !form.enabled)}
          className={`mt-1 h-7 w-12 shrink-0 rounded-full p-1 transition-colors ${form.enabled ? "bg-amber-400" : "bg-slate-700"}`}>
          <div className={`h-5 w-5 rounded-full bg-white transition-transform ${form.enabled ? "translate-x-5" : ""}`} />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium">Flexible depths: {form.enabled ? "on" : "off by default"}</span>
        <button type="button" onClick={reset} className="text-[11px] text-amber-400">Reset study</button>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">When off, generation and legacy ranking remain unchanged. Fixed reference depths are used and arbitrary continuous depths are not invented.</p>

      <label className="mt-3 block text-xs font-medium" htmlFor="envelope-exception">Envelope exception, explicitly signed</label>
      <select id="envelope-exception" value={form.envelopeException} onChange={(event) => updateField("envelopeException", event.target.value)}
        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs">
        {ENVELOPE_EXCEPTION_MODES.map((mode) => <option key={mode} value={mode}>{EXCEPTION_LABELS[mode]}</option>)}
      </select>
      <p className="mt-1 text-[11px] text-slate-500">Positive deviation means outward protrusion. Negative means interior shortfall. Exact envelope adherence is always preferred; accepted deviations add cost and beyond-limit deviations fail.</p>

      <details className="mt-3 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium">Depth, size and envelope limits</summary>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {LIMIT_FIELDS.map(([key, label, step]) => (
            <StudyNumberField key={key} label={label} value={form[key]} step={step} onChange={(value) => updateField(key, value)} />
          ))}
        </div>
        <label className="mt-2 block text-[10px] text-slate-400">Fixed reference depths m, comma separated
          <input aria-label="Fixed reference depths" value={allowedDepthsText} onChange={(event) => { setAllowedDepthsText(event.target.value); setError(""); }}
            placeholder="Blank = each drawn depth is its reference"
            className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
        </label>
      </details>

      <details className="mt-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium">Score weights and yield reference</summary>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {WEIGHT_FIELDS.map(([key, label]) => (
            <StudyNumberField key={key} label={`${label} weight`} value={form.weights[key]} step={0.5} onChange={(value) => updateWeight(key, value)} />
          ))}
        </div>
        <label className="mt-2 block text-[10px] text-slate-400">Reference apartment count, optional
          <input aria-label="Reference apartment count" type="number" min="0" step="1" value={referenceCount}
            placeholder="Blank = current drawn count"
            onChange={(event) => { setReferenceCount(event.target.value); setError(""); }}
            className="mt-1 w-full rounded border border-slate-600 bg-slate-950 px-2 py-1.5 text-xs text-slate-100" />
        </label>
        <p className="mt-2 text-[11px] text-slate-500">This study keeps the drawn unit count fixed, so the default additional-apartment bonus is zero. A reference can be entered to inspect the scoring mechanism; production yield integration remains deferred.</p>
      </details>

      <button type="button" onClick={analyze} className="mt-3 w-full rounded-lg bg-amber-400 py-2 text-xs font-bold text-slate-950 active:bg-amber-300">
        Analyze current plan
      </button>
      {error && <p role="alert" className="mt-2 rounded border border-red-500/50 bg-red-500/10 px-2 py-1.5 text-[11px] text-red-300">{error}</p>}
      {dirty && !stalePlan && <p className="mt-2 text-[11px] text-amber-300">Inputs changed. The displayed result is from the previous analysis; run it again to apply them.</p>}
      {stalePlan && <p className="mt-2 text-[11px] text-amber-300">The selected plan changed. Run the analysis again for this plan.</p>}

      {analysis && score && !stalePlan && (
        <div className="mt-3 space-y-3 border-t border-amber-700/40 pt-3">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-700 bg-slate-900 p-2">
              <div className="text-[10px] text-slate-400">Existing layout</div>
              <div className={`text-sm font-bold ${layout.feasible ? "text-emerald-300" : "text-red-300"}`}>{layout.feasible ? "Hard checks pass" : `${analysis.existingHardFailures} hard failures`}</div>
            </div>
            <div className="rounded-lg border border-slate-700 bg-slate-900 p-2">
              <div className="text-[10px] text-slate-400">Stack study</div>
              <div className={`text-sm font-bold ${analysis.studyOk ? "text-emerald-300" : "text-red-300"}`}>{analysis.studyOk ? "Checks pass" : `${analysis.studyFailures.length} failures`}</div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold">Score breakdown</h3>
            <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1 rounded-lg border border-slate-700 bg-slate-900 p-3 text-[11px]">
              {[
                ["Base after existing penalties", score.baseAfterExistingPenalties],
                ["Additional-apartment bonus", score.yieldBonus],
                ["Envelope adherence bonus", score.adherenceBonus],
                ["Front deviation penalty", -score.terms.frontDeviationPenalty],
                ["Depth variation penalty", -score.terms.depthVariationPenalty],
                ["Cantilever penalty", -score.terms.cantileverPenalty],
                ["Envelope deviation cost", -score.terms.envelopeDeviationCost],
                ["Small-unit cost", -score.terms.smallUnitCost],
                ["Depth deviation cost", -score.terms.depthDeviationCost],
              ].map(([label, value]) => (
                <React.Fragment key={label}><span className="text-slate-400">{label}</span><span className="text-right text-slate-100">{fixed(value, 2)}</span></React.Fragment>
              ))}
              <span className="border-t border-slate-700 pt-1 font-semibold">Final study score</span><span className="border-t border-slate-700 pt-1 text-right font-bold text-amber-300">{fixed(score.totalScore, 2)}</span>
              <span>Envelope adherence</span><span className="text-right">{fixed(score.envelopeAdherenceScore * 100, 1)}%</span>
              <span>Accepted envelope deviation</span><span className="text-right">{fixed(score.metrics.acceptedEnvelopeDeviationM, 3)} m</span>
              <span>Depth-changing / cantilevered stacks</span><span className="text-right">{score.metrics.depthChangingStackCount} / {score.metrics.cantileveredStackCount}</span>
            </div>
            <p className="mt-1 text-[10px] text-slate-500">{score.enabled ? "Flexibility terms are visible and hard failures still rank first." : "Feature off: this is exactly the existing base minus existing escape and stair penalties. New stack failures are not added to legacy ranking."}</p>
          </div>

          <div>
            <h3 className="text-xs font-semibold">Stack fits · {analysis.stackFits.length} found · {analysis.derived.apartmentCount} apartments read</h3>
            <div className="mt-1 max-h-64 space-y-1 overflow-y-auto pr-1">
              {analysis.stackFits.slice(0, 12).map((fit) => (
                <div key={fit.stackId} className={`rounded border px-2 py-1.5 text-[10px] ${fit.ok ? "border-emerald-700/50 bg-emerald-500/5" : "border-red-500/50 bg-red-500/5"}`}>
                  <div className="flex justify-between gap-2"><span className="font-medium">{fit.stackId}</span><span className={fit.ok ? "text-emerald-300" : "text-red-300"}>{fit.ok ? "pass" : "fail"}</span></div>
                  <div className="mt-0.5 text-slate-400">{fit.selected?.length ? fit.selected.map((level) => `L${level.level} ${fixed(level.depth, 3)} m`).join(" · ") : "No valid depth selection"}</div>
                  {fit.failures?.slice(0, 2).map((failure, index) => <div key={index} className="mt-0.5 text-red-300">{failure}</div>)}
                </div>
              ))}
              {analysis.stackFits.length > 12 && <p className="text-[10px] text-slate-500">Showing 12 of {analysis.stackFits.length} stacks. Aggregate metrics include all stacks.</p>}
            </div>
          </div>

          {!!analysis.studyFailures.length && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-2">
              <h3 className="text-xs font-semibold text-red-200">Study failures</h3>
              <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-[10px] text-red-300">
                {analysis.studyFailures.slice(0, 10).map((failure, index) => <li key={index}>{failure}</li>)}
                {analysis.studyFailures.length > 10 && <li>+ {analysis.studyFailures.length - 10} more</li>}
              </ul>
            </div>
          )}
          <p className="text-[10px] leading-relaxed text-slate-500">Numerical facade round-off tolerance: {fixed(analysis.envelopeToleranceM * 1000, 3)} mm. {analysis.envelopeToleranceScope}. This is separate from the configured deviation limits and does not waive a real 1 mm gap as round-off.</p>
          <p className="text-[10px] leading-relaxed text-slate-500">Three-side alignment, own-level envelope intersection, depth and size limits are study audits only. Existing containment, daylight, access, stairs, supplier modules and overlap checks remain authoritative. No structural certification or new apartment placement is claimed.</p>
        </div>
      )}
    </section>
  );
}
