"use client";

import { useMemo, useState } from "react";
import { useApi } from "@/lib/api";
import Map, { type MapFeature } from "@/components/Map";
import {
  Badge,
  Card,
  ErrorBox,
  Loading,
  PageHead,
} from "@/components/ui";
import { scoreColor } from "@/lib/format";

interface GeoResponse {
  type: "FeatureCollection";
  features: MapFeature[];
  note: string;
}

const metrics = [
  { key: "composite", label: "Composite score" },
  { key: "sanitation", label: "Sanitation & waste" },
  { key: "healthcare", label: "Healthcare access" },
  { key: "education", label: "Education" },
  { key: "infrastructure", label: "Urban infrastructure" },
  { key: "governance", label: "Governance & finance" },
];

// Derived from scoreColor so the legend can never drift from the map.
const legend = [
  { label: "80+", at: 85 },
  { label: "70–79", at: 75 },
  { label: "60–69", at: 65 },
  { label: "50–59", at: 55 },
  { label: "below 50", at: 40 },
].map((l) => ({ ...l, color: scoreColor(l.at) }));

export default function MapPage() {
  const { data, error, loading } = useApi<GeoResponse>("/geojson");
  const [metric, setMetric] = useState("composite");

  const ranked = useMemo(() => {
    if (!data) return [];
    return [...data.features]
      .sort((a, b) => Number(b.properties[metric] ?? 0) - Number(a.properties[metric] ?? 0))
      .slice(0, 8);
  }, [data, metric]);

  if (error) return <ErrorBox message={error} />;
  if (loading || !data) return <Loading label="Loading geography" />;

  const label = metrics.find((m) => m.key === metric)?.label ?? "Composite score";
  const flagged = data.features.filter((f) => Number(f.properties.flags ?? 0) > 0).length;

  return (
    <div className="space-y-6">
      <PageHead
        title="Geographic view"
        lede="Bubble size is population, colour is the selected score. A red ring marks a ULB with an open data-integrity flag."
        action={
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            className="field"
            aria-label="Choose the score to map"
          >
            {metrics.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title={label} subtitle={data.note}>
          <div className="h-[520px] overflow-hidden border border-line">
            <Map features={data.features} metric={metric} metricLabel={label} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            {legend.map((l) => (
              <span key={l.label} className="flex items-center gap-2 text-[11px] text-dim-2">
                <span className="h-3 w-3 rounded-full" style={{ background: l.color }} />
                {l.label}
              </span>
            ))}
            <span className="flex items-center gap-2 text-[11px] text-dim-2">
              <span className="h-3 w-3 rounded-full border-2 border-brand" /> integrity flag
            </span>
            <span className="flex items-center gap-2 text-[11px] text-dim-3">
              bubble size = population
            </span>
          </div>
        </Card>

        <div className="space-y-6">
          <Card title={`Top performers · ${label}`}>
            <ol className="space-y-2">
              {ranked.map((f, i) => {
                const v = Number(f.properties[metric] ?? 0);
                return (
                  <li
                    key={String(f.properties.id)}
                    className="flex items-center gap-3 rounded-xl border border-line bg-panel px-3 py-2"
                  >
                    <span className="w-4 text-xs text-dim-2">{i + 1}</span>
                    <span className="flex-1 text-sm text-bright">
                      {String(f.properties.name)}
                    </span>
                    <Badge>{String(f.properties.popTier)}</Badge>
                    <span className="w-12 text-right font-bold" style={{ color: scoreColor(v) }}>
                      {v.toFixed(1)}
                    </span>
                  </li>
                );
              })}
            </ol>
          </Card>

          <Card title="Coverage">
            <ul className="space-y-2 text-sm text-dim">
              <li>
                <span className="font-semibold text-bright">{data.features.length}</span> ULBs
                mapped across Maharashtra
              </li>
              <li>
                <span className="font-semibold text-bright">{flagged}</span> with an open
                data-integrity flag
              </li>
              <li className="text-xs leading-relaxed text-dim-2">
                Roadmap: ULB boundary polygons from PostGIS give a true
                choropleth at state → district → ULB depth, with satellite
                overlays for green cover and night-time lights.
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
