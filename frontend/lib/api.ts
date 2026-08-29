"use client";

import { useCallback, useEffect, useState } from "react";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:8787/api";

/* ---------------- types ---------------- */

export type Provenance = "published" | "self_reported" | "modelled" | "proxy";

export interface Municipality {
  id: string;
  name: string;
  shortName: string;
  district: string;
  state: string;
  ulbType: string;
  population: number;
  popTier: string;
  terrain: string;
  budgetCrore: number;
  lat: number;
  lng: number;
  serviceScope: string[];
}

export interface IndicatorScore {
  code: string;
  name: string;
  sector: string;
  unit: string;
  direction: "higher_better" | "lower_better";
  source: string;
  rawValue: number;
  score: number;
  weight: number;
  globalWeight: number;
  pointsLost: number;
  gapSharePct: number;
  provenance: Provenance;
  proxySource?: string;
  cohortMedianRaw: number;
  cohortPercentile: number;
  yoyDelta: number;
  /** Goalpost band: worstRef scores 0, targetRef scores 100. */
  worstRef: number;
  targetRef: number;
  /** Plausible single-cycle movement in raw units; the anomaly screen flags more. */
  volatility: number;
}

export interface SectorScore {
  code: string;
  name: string;
  color: string;
  score: number;
  peerScore: number;
  weight: number;
  cohortRank: number;
  cohortSize: number;
  stateRank: number;
  stateTotal: number;
  cohortMedian: number;
  stateMedian: number;
  yoyDelta: number;
  pointsLost: number;
  gapSharePct: number;
  indicators: IndicatorScore[];
  excludedCount: number;
  excludedReason: string[] | null;
}

export interface DataQuality {
  total: number;
  published: number;
  selfReported: number;
  modelled: number;
  proxy: number;
  corroborated: number;
  publishedShare: number;
  corroboratedShare: number;
}

export interface Assessment {
  municipality: Municipality;
  year: number;
  composite: number;
  uncertainty: number;
  ciLow: number;
  ciHigh: number;
  confidence: string;
  peerScore: number;
  stateRank: number;
  stateTotal: number;
  cohortRank: number;
  cohortSize: number;
  cohort: {
    key: string;
    popTier: string;
    size: number;
    members: string[];
    medianPopulation: number;
    medianPerCapitaBudget: number;
    rationale: string;
  };
  sectors: SectorScore[];
  topGaps: IndicatorScore[];
  topStrengths: IndicatorScore[];
  maskedProblems: IndicatorScore[] | null;
  dataQuality: DataQuality;
  trajectory: { year: number; score: number }[];
  scopeExclusions: string[] | null;
}

export interface LeaderboardRow {
  rank: number;
  cohortRank: number;
  municipality: Municipality;
  score: number;
  peerScore: number;
  uncertainty: number;
  yoyDelta: number;
  sectors: Record<string, number>;
  flags: number;
}

export interface AnomalyFlag {
  municipalityId: string;
  municipality: string;
  indicatorCode: string;
  indicator: string;
  sector: string;
  unit: string;
  year: number;
  prevValue: number;
  value: number;
  delta: number;
  plausibleBand: number;
  ratio: number;
  type: string;
  severity: "high" | "medium" | "low";
  provenance: Provenance;
  rationale: string;
  action: string;
  seededNote?: string;
}

export interface ForecastPoint {
  year: number;
  score: number;
  low: number;
  high: number;
  projected: boolean;
}

export interface ForecastResult {
  municipalityId: string;
  municipality: string;
  scope: string;
  scopeName: string;
  history: ForecastPoint[];
  projection: ForecastPoint[];
  slopePerYear: number;
  r2: number;
  residualSd: number;
  current: number;
  projected2028: number;
  peerMedianNow: number;
  peerMedian2028: number;
  crossYear: number;
  verdict: string;
  message: string;
  method: string;
}

export interface FundRow {
  municipalityId: string;
  municipality: string;
  popTier: string;
  population: number;
  scheme: string;
  sector: string;
  sectorName: string;
  releasedCrore: number;
  utilisedCrore: number;
  utilisationPct: number;
  spendPerCapita: number;
  scoreStart: number;
  scoreEnd: number;
  scoreDelta: number;
  pointsPerCrorePerLakh: number;
  efficiencyIndex: number;
  classification: string;
  recommendation: string;
}

export interface Submission {
  id: string;
  municipalityId: string;
  year: number;
  sector: string;
  submittedAt: string;
  payloadJson: string;
  payloadHash: string;
  signature: string;
  publicKey: string;
  algorithm: string;
  pqcReady: string;
  verified: boolean;
}

export interface VerifyResult {
  submissionId: string;
  municipality: string;
  sector: string;
  year: number;
  algorithm: string;
  pqcReady: string;
  publicKey: string;
  storedHash: string;
  computedHash: string;
  hashMatches: boolean;
  signatureValid: boolean;
  tampered: boolean;
  verdict: string;
  explanation: string;
  payloadUsed: string;
}

export interface CopilotAnswer {
  query: string;
  intent: string;
  engine: string;
  headline: string;
  body: string[];
  citations?: {
    label: string;
    source: string;
    indicator?: string;
    year?: number;
    provenance?: string;
  }[];
  data?: unknown;
  followUps?: string[];
  llmNarrated: boolean;
}

export interface Overview {
  year: number;
  state: string;
  ulbCount: number;
  stateMedian: number;
  leader: LeaderboardRow;
  lowest: LeaderboardRow;
  leaderboard: LeaderboardRow[];
  sectors: {
    code: string;
    name: string;
    color: string;
    weight: number;
    stateMedian: number;
    prevMedian: number;
  }[];
  cohorts: {
    popTier: string;
    size: number;
    mean: number;
    leader: string;
    lowest: string;
  }[];
  anomalies: {
    total: number;
    high: number;
    medium: number;
    low: number;
    byType: Record<string, number>;
    affectedUlbs: number;
    screenedSeries: number;
  };
  earlyWarnings: number;
  topWarnings: ForecastResult[];
  integrity: {
    totalSubmissions: number;
    signedShare: number;
    algorithm: string;
    pqcReady: string;
    registeredKeys: number;
  };
  dataQuality: {
    observations: number;
    published: number;
    total: number;
    publishedShare: number;
    cycle: DataQuality;
    window: DataQuality;
  };
}

/* ---------------- fetch helpers ---------------- */

export async function apiGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} on ${path}`);
  return (await res.json()) as T;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} on ${path}`);
  return (await res.json()) as T;
}

/** useApi fetches once per changing path and tracks load/error state. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(() => {
    if (!path) return;
    setLoading(true);
    apiGet<T>(path)
      .then((d) => {
        setData(d);
        setError(null);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [path]);

  useEffect(reload, [reload]);
  return { data, error, loading, reload };
}
