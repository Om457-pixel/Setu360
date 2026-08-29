"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  HardDrive,
  Landmark,
  RefreshCw,
  Radio,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import { API_BASE, useApi } from "@/lib/api";
import { Badge, Card, ErrorBox, Loading, PageHead, Stat, Td, Th } from "@/components/ui";

/* ---------------- types ---------------- */

interface GovRecord {
  municipalityId: string;
  dataset: string;
  year: number;
  metric: string;
  value: number;
  unit: string;
  source: string;
  sourceUrl: string;
}

interface Coverage {
  records: number;
  datasets: string[];
  ulbsCovered: number;
  ulbsTotal: number;
  coveragePct: number;
  sources: string[];
  uncoveredUlbs: string[];
}

interface GovDataResponse {
  coverage: Coverage;
  records: GovRecord[];
}

interface CrossCheckRow {
  municipalityId: string;
  shortName: string;
  officialRank: number;
  officialRelativeRank: number;
  internalSanitationScore: number;
  internalRelativeRank: number;
  rankDelta: number;
  verdict: string;
  source: string;
  sourceUrl: string;
}

interface RankDataset {
  key: string;
  label: string;
  ulbs: number;
  latestYear: number;
  rankable: boolean;
}

interface CrossCheckResponse {
  year: number;
  sector: string;
  sectorName: string;
  dataset: string;
  datasetLabel: string;
  sectorSpecific: boolean;
  comparable: number;
  misaligned: number;
  rankCorrelation: number;
  rows: CrossCheckRow[];
  available: RankDataset[];
  method: string;
  caveat: string;
  summary?: string;
}

const SECTORS = [
  { code: "sanitation", name: "Sanitation & Waste" },
  { code: "healthcare", name: "Healthcare Access" },
  { code: "education", name: "Education" },
  { code: "infrastructure", name: "Urban Infrastructure (water)" },
  { code: "governance", name: "Governance & Finance" },
];

interface ConnectorStatus {
  connector: {
    configured: boolean;
    defaultResource: string;
    keyFingerprint: string;
    cacheEntries: number;
    cacheTtlMinutes: number;
    endpoint: string;
  };
  embeddedFallback: { available: boolean; records: number; coverage: Coverage };
  note: string;
}

interface ProbeResponse {
  probe: {
    state: "online" | "offline" | "unauthorised" | "upstream_error";
    reachable: boolean;
    configured: boolean;
    detail: string;
    latencyMs: number;
    checkedAt: string;
    host: string;
  };
  storedData: {
    records: number;
    origin: string;
    isLive: boolean;
  };
}

interface LiveFetch {
  live: boolean;
  cached?: boolean;
  degraded?: string;
  reason?: string;
  source: string;
  probe?: ProbeResponse["probe"];
  result?: {
    resourceId: string;
    upstreamUrl: string;
    title: string;
    source: string;
    total: number;
    count: number;
    fields: { id: string; name: string; type: string }[];
    records: Record<string, unknown>[];
    fetchedAt: string;
  };
}

/* ---------------- helpers ---------------- */

const verdictTone: Record<string, string> = {
  aligned: "text-emerald-700 border-emerald-200 bg-emerald-50",
  filed_data_flatters: "text-rose-700 border-rose-200 bg-rose-50",
  filed_data_understates: "text-amber-700 border-amber-200 bg-amber-50",
};

function fmtValue(v: number, unit: string) {
  const n = unit === "persons" ? v.toLocaleString("en-IN") : String(v);
  if (unit === "rank") return `#${n}`;
  if (unit === "persons" || unit === "points") return n;
  return `${n} ${unit}`;
}

