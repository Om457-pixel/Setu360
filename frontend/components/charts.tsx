"use client";

import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import type { ForecastResult, IndicatorScore, SectorScore } from "@/lib/api";
import { chartInk, chartTooltip, scoreColor } from "@/lib/format";

const axis = { stroke: chartInk.axis, fontSize: 11 };
const grid = { stroke: chartInk.grid };
const tooltipStyle = chartTooltip;
const legendStyle = { fontSize: 11, color: chartInk.label };

/**
 * StateTrendChart is the dashboard headline: state-wide median composite over
 * the window, drawn as a soft area under a primary line.
 */
export function StateTrendChart({ series }: { series: Record<string, number>[] }) {
  return (
    <ResponsiveContainer width="100%" height={210}>
      <ComposedChart data={series} margin={{ top: 6, right: 10, bottom: 0, left: -20 }}>
        <defs>
          <linearGradient id="stateFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={chartInk.brand} stopOpacity={0.18} />
            <stop offset="100%" stopColor={chartInk.brand} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid {...grid} vertical={false} />
        <XAxis dataKey="year" {...axis} tickLine={false} axisLine={false} />
        <YAxis domain={[40, 90]} {...axis} tickLine={false} axisLine={false} />
        <Tooltip contentStyle={tooltipStyle} />
        <Area
          type="monotone"
          dataKey="composite"
          stroke="none"
          fill="url(#stateFill)"
          name="Median composite"
        />
        <Line
          type="monotone"
          dataKey="composite"
          name="Median composite"
          stroke={chartInk.brand}
          strokeWidth={2.4}
          dot={{ r: 3, fill: "#fff", stroke: chartInk.brand, strokeWidth: 2 }}
          activeDot={{ r: 5 }}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** TrendChart plots the composite against the state median, plus sectors on demand. */
export function TrendChart({
  series,
  sectors,
  active,
}: {
  series: Record<string, number>[];
  sectors: { code: string; name: string; color: string }[];
  active: string[];
}) {
  return (
    <ResponsiveContainer width="100%" height={280}>
      <ComposedChart data={series} margin={{ top: 6, right: 12, bottom: 0, left: -18 }}>
        <CartesianGrid {...grid} vertical={false} />
        <XAxis dataKey="year" {...axis} />
        <YAxis domain={[30, 100]} {...axis} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={legendStyle} />
        <Line
          type="monotone"
          dataKey="stateMedian"
          name="State median"
          stroke="#94a3b8"
          strokeDasharray="4 4"
          strokeWidth={1.5}
          dot={false}
        />
        <Line
          type="monotone"
          dataKey="composite"
          name="Composite"
          stroke="#1d6ff2"
          strokeWidth={2.6}
          dot={{ r: 2.5 }}
        />
        {sectors
          .filter((s) => active.includes(s.code))
          .map((s) => (
            <Line
              key={s.code}
              type="monotone"
              dataKey={s.code}
              name={s.name}
              stroke={s.color}
              strokeWidth={1.6}
              dot={false}
            />
          ))}
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** ForecastChart shows the fitted trend, its prediction band and the peer median. */
export function ForecastChart({ fc }: { fc: ForecastResult }) {
  const rows = [
    ...fc.history.map((p) => ({
      year: p.year,
      actual: p.score,
      projected: null as number | null,
      band: null as [number, number] | null,
    })),
    ...fc.projection.map((p, i) => ({
      year: p.year,
      actual: null as number | null,
      projected: p.score,
      band: [p.low, p.high] as [number, number],
      ...(i === 0 ? {} : {}),
    })),
  ];
  // Join the two lines by repeating the last actual as the first projected point.
  const lastActual = fc.history[fc.history.length - 1];
  const joined = rows.map((r) =>
    r.year === lastActual.year ? { ...r, projected: lastActual.score } : r,
  );

  return (
    <ResponsiveContainer width="100%" height={260}>
      <ComposedChart data={joined} margin={{ top: 6, right: 14, bottom: 0, left: -18 }}>
        <CartesianGrid {...grid} vertical={false} />
        <XAxis dataKey="year" {...axis} />
        <YAxis domain={[30, 100]} {...axis} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={legendStyle} />
        <Area
          type="monotone"
          dataKey="band"
          name="Prediction band"
          stroke="none"
          fill="#1d6ff2"
          fillOpacity={0.14}
          connectNulls
        />
        <ReferenceLine
          y={fc.peerMedianNow}
          stroke="#94a3b8"
          strokeDasharray="4 4"
          label={{
            value: `peer median ${fc.peerMedianNow}`,
            fill: "#94a3b8",
            fontSize: 10,
            position: "insideBottomRight",
          }}
        />
        <Line
          type="monotone"
          dataKey="actual"
          name="Observed"
          stroke="#1d6ff2"
          strokeWidth={2.6}
          dot={{ r: 2.5 }}
        />
        <Line
          type="monotone"
          dataKey="projected"
          name="Projected"
          stroke="#d97706"
          strokeWidth={2.2}
          strokeDasharray="5 4"
          dot={{ r: 2.5 }}
          connectNulls
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** SectorRadar compares up to 10 ULBs across the five verticals. */
export function SectorRadar({
  sectors,
  entries,
  height = 320,
}: {
  sectors: { code: string; name: string }[];
  entries: { name: string; color: string; scores: Record<string, number> }[];
  height?: number;
}) {
  const data = sectors.map((s) => {
    const row: Record<string, string | number> = { sector: s.name.split(" ")[0] };
    entries.forEach((e) => {
      row[e.name] = e.scores[s.code] ?? 0;
    });
    return row;
  });
  return (
    <ResponsiveContainer width="100%" height={height}>
      <RadarChart data={data} outerRadius="70%">
        <PolarGrid stroke={chartInk.grid} />
        <PolarAngleAxis dataKey="sector" tick={{ fill: chartInk.label, fontSize: 10 }} />
        <PolarRadiusAxis domain={[0, 100]} tick={{ fill: chartInk.axis, fontSize: 9 }} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={legendStyle} />
        {entries.map((e) => (
          <Radar
            key={e.name}
            name={e.name}
            dataKey={e.name}
            stroke={e.color}
            fill={e.color}
            fillOpacity={0.14}
            strokeWidth={2}
          />
        ))}
      </RadarChart>
    </ResponsiveContainer>
  );
}

/** GapBars is the explainability view: share of the composite gap per indicator. */
export function GapBars({ gaps }: { gaps: IndicatorScore[] }) {
  const data = gaps.map((g) => ({
    name: g.name.length > 34 ? `${g.name.slice(0, 32)}…` : g.name,
    share: g.gapSharePct,
    score: g.score,
  }));
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 42)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 28, bottom: 0, left: 8 }}>
        <CartesianGrid {...grid} horizontal={false} />
        <XAxis type="number" unit="%" {...axis} />
        <YAxis type="category" dataKey="name" width={215} tick={{ fill: "#64748b", fontSize: 11 }} />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(value, _name, item) => {
            const score = (item as { payload?: { score?: number } })?.payload?.score;
            return [
              `${Number(value)}% of total gap (indicator score ${score ?? "-"})`,
 "Contribution",
            ];
          }}
        />
        <Bar dataKey="share" radius={[0, 5, 5, 0]}>
          {data.map((d, i) => (
            <Cell key={i} fill={scoreColor(d.score)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** SectorBars ranks the five verticals by score with the cohort median marked. */
export function SectorBars({ sectors }: { sectors: SectorScore[] }) {
  const data = sectors.map((s) => ({
    name: s.name.replace(" & ", " / "),
    score: s.score,
    median: s.cohortMedian,
    color: s.color,
  }));
  return (
    <ResponsiveContainer width="100%" height={230}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -22 }}>
        <CartesianGrid {...grid} vertical={false} />
        <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 10 }} interval={0} />
        <YAxis domain={[0, 100]} {...axis} />
        <Tooltip contentStyle={tooltipStyle} />
        <Legend wrapperStyle={legendStyle} />
        <Bar dataKey="score" name="This ULB" radius={[5, 5, 0, 0]}>
          {data.map((d, i) => (
            <Cell key={i} fill={d.color} />
          ))}
        </Bar>
        <Bar dataKey="median" name="Cohort median" fill="#e6ebf3" radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** FundsScatter plots per-capita utilisation against actual outcome movement. */
export function FundsScatter({
  rows,
}: {
  rows: { municipality: string; spendPerCapita: number; scoreDelta: number; scheme: string; classification: string }[];
}) {
  const groups = [
    { key: "best_practice", name: "Best practice", color: "#059669" },
    { key: "balanced", name: "In line with cohort", color: "#94a3b8" },
    { key: "underspending", name: "Underspending", color: "#d97706" },
    { key: "spend_without_outcome", name: "Spend without outcome", color: "#dc2626" },
  ];
  return (
    <ResponsiveContainer width="100%" height={340}>
      <ScatterChart margin={{ top: 10, right: 16, bottom: 16, left: -8 }}>
        <CartesianGrid {...grid} />
        <XAxis
          type="number"
          dataKey="spendPerCapita"
          name="Utilised per resident (₹)"
          {...axis}
          label={{ value: "₹ utilised per resident", fill: "#94a3b8", fontSize: 10, position: "insideBottom", offset: -8 }}
        />
        <YAxis
          type="number"
          dataKey="scoreDelta"
          name="Score movement"
          {...axis}
          label={{ value: "score points gained", fill: "#94a3b8", fontSize: 10, angle: -90, position: "insideLeft", offset: 18 }}
        />
        <ZAxis range={[70, 70]} />
        <Tooltip
          contentStyle={tooltipStyle}
          content={({ payload }) => {
            const p = payload?.[0]?.payload as
              | { municipality: string; scheme: string; spendPerCapita: number; scoreDelta: number }
              | undefined;
            if (!p) return null;
            return (
              <div style={tooltipStyle} className="px-3 py-2">
                <p className="font-semibold text-text">{p.municipality}</p>
                <p className="text-dim-2">{p.scheme}</p>
                <p className="text-dim">
                  ₹{p.spendPerCapita}/resident → {p.scoreDelta > 0 ? "+" : ""}
                  {p.scoreDelta} points
                </p>
              </div>
            );
          }}
        />
        <Legend wrapperStyle={legendStyle} />
        <ReferenceLine y={0} stroke="#e6ebf3" />
        {groups.map((g) => (
          <Scatter
            key={g.key}
            name={g.name}
            data={rows.filter((r) => r.classification === g.key)}
            fill={g.color}
          />
        ))}
      </ScatterChart>
    </ResponsiveContainer>
  );
}
