import type { Provenance } from "./api";

/**
 * Performance ramp. Kept separate from the primary blue: blue means
 * interaction (buttons, links, active nav), this ramp means performance.
 */
export function scoreColor(score: number): string {
  if (score >= 80) return "#059669"; // emerald
  if (score >= 70) return "#65a30d"; // lime
  if (score >= 60) return "#d97706"; // amber
  if (score >= 50) return "#ea580c"; // orange
  return "#dc2626"; // red
}

export function scoreBand(score: number): string {
  if (score >= 80) return "Leading";
  if (score >= 70) return "Advanced";
  if (score >= 60) return "Progressing";
  if (score >= 50) return "Emerging";
  return "Aspirational";
}

/** Multi-series chart palette. Primary blue leads. */
export const seriesPalette = [
  "#1d6ff2",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#dc2626",
  "#0891b2",
  "#65a30d",
  "#db2777",
];

/** Soft tinted chip styles for stat and quick-action icons. */
export const chipTone = {
  blue: { bg: "#eff6ff", fg: "#2563eb" },
  green: { bg: "#ecfdf5", fg: "#059669" },
  amber: { bg: "#fffbeb", fg: "#d97706" },
  red: { bg: "#fef2f2", fg: "#dc2626" },
  purple: { bg: "#f5f3ff", fg: "#7c3aed" },
  cyan: { bg: "#ecfeff", fg: "#0891b2" },
} as const;

export type ChipTone = keyof typeof chipTone;

/** Shared chart chrome. */
export const chartInk = {
  axis: "#94a3b8",
  grid: "#eef2f7",
  gridSoft: "#f4f7fb",
  label: "#64748b",
  brand: "#1d6ff2",
  brandSoft: "#93c5fd",
  neutral: "#cbd5e1",
  panel: "#ffffff",
  line: "#e6ebf3",
};

export const chartTooltip = {
  background: "#ffffff",
  border: "1px solid #e6ebf3",
  borderRadius: 12,
  fontSize: 12,
  color: "#1e293b",
  boxShadow: "0 10px 30px rgb(15 23 42 / 0.12)",
};

export function delta(n: number): string {
  return `${n > 0 ? "+" : ""}${n.toFixed(1)}`;
}

export function inr(crore: number): string {
  if (crore >= 1000) return `₹${(crore / 1000).toFixed(2)}k cr`;
  return `₹${crore.toFixed(1)} cr`;
}

export function population(n: number): string {
  if (n >= 10000000) return `${(n / 10000000).toFixed(2)} cr`;
  if (n >= 100000) return `${(n / 100000).toFixed(2)} lakh`;
  return n.toLocaleString("en-IN");
}

export function withUnit(value: number, unit: string): string {
  if (unit === "%") return `${value}%`;
  return `${value} ${unit}`;
}

export const provenanceMeta: Record<
  Provenance,
  { label: string; tone: string; help: string }
> = {
  published: {
    label: "Published",
    tone: "text-emerald-700 border-emerald-200 bg-emerald-50",
    help: "Transcribed from a published government index or audited return.",
  },
  proxy: {
    label: "Proxy-verified",
    tone: "text-sky-700 border-sky-200 bg-sky-50",
    help: "Self-reported but corroborated against an independent signal (sensor, satellite or citizen report).",
  },
  self_reported: {
    label: "Self-reported",
    tone: "text-amber-700 border-amber-200 bg-amber-50",
    help: "Filed by the ULB and cryptographically signed, but not independently corroborated.",
  },
  modelled: {
    label: "Modelled",
    tone: "text-violet-700 border-violet-200 bg-violet-50",
    help: "Estimated because no current survey exists for this indicator.",
  },
};

export const severityTone: Record<string, string> = {
  high: "text-rose-700 border-rose-200 bg-rose-50",
  medium: "text-amber-700 border-amber-200 bg-amber-50",
  low: "text-sky-700 border-sky-200 bg-sky-50",
};

export const verdictMeta: Record<string, { label: string; tone: string }> = {
  early_warning: { label: "Early warning", tone: "text-rose-700 border-rose-200 bg-rose-50" },
  declining: { label: "Declining", tone: "text-rose-700 border-rose-200 bg-rose-50" },
  falling_behind: { label: "Falling behind", tone: "text-amber-700 border-amber-200 bg-amber-50" },
  on_track: { label: "On track", tone: "text-dim border-line-2 bg-panel" },
  outpacing: { label: "Outpacing peers", tone: "text-emerald-700 border-emerald-200 bg-emerald-50" },
};

export const classificationMeta: Record<string, { label: string; tone: string }> = {
  best_practice: { label: "Best practice", tone: "text-emerald-700 border-emerald-200 bg-emerald-50" },
  spend_without_outcome: { label: "Spend without outcome", tone: "text-rose-700 border-rose-200 bg-rose-50" },
  underspending: { label: "Underspending", tone: "text-amber-700 border-amber-200 bg-amber-50" },
  balanced: { label: "In line with cohort", tone: "text-dim border-line-2 bg-panel" },
};
