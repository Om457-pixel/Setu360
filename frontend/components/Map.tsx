"use client";

import dynamic from "next/dynamic";
import type { MapFeature } from "./MapView";

// Leaflet touches the DOM on mount, so the map never server-renders.
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-sm text-dim-2">
      Loading map…
    </div>
  ),
});

export default function Map(props: {
  features: MapFeature[];
  metric: string;
  metricLabel: string;
}) {
  return <MapView {...props} />;
}

export type { MapFeature };
