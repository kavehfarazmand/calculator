\
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Legend,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

// --- CONFIG ---
const CRITERIA = [
  { key: "tam", label: "TAM Expansion" },
  { key: "feature", label: "Feature Surface Area" },
  { key: "distribution", label: "Distribution Potential" },
  { key: "activation", label: "Activation Density" },
  { key: "build", label: "Build vs. Buy Difficulty" },
  { key: "urgency", label: "Urgency & Sequencing" },
];

// Simple UUID fallback for older browsers
function uid() {
  if (crypto && crypto.randomUUID) return crypto.randomUUID();
  return "id-" + Math.random().toString(36).slice(2);
}

const DEFAULT_PARTNERS = [
  { id: uid(), name: "Stripe", color: "#22c55e" },
  { id: uid(), name: "Slack", color: "#6366f1" },
  { id: uid(), name: "Wise", color: "#06b6d4" },
];

// Requested color scheme
const PRIMARY_BG = "#013220";    // Dark green
const PRIMARY_TEXT = "#fdfff7";  // Cream
const PRIMARY_CARD = "rgba(0,0,0,0.25)";

// Utility to clamp 0..10
const clampScore = (v) => Math.max(0, Math.min(10, Math.round(Number(v) || 0)));

export default function App() {
  const [partners, setPartners] = useState(() => {
    const saved = typeof window !== "undefined" && localStorage.getItem("tabs_calc_state");
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return DEFAULT_PARTNERS.map((p) => ({ ...p, scores: Object.fromEntries(CRITERIA.map(c => [c.key, 0])) }));
  });

  const [weights, setWeights] = useState(() => Object.fromEntries(CRITERIA.map(c => [c.key, 1])));
  const [useWeights, setUseWeights] = useState(true);
  const [showNumbersOnChart, setShowNumbersOnChart] = useState(false);

  useEffect(() => {
    localStorage.setItem("tabs_calc_state", JSON.stringify(partners));
  }, [partners]);

  const totals = useMemo(() => {
    const wSum = useWeights ? Object.values(weights).reduce((a, b) => a + b, 0) : CRITERIA.length;
    return partners
      .map((p) => {
        const raw = CRITERIA.reduce((sum, c) => sum + (p.scores[c.key] || 0) * (useWeights ? weights[c.key] : 1), 0);
        const norm100 = (raw / (10 * (useWeights ? wSum : CRITERIA.length))) * 100;
        return { id: p.id, name: p.name, total: raw, score100: Math.round(norm100) };
      })
      .sort((a, b) => b.score100 - a.score100);
  }, [partners, weights, useWeights]);

  const radarData = useMemo(() => {
    return CRITERIA.map((c) => {
      const row = { criterion: c.label };
      partners.forEach((p) => {
        row[p.id] = p.scores[c.key] ?? 0;
      });
      return row;
    });
  }, [partners]);

  const addPartner = () => {
    const idx = partners.length + 1;
    setPartners((ps) => [
      ...ps,
      {
        id: uid(),
        name: `Partner ${idx}`,
        color: randomColor(),
        scores: Object.fromEntries(CRITERIA.map(c => [c.key, 0])),
      },
    ]);
  };

  const removePartner = (id) => setPartners((ps) => ps.filter((p) => p.id !== id));

  const updatePartner = (id, patch) => {
    setPartners((ps) => ps.map((p) => (p.id === id ? { ...p, ...patch, scores: patch.scores ? { ...p.scores, ...patch.scores } : p.scores } : p)));
  };

  const resetScores = () => setPartners((ps) => ps.map((p) => ({ ...p, scores: Object.fromEntries(CRITERIA.map(c => [c.key, 0])) })));

  const randomizeScores = () => setPartners((ps) => ps.map((p) => ({ ...p, scores: Object.fromEntries(CRITERIA.map(c => [c.key, clampScore(Math.random()*10)])) })));

  const exportCSV = () => {
    const header = ["Partner", ...CRITERIA.map(c => c.label), "Weighted Total (0-100)"];
    const lines = [header.join(",")];
    partners.forEach((p) => {
      const t = totals.find(t => t.id === p.id);
      const row = [p.name, ...CRITERIA.map(c => String(p.scores[c.key] ?? 0)), String(t?.score100 ?? 0)];
      lines.push(row.join(","));
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    download(url, "tabs-partner-scores.csv");
  };

  const exportSVG = () => {
    const svgEl = document.querySelector("#radar-root svg");
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgEl);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    download(url, "tabs-radar.svg");
  };

  return (
    <div style={{ background: PRIMARY_BG, color: PRIMARY_TEXT }} className="min-h-screen w-full p-6">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Controls */}
        <section style={{ background: PRIMARY_CARD, borderColor: "rgba(255,255,255,0.08)" }} className="lg:col-span-1 border rounded-2xl p-5 shadow-xl">
          <header className="flex items-center justify-between mb-4">
            <h1 className="text-xl font-semibold">Partner Prioritization Calculator</h1>
            <div className="text-xs opacity-70">v1.0</div>
          </header>

          {/* Weights */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">Weights</h2>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={useWeights} onChange={(e)=>setUseWeights(e.target.checked)} />
                Use weights
              </label>
            </div>
            <div className="space-y-3">
              {CRITERIA.map((c)=> (
                <div key={c.key} className="grid grid-cols-[1fr_auto] items-center gap-3">
                  <label className="text-sm opacity-90">{c.label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={5}
                      step={1}
                      value={weights[c.key]}
                      onChange={(e)=>setWeights({...weights,[c.key]: Number(e.target.value)})}
                    />
                    <span className="w-6 text-right text-sm tabular-nums">{weights[c.key]}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <button onClick={addPartner} className="rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.10)" }}>Add partner</button>
            <button onClick={resetScores} className="rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.10)" }}>Reset scores</button>
            <button onClick={randomizeScores} className="rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.10)" }}>Randomize (demo)</button>
            <button onClick={exportCSV} className="rounded-xl px-3 py-2" style={{ background: "rgba(255,255,255,0.10)" }}>Export CSV</button>
            <button onClick={exportSVG} className="rounded-xl px-3 py-2 col-span-2" style={{ background: "rgba(255,255,255,0.10)" }}>Export Radar SVG</button>
            <label className="flex items-center gap-2 text-xs col-span-2">
              <input type="checkbox" checked={showNumbersOnChart} onChange={(e)=>setShowNumbersOnChart(e.target.checked)} />
              Show numeric labels on chart
            </label>
          </div>
        </section>

        {/* Center: Table */}
        <section style={{ background: PRIMARY_CARD, borderColor: "rgba(255,255,255,0.08)" }} className="lg:col-span-1 border rounded-2xl p-5 shadow-xl overflow-auto">
          <h2 className="text-sm font-medium mb-4">Scores (1–10)</h2>
          <div className="min-w-[700px]">
            <table className="w-full text-sm border-separate border-spacing-y-2">
              <thead className="opacity-80">
                <tr>
                  <th className="text-left px-3 py-2">Partner</th>
                  {CRITERIA.map(c => (
                    <th key={c.key} className="text-center px-3 py-2">{c.label}</th>
                  ))}
                  <th className="text-right px-3 py-2">Total (0–100)</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {partners.map((p) => (
                  <tr key={p.id} className="bg-white/5">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <input
                          className="bg-transparent border border-white/10 rounded-lg px-2 py-1"
                          value={p.name}
                          onChange={(e)=>updatePartner(p.id,{ name:e.target.value })}
                          style={{ color: PRIMARY_TEXT }}
                        />
                        <input
                          title="Color"
                          type="color"
                          className="w-8 h-8 rounded-md border-0 p-0"
                          value={p.color}
                          onChange={(e)=>updatePartner(p.id,{ color:e.target.value })}
                        />
                      </div>
                    </td>
                    {CRITERIA.map(c => (
                      <td key={c.key} className="px-3 py-2 text-center">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={10}
                          step={1}
                          className="w-16 text-center bg-transparent border border-white/10 rounded-lg px-2 py-1 tabular-nums"
                          value={p.scores[c.key] ?? 0}
                          onChange={(e)=>{
                            const v = clampScore(e.target.value);
                            updatePartner(p.id,{ scores: { [c.key]: v } });
                          }}
                          style={{ color: PRIMARY_TEXT }}
                        />
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right tabular-nums font-semibold">
                      {totals.find(t => t.id === p.id)?.score100}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button onClick={()=>removePartner(p.id)} className="rounded-lg px-2 py-1" style={{ background: "rgba(220,38,38,0.25)" }}>Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Right: Radar */}
        <section style={{ background: PRIMARY_CARD, borderColor: "rgba(255,255,255,0.08)" }} className="lg:col-span-1 border rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-medium">Radar (1–10 scale)</h2>
            <div className="text-xs opacity-70">Edit table values → live update</div>
          </div>
          <div id="radar-root" className="w-full h-[420px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} margin={{ top: 10, right: 20, bottom: 10, left: 20 }}>
                <PolarGrid stroke="#335f4f" />
                <PolarAngleAxis dataKey="criterion" tick={{ fill: PRIMARY_TEXT, fontSize: 12 }} />
                <PolarRadiusAxis angle={30} domain={[0, 10]} tick={{ fill: PRIMARY_TEXT, fontSize: 10 }} stroke="#335f4f" />
                {partners.map((p) => (
                  <Radar
                    key={p.id}
                    name={`${p.name}`}
                    dataKey={p.id}
                    stroke={p.color}
                    fill={p.color}
                    fillOpacity={0.20}
                    dot={showNumbersOnChart ? { r: 2 } : false}
                    isAnimationActive={false}
                  />
                ))}
                <Legend wrapperStyle={{ color: PRIMARY_TEXT }} />
                <Tooltip content={<CustomTooltip partners={partners} />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <ol className="mt-4 text-xs space-y-1 opacity-80 list-decimal list-inside">
            <li>Edit scores in the table (0–10).</li>
            <li>Toggle weights; adjust sliders to reflect strategy.</li>
            <li>Use Randomize for a quick live demo, then Export CSV/SVG.</li>
          </ol>
        </section>
      </div>
    </div>
  );
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="rounded-xl border border-white/10 px-3 py-2 text-xs" style={{ background: "rgba(0,0,0,0.65)", color: PRIMARY_TEXT }}>
      <div className="font-medium mb-1">{label}</div>
      <ul className="space-y-1">
        {payload.map((p) => (
          <li key={p.dataKey} className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full" style={{ background: p.color }} />
            <span>{p.name}:</span>
            <span className="tabular-nums font-semibold">{p.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function randomColor() {
  const h = Math.floor(Math.random()*360);
  const s = 70;
  const l = 55;
  return hslToHex(h, s, l);
}

function hslToHex(h, s, l) {
  s/=100; l/=100;
  const k = (n) => (n + h/30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const toHex = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
}

function download(url, filename) {
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=> URL.revokeObjectURL(url), 2000);
}
