"use client";

import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip } from "react-leaflet";
import Link from "next/link";
import { scoreColor } from "@/lib/format";

export interface MapFeature {
  type: "Feature";
  properties: Record<string, string | number>;
  geometry: { type: "Point"; coordinates: [number, number] };
}

/**
 * Bubble map of ULB centroids: colour encodes the score being viewed, radius
 * encodes population. Production swaps the point layer for ULB boundary
 * polygons served from PostGIS, which is why the metric is passed in.
 */
export default function MapView({
  features,
  metric,
  metricLabel,
}: {
  features: MapFeature[];
  metric: string;
  metricLabel: string;
}) {
  return (
    <MapContainer
      center={[19.0, 75.3]}
      zoom={6}
      scrollWheelZoom={false}
      style={{ height: "100%", width: "100%", borderRadius: 12 }}
    >
      <TileLayer
        url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
      />
      {features.map((f) => {
        const p = f.properties;
        const value = Number(p[metric] ?? p.composite ?? 0);
        const pop = Number(p.population ?? 0);
        const radius = Math.max(7, Math.min(26, Math.sqrt(pop / 1000) / 2.4));
        const flags = Number(p.flags ?? 0);
        return (
          <CircleMarker
            key={String(p.id)}
            center={[f.geometry.coordinates[1], f.geometry.coordinates[0]]}
            radius={radius}
            pathOptions={{
              color: flags > 0 ? "#1d6ff2" : scoreColor(value),
              weight: flags > 0 ? 2.5 : 1.5,
              fillColor: scoreColor(value),
              fillOpacity: 0.62,
            }}
          >
            <Tooltip direction="top" offset={[0, -4]} opacity={1}>
              <span className="text-xs font-semibold">
                {String(p.name)} · {value.toFixed(1)}
              </span>
            </Tooltip>
            <Popup>
              <p className="text-sm font-semibold text-text">{String(p.fullName)}</p>
              <p className="text-dim-2">
                {String(p.district)} district · {String(p.popTier)} · {String(p.terrain)}
              </p>
              <p className="mt-1 text-dim">
                {metricLabel}: <strong>{value.toFixed(1)}</strong>
              </p>
              <p className="text-dim">
                Cohort rank {String(p.cohortRank)}/{String(p.cohortSize)} · state rank{" "}
                {String(p.stateRank)} · peer index {String(p.peerScore)}
              </p>
              {flags > 0 && (
                <p className="mt-1 font-semibold text-brand-3">
                  {flags} data-integrity flag{flags > 1 ? "s" : ""}
                </p>
              )}
              <Link
                href={`/ulb/${String(p.id)}`}
                className="mt-2 inline-block font-semibold text-brand-3 underline"
              >
                Open scorecard
              </Link>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