function datasetLabel(d: string) {
  return d.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

/* ---------------- page ---------------- */

export default function GovDataPage() {
  const [sector, setSector] = useState("sanitation");
  const [dataset, setDataset] = useState("");

  const { data: gov, error } = useApi<GovDataResponse>("/govdata");
  const { data: cross } = useApi<CrossCheckResponse>(
    `/govdata/cross-check?sector=${sector}${dataset ? `&dataset=${dataset}` : ""}`,
  );
  const { data: status, reload: reloadStatus } = useApi<ConnectorStatus>("/govapi/status");

  const [live, setLive] = useState<LiveFetch | null>(null);
  const [busy, setBusy] = useState(false);
  const [probe, setProbe] = useState<ProbeResponse["probe"] | null>(null);
  const [probing, setProbing] = useState(false);
  const [browserOnline, setBrowserOnline] = useState(true);

  // Browser-level signal: instant, but only says whether this machine thinks it
  // has a network. The server probe is authoritative.
  useEffect(() => {
    setBrowserOnline(navigator.onLine);
    const on = () => setBrowserOnline(true);
    const off = () => setBrowserOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const runProbe = useCallback(async () => {
    setProbing(true);

    // If the OS already knows there is no network, skip the round trip and the
    // 6s DNS timeout behind it. Verdict is identical, arrives immediately.
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setProbe({
        state: "offline",
        reachable: false,
        configured: false,
        detail: "This device has no network connection, so api.data.gov.in cannot be reached.",
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
        host: "api.data.gov.in",
      });
      setProbing(false);
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/govapi/probe`, { cache: "no-store" });
      const body = (await res.json()) as ProbeResponse;
      setProbe(body.probe);
    } catch {
      setProbe({
        state: "offline",
        reachable: false,
        configured: false,
        detail: "Could not reach the Setu360 API to run the check.",
        latencyMs: 0,
        checkedAt: new Date().toISOString(),
        host: "api.data.gov.in",
      });
    } finally {
      setProbing(false);
    }
  }, []);

  // Probe on load and every 30s, so the panel tracks the network rather than
  // showing a stale verdict.
  useEffect(() => {
    runProbe();
    const t = setInterval(runProbe, 30000);
    return () => clearInterval(t);
  }, [runProbe]);

  const callLive = async () => {
    setBusy(true);
    try {
      // No fallback: a failed live call must surface as a failure.
      const res = await fetch(`${API_BASE}/govapi/fetch?limit=10`, { cache: "no-store" });
      setLive((await res.json()) as LiveFetch);
      reloadStatus();
      runProbe();
    } catch (e) {
      setLive({
        live: false,
        degraded: "unreachable",
        reason: e instanceof Error ? e.message : "request failed",
        source: "none",
      });
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorBox message={error} />;
  if (!gov) return <Loading label="Loading official government data" />;

  const c = gov.coverage;
  const configured = status?.connector.configured ?? false;

  return (
    <div className="space-y-6">
      <PageHead
        index="Official sources"
        title="Government data"
        lede="Two different things live on this page. The records below are a stored offline copy, transcribed from published government sources and compiled into the backend, so they work without a network. The live connector is separate and needs internet."
      />

      {/* ---- connectivity: the honest state of the network ---- */}
      <div
        className={`flex flex-wrap items-center gap-3 border px-4 py-3 ${
          probe?.state === "online"
            ? "border-emerald-200 bg-emerald-50"
            : probe?.reachable
              ? "border-amber-200 bg-amber-50"
              : "border-rose-200 bg-rose-50"
        }`}
      >
        {probe?.state === "online" ? (
          <Wifi size={17} className="flex-none text-emerald-700" />
        ) : (
          <WifiOff size={17} className="flex-none text-rose-700" />
        )}
        <div className="min-w-0 flex-1">
          <p
            className={`text-[12.5px] font-bold ${
              probe?.state === "online"
                ? "text-emerald-800"
                : probe?.reachable
                  ? "text-amber-900"
                  : "text-rose-800"
            }`}
          >
            {probing && !probe
              ? "Checking connection to api.data.gov.in…"
              : probe?.state === "online"
                ? "Live government API reachable"
                : probe?.state === "unauthorised"
                  ? "Reachable, but not authorised"
                  : probe?.state === "upstream_error"
                    ? "Government server error"
                    : "No internet — live government API unreachable"}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-dim">
            {probe?.detail ?? "Running check…"}
            {!browserOnline && " This device reports it is offline."}
          </p>
        </div>
        <button onClick={runProbe} disabled={probing} className="btn btn-line disabled:opacity-45">
          <RefreshCw size={13} className={probing ? "animate-spin" : ""} />
          Re-check
        </button>
      </div>

      {/* Still deciding whether the government API is reachable. */}
      {probe === null && <Loading label="Checking connection to api.data.gov.in" />}

      {/* Network is down: withhold government figures entirely.
          The stored copy could be rendered here, but presenting it while
          disconnected is what made this page look live when it was not. */}
      {probe !== null && !probe.reachable && (
        <div className="border border-rose-200 bg-rose-50 px-5 py-8 text-center">
          <WifiOff size={30} className="mx-auto text-rose-600" />
          <p className="mt-3 text-[15px] font-bold text-rose-800">
            Government data unavailable — no internet connection
          </p>
          <p className="mx-auto mt-2 max-w-xl text-[12.5px] leading-relaxed text-rose-900/80">
            {probe.detail}
          </p>
          <p className="mx-auto mt-3 max-w-xl text-[11.5px] leading-relaxed text-rose-900/60">
            This page reports official government figures, so it stays blank
            while <span className="font-mono">api.data.gov.in</span> cannot be
            reached. Reconnect and it repopulates on the next check, within 30
            seconds, or press Re-check.
          </p>
          <button onClick={runProbe} disabled={probing} className="btn btn-accent mt-4 disabled:opacity-45">
            <RefreshCw size={14} className={probing ? "animate-spin" : ""} />
            Retry connection
          </button>
        </div>
      )}

      {/* Reachable: render the figures. */}
      {probe !== null && probe.reachable && (
        <>
      {/* ---- coverage stats ---- */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Official records"
          value={c.records}
          sub={`across ${c.datasets.length} dataset${c.datasets.length === 1 ? "" : "s"}`}
          chip={<Landmark size={19} />}
          chipTone="blue"
        />
        <Stat
          label="ULBs with official data"
          value={`${c.ulbsCovered} / ${c.ulbsTotal}`}
          sub={`${c.coveragePct}% of the pilot`}
          chip={<Database size={19} />}
          chipTone="purple"
          tone="text-brand-3"
        />
        <Stat
          label="Cited sources"
          value={c.sources.length}
          sub="every record links to its origin"
          chip={<ShieldCheck size={19} />}
          chipTone="cyan"
        />
        <Stat
          label="Live connector"
          value={configured ? "Configured" : "Not set"}
          sub={
            configured
              ? `key ${status?.connector.keyFingerprint}`
              : "add DATA_GOV_IN_API_KEY to enable"
          }
          chip={<Radio size={19} />}
          chipTone={configured ? "green" : "amber"}
          tone={configured ? "text-emerald-700" : "text-amber-700"}
        />
      </div>

      {/* ---- live connector ---- */}
      <Card
        title="Live data.gov.in connector"
        subtitle="Calls India's Open Government Data platform directly. If the key is missing or the upstream is unavailable, the embedded source-cited dataset is served instead and the response says so."
        right={
          <button
            onClick={callLive}
            disabled={busy || !configured || !probe?.reachable}
            title={
              !configured
                ? "Set DATA_GOV_IN_API_KEY in backend/.env.local to enable live calls"
                : !probe?.reachable
                  ? "No internet connection"
                  : "Fetch live from data.gov.in"
            }
            className="btn btn-accent disabled:opacity-45"
          >
            <RefreshCw size={14} className={busy ? "animate-spin" : ""} />
            {busy
              ? "Calling…"
              : !configured
                ? "Live API — no key set"
                : !probe?.reachable
                  ? "Live API — offline"
                  : "Call live API"}
          </button>
        }
      >
        <div className="grid gap-3 text-[11.5px] sm:grid-cols-3">
          <div>
            <p className="text-dim-2">Endpoint</p>
            <p className="mt-0.5 break-all font-mono text-dim">{status?.connector.endpoint ?? "—"}</p>
          </div>
          <div>
            <p className="text-dim-2">Default resource</p>
            <p className="mt-0.5 break-all font-mono text-dim">
              {status?.connector.defaultResource || "(not set)"}
            </p>
          </div>
          <div>
            <p className="text-dim-2">Response cache</p>
            <p className="mt-0.5 text-dim">
              {status?.connector.cacheEntries ?? 0} entr
              {(status?.connector.cacheEntries ?? 0) === 1 ? "y" : "ies"}, TTL{" "}
              {status?.connector.cacheTtlMinutes ?? 0} min
            </p>
          </div>
        </div>

        {!configured && (
          <div className="mt-4 flex gap-2.5 border border-amber-200 bg-amber-50 p-3.5">
            <AlertTriangle size={16} className="mt-0.5 flex-none text-amber-700" />
            <div className="text-[11.5px] leading-relaxed">
              <p className="font-semibold text-amber-900">Live calls are not enabled yet</p>
              <p className="mt-1 text-amber-900/80">
                Set <code className="font-mono">DATA_GOV_IN_API_KEY</code> and{" "}
                <code className="font-mono">DATA_GOV_IN_RESOURCE_ID</code> in{" "}
                <code className="font-mono">backend/.env.local</code>, then restart the
                API. Until then this page shows the embedded records below, which are
                real and cited but updated by hand.
              </p>
            </div>
          </div>
        )}

        {live && (
          <div
            className={`mt-4 border p-4 ${
              live.live
                ? "border-teal-700/30 bg-teal-600/[0.07]"
                : "border-amber-200 bg-amber-50"
            }`}
          >
            <p className="flex items-center gap-2 text-sm font-bold">
              {live.live ? (
                <CheckCircle2 size={17} className="text-emerald-700" />
              ) : (
                <AlertTriangle size={17} className="text-amber-700" />
              )}
              <span className={live.live ? "text-emerald-700" : "text-amber-800"}>
                {live.live
                  ? `Live response from data.gov.in${live.cached ? " (cached)" : ""}`
                  : `Served from embedded dataset — ${live.degraded}`}
              </span>
            </p>

            {!live.live && live.reason && (
              <p className="mt-2 text-xs leading-relaxed text-amber-900/80">{live.reason}</p>
            )}

            {live.live && live.result && (
              <>
                <div className="mt-3 grid gap-2 text-[11.5px] sm:grid-cols-2">
                  <p>
                    <span className="text-dim-2">Dataset: </span>
                    <span className="text-text">{live.result.title || "—"}</span>
                  </p>
                  <p>
                    <span className="text-dim-2">Upstream total: </span>
                    <span className="text-text">{live.result.total.toLocaleString("en-IN")}</span>
                  </p>
                  <p className="break-all sm:col-span-2">
                    <span className="text-dim-2">URL: </span>
                    <span className="font-mono text-dim">{live.result.upstreamUrl}</span>
                  </p>
                </div>
                <p className="mt-3 text-[11px] text-dim-2">
                  Returned {live.result.records.length} record
                  {live.result.records.length === 1 ? "" : "s"} with{" "}
                  {live.result.fields.length} field
                  {live.result.fields.length === 1 ? "" : "s"}.
                </p>
                {live.result.records.length > 0 && (
                  <pre className="mt-2 max-h-64 overflow-auto border border-line bg-panel p-3 text-[10.5px] leading-relaxed text-dim">
                    {JSON.stringify(live.result.records.slice(0, 3), null, 2)}
                  </pre>
                )}
              </>
            )}
          </div>
        )}
      </Card>

      {/* ---- cross-check: the reason official data is here at all ---- */}
      {cross && (
        <Card
          title="Official ranking vs filed data"
          subtitle="An independent government index against the score Setu360 computes from indicators the ULB files itself. Where the two orderings disagree, at least one is wrong — which is the point of holding official data alongside filed data."
          right={
            cross.rows.length > 0 ? (
              <div className="flex gap-2">
                <Badge tone="text-brand-3 border-line-2 bg-panel">
                  rank correlation {cross.rankCorrelation}
                </Badge>
                <Badge
                  tone={
                    cross.misaligned === 0
                      ? "text-emerald-700 border-emerald-200 bg-emerald-50"
                      : "text-amber-700 border-amber-200 bg-amber-50"
                  }
                >
                  {cross.misaligned} divergent
                </Badge>
              </div>
            ) : undefined
          }
        >
          {/* sector / index selectors */}
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <div>
              <label
                htmlFor="sector-select"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-widest text-dim-2"
              >
                Sector
              </label>
              <select
                id="sector-select"
                value={sector}
                onChange={(e) => {
                  setSector(e.target.value);
                  setDataset("");
                }}
                className="field"
              >
                {SECTORS.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dataset-select"
                className="mb-1 block text-[11px] font-semibold uppercase tracking-widest text-dim-2"
              >
                Official index
              </label>
              <select
                id="dataset-select"
                value={dataset || cross.dataset}
                onChange={(e) => setDataset(e.target.value)}
                className="field"
              >
                {(cross.available ?? []).map((d) => (
                  <option key={d.key} value={d.key} disabled={!d.rankable}>
                    {d.label} ({d.ulbs} ULB{d.ulbs === 1 ? "" : "s"}
                    {d.rankable ? "" : " — too few"})
                  </option>
                ))}
              </select>
            </div>

            <p className="pb-2 text-[11px] text-dim-2">
              Comparing <span className="font-semibold text-text">{cross.sectorName}</span> against{" "}
              <span className="font-semibold text-text">{cross.datasetLabel}</span>
            </p>
          </div>

          {!cross.sectorSpecific && cross.rows.length > 0 && (
            <div className="mb-4 flex gap-2.5 border border-amber-200 bg-amber-50 p-3">
              <AlertTriangle size={15} className="mt-0.5 flex-none text-amber-700" />
              <p className="text-[11.5px] leading-relaxed text-amber-900/85">
                {cross.datasetLabel} is a <strong>composite</strong> index, not a{" "}
                {cross.sectorName.toLowerCase()} ranking. Treat this pairing as indicative.
                Only Swachh Survekshan measures a single sector directly.
              </p>
            </div>
          )}

          {cross.rows.length === 0 && (
            <p className="border border-line bg-panel px-4 py-6 text-center text-[12.5px] text-dim-2">
              {cross.summary ?? "No official ranks available for this pairing."}
            </p>
          )}
        </Card>
      )}

      {cross && cross.rows.length > 0 && (
        <Card
          title={`${cross.sectorName} — ranked comparison`}
          subtitle={`${cross.datasetLabel} ${cross.year} against Setu360's computed score.`}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <Th>ULB</Th>
                  <Th className="text-right">Official rank</Th>
                  <Th className="text-right">Our {cross.sectorName.toLowerCase()} score</Th>
                  <Th className="text-right">Order shift</Th>
                  <Th>Verdict</Th>
                  <Th>Source</Th>
                </tr>
              </thead>
              <tbody>
                {cross.rows.map((r) => (
                  <tr key={r.municipalityId} className="hover:bg-panel">
                    <Td>
                      <Link
                        href={`/ulb/${r.municipalityId}`}
                        className="font-semibold text-bright hover:text-brand-3"
                      >
                        {r.shortName}
                      </Link>
                    </Td>
                    <Td className="text-right">
                      <span className="font-semibold text-text">#{r.officialRank}</span>
                      <p className="text-[10px] text-dim-3">
                        {r.officialRelativeRank} of {cross.comparable} here
                      </p>
                    </Td>
                    <Td className="text-right">
                      <span className="font-semibold text-text">
                        {r.internalSanitationScore.toFixed(1)}
                      </span>
                      <p className="text-[10px] text-dim-3">
                        ranks {r.internalRelativeRank} of {cross.comparable}
                      </p>
                    </Td>
                    <Td className="text-right">
                      <span
                        className={
                          r.rankDelta === 0
                            ? "text-dim-2"
                            : Math.abs(r.rankDelta) >= 2
                              ? "font-semibold text-rose-600"
                              : "text-amber-700"
                        }
                      >
                        {r.rankDelta > 0 ? "+" : ""}
                        {r.rankDelta}
                      </span>
                    </Td>
                    <Td>
                      <Badge tone={verdictTone[r.verdict] ?? undefined}>
                        {r.verdict.replace(/_/g, " ")}
                      </Badge>
                    </Td>
                    <Td>
                      <a
                        href={r.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-brand-3 hover:underline"
                      >
                        verify <ExternalLink size={11} />
                      </a>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-dim-2">{cross.method}</p>
          <p className="mt-1.5 text-[11px] leading-relaxed text-dim-3">{cross.caveat}</p>
        </Card>
      )}

      {/* ---- the records themselves ---- */}
      <Card
        title="Published records — stored offline copy"
        subtitle="Transcribed by hand from government publications and compiled into the backend binary (backend/internal/data/govdata/official_results.csv via go:embed). This is not a live feed: it works with the network disconnected, and only changes when the file is edited and the API restarted."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="text-dim border-line-2 bg-panel">
              <HardDrive size={11} /> stored locally
            </Badge>
            {c.datasets.map((d) => (
              <Badge key={d}>{datasetLabel(d)}</Badge>
            ))}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <Th>ULB</Th>
                <Th>Dataset</Th>
                <Th className="text-right">Year</Th>
                <Th>Metric</Th>
                <Th className="text-right">Value</Th>
                <Th>Source</Th>
              </tr>
            </thead>
            <tbody>
              {gov.records.map((r, i) => (
                <tr key={`${r.municipalityId}-${r.dataset}-${r.year}-${r.metric}-${i}`} className="hover:bg-panel">
                  <Td>
                    <Link
                      href={`/ulb/${r.municipalityId}`}
                      className="font-mono text-[11px] text-bright hover:text-brand-3"
                    >
                      {r.municipalityId}
                    </Link>
                  </Td>
                  <Td className="text-dim">{datasetLabel(r.dataset)}</Td>
                  <Td className="text-right text-dim-2">{r.year}</Td>
                  <Td className="text-dim">{r.metric.replace(/_/g, " ")}</Td>
                  <Td className="text-right font-semibold text-text">
                    {fmtValue(r.value, r.unit)}
                  </Td>
                  <Td className="max-w-xs">
                    <a
                      href={r.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-start gap-1 text-[11px] leading-snug text-brand-3 hover:underline"
                    >
                      <span className="min-w-0">{r.source}</span>
                      <ExternalLink size={11} className="mt-0.5 flex-none" />
                    </a>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ---- honest gap statement ---- */}
      <Card title="What is not covered">
        <p className="text-[12.5px] leading-relaxed text-dim">
          Official figures exist for {c.ulbsCovered} of {c.ulbsTotal} pilot ULBs
          ({c.coveragePct}%). The remaining {c.uncoveredUlbs.length} carry modelled
          values only, calibrated to published national ranges. Absence of an official
          figure is a gap in public reporting, not evidence of poor performance.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {c.uncoveredUlbs.map((u) => (
            <Badge key={u} tone="text-dim-2 border-line-2 bg-panel">
              {u}
            </Badge>
          ))}
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-dim-3">
          Extending coverage is a data-entry task, not a code change: add rows to{" "}
          <code className="font-mono">backend/internal/data/govdata/official_results.csv</code>{" "}
          with a source URL and they appear here on restart.
        </p>
      </Card>
        </>
      )}
    </div>
  );
}
