"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  EyeOff,
  FileText,
  KeyRound,
  ShieldAlert,
  SlidersHorizontal,
} from "lucide-react";
import {
  API_BASE,
  useApi,
  type AnomalyFlag,
  type Assessment,
  type ForecastResult,
  type FundRow,
  type Municipality,
} from "@/lib/api";
import {
  Badge,
  Card,
  ErrorBox,
  Loading,
  Meter,
  ProvenanceBadge,
  ScoreDial,
  Stat,
  Td,
  Th,
} from "@/components/ui";
import { ForecastChart, GapBars, SectorBars, TrendChart } from "@/components/charts";
import {
  classificationMeta,
  delta,
  inr,
  population,
  scoreColor,
  severityTone,
  verdictMeta,
  withUnit,
} from "@/lib/format";

interface Detail {
  assessment: Assessment;
  forecast: ForecastResult;
  anomalies: AnomalyFlag[] | null;
  funds: FundRow[];
  signingKey: string;
}

interface Trends {
  municipality: Municipality;
  series: Record<string, number>[];
  sectors: { code: string; name: string; color: string }[];
}

export default function UlbPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading } = useApi<Detail>(`/municipalities/${id}`);
  const { data: trends } = useApi<Trends>(`/trends/${id}`);
  const [openSector, setOpenSector] = useState<string | null>(null);
  const [activeLines, setActiveLines] = useState<string[]>([]);

  if (error) return <ErrorBox message={error} />;
  if (loading || !data) return <Loading label="Building scorecard" />;

  const a = data.assessment;
  const m = a.municipality;
  const flags = data.anomalies ?? [];
  const verdict = verdictMeta[data.forecast.verdict] ?? verdictMeta.on_track;

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard"
        className="inline-flex items-center gap-2 text-xs text-dim-2 transition hover:text-brand-3"
      >
        <ArrowLeft size={13} /> All ULBs
      </Link>

      <div className="fade-up flex flex-wrap items-start justify-between gap-5">
        <div>
          <h1 className="display text-3xl text-bright sm:text-[34px]">{m.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-dim-2">
            <span>{m.ulbType}</span>
            <span>·</span>
            <span>{m.district} district</span>
            <span>·</span>
            <span>{population(m.population)} residents</span>
            <span>·</span>
            <span>{m.terrain}</span>
            <Badge>{m.popTier}</Badge>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`${API_BASE}/report/${m.id}/html`}
            target="_blank"
            rel="noreferrer"
            className="btn btn-accent"
          >
            <FileText size={15} /> Generate policy brief
          </a>
          <Link href={`/plan?ulb=${m.id}`} className="btn btn-line">
            <SlidersHorizontal size={15} /> Plan improvements
          </Link>
          <Link href={`/compare?ids=${m.id}`} className="btn btn-line">
            Compare with peers
          </Link>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_1.4fr]">
        <Card title="Composite score">
          <ScoreDial score={a.composite} low={a.ciLow} high={a.ciHigh} />
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Stat label="Cohort rank" value={`${a.cohortRank}/${a.cohortSize}`} sub={a.cohort.popTier} />
            <Stat label="State rank" value={`${a.stateRank}/${a.stateTotal}`} sub="all benchmarked ULBs" />
            <Stat label="Peer index" value={a.peerScore.toFixed(0)} sub="cohort mean 50, SD 15" />
            <Stat
              label="Confidence"
              value={a.confidence}
              sub={`${a.dataQuality.corroborated}/${a.dataQuality.total} inputs corroborated · ${a.dataQuality.selfReported} self-reported`}
              tone={a.confidence === "High" ? "text-emerald-700" : a.confidence === "Medium" ? "text-amber-700" : "text-rose-600"}
            />
          </div>
          <p className="mt-4 rounded-xl border border-line bg-panel p-3 text-xs leading-relaxed text-dim-2">
            {a.cohort.rationale} Cohort: {a.cohort.members.join(", ")}.
          </p>
          {a.scopeExclusions && a.scopeExclusions.length > 0 && (
            <p className="mt-2 text-xs leading-relaxed text-amber-700/80">
              Scope normalisation: {a.scopeExclusions.join("; ")}. Weights were
              renormalised over the services this ULB actually operates.
            </p>
          )}
        </Card>

        <Card
          title="Where the points are lost"
          subtitle="Points forgone = (100 − indicator score) × indicator weight × sector weight. This is the whole score, decomposed."
        >
          <GapBars gaps={a.topGaps} />
          <div className="mt-4 flex flex-wrap gap-2">
            {[...a.sectors]
              .sort((x, y) => y.gapSharePct - x.gapSharePct)
              .map((s) => (
                <span
                  key={s.code}
                  className="flex items-center gap-2 rounded-xl border border-line bg-panel px-2.5 py-1 text-[10px] text-dim"
                >
                  <span className="h-2 w-2 flex-none" style={{ background: s.color }} />
                  {s.name} {s.gapSharePct.toFixed(0)}% of gap
                </span>
              ))}
          </div>
        </Card>
      </div>

      {a.maskedProblems && a.maskedProblems.length > 0 && (
        <Card
          title="Problems the composite is masking"
          subtitle="Above-median overall, bottom-quartile here. A headline rank would hide these."
        >
          <div className="grid gap-3 md:grid-cols-3">
            {a.maskedProblems.map((p) => (
              <div key={p.code} className="border border-amber-400/25 bg-amber-400/5 p-3">
                <div className="flex items-start gap-2">
                  <EyeOff size={15} className="mt-0.5 shrink-0 text-amber-700" />
                  <div>
                    <p className="text-sm font-semibold text-bright">{p.name}</p>
                    <p className="mt-1 text-xs text-dim-2">
                      {withUnit(p.rawValue, p.unit)} · score {p.score} ·{" "}
                      {p.cohortPercentile.toFixed(0)}th cohort percentile
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Sector scorecard" subtitle="Score against the cohort median for each vertical.">
          <SectorBars sectors={a.sectors} />
        </Card>

        <Card
          title="Trajectory"
          subtitle="Composite against the state median. Toggle sectors to see what is driving the movement."
          right={
            <div className="flex flex-wrap gap-1">
              {a.sectors.map((s) => {
                const on = activeLines.includes(s.code);
                return (
                  <button
                    key={s.code}
                    onClick={() =>
                      setActiveLines((prev) =>
                        prev.includes(s.code) ? prev.filter((c) => c !== s.code) : [...prev, s.code],
                      )
                    }
                    className={`border px-2 py-1 text-[9px] font-bold uppercase tracking-[0.1em] transition ${
                      on ? "border-transparent text-white" : "border-line-2 text-dim-2"
                    }`}
                    style={on ? { background: s.color } : undefined}
                  >
                    {s.name.split(" ")[0]}
                  </button>
                );
              })}
            </div>
          }
        >
          {trends ? (
            <TrendChart series={trends.series} sectors={trends.sectors} active={activeLines} />
          ) : (
            <Loading label="Loading series" />
          )}
        </Card>
      </div>

      <Card
        title="Forecast"
        subtitle={data.forecast.method}
        right={<Badge tone={verdict.tone}>{verdict.label}</Badge>}
      >
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <ForecastChart fc={data.forecast} />
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-text">{data.forecast.message}</p>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Trend" value={`${delta(data.forecast.slopePerYear)}/yr`} sub={`fit R² ${data.forecast.r2}`} />
              <Stat label="Projected 2028" value={data.forecast.projected2028.toFixed(1)} sub={`peer median ${data.forecast.peerMedian2028}`} />
            </div>
            {data.forecast.crossYear > 0 && (
              <p className="rounded-xl border border-brand/30 bg-brand/5 p-3 text-xs text-brand-3">
                Crossing point: {data.forecast.crossYear}. Intervening before this
                cycle is materially cheaper than recovering afterwards.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card
        title="Indicator detail"
        subtitle="Every number behind the score, with its source and provenance. Click a sector to expand."
      >
        <div className="space-y-2">
          {a.sectors.map((s) => {
            const open = openSector === s.code;
            return (
              <div key={s.code} className="rounded-xl border border-line bg-panel">
                <button
                  onClick={() => setOpenSector(open ? null : s.code)}
                  className="flex w-full items-center gap-4 px-4 py-3 text-left"
                >
                  <span className="h-2.5 w-2.5 flex-none" style={{ background: s.color }} />
                  <span className="flex-1 text-sm font-semibold text-bright">{s.name}</span>
                  <span className="hidden text-xs text-dim-2 sm:block">
                    weight {Math.round(s.weight * 100)}% · cohort #{s.cohortRank}/{s.cohortSize}
                  </span>
                  <span className="w-28">
                    <Meter value={s.score} median={s.cohortMedian} color={s.color} />
                  </span>
                  <span className="w-14 text-right font-bold" style={{ color: scoreColor(s.score) }}>
                    {s.score.toFixed(1)}
                  </span>
                </button>
                {open && (
                  <div className="overflow-x-auto border-t border-line px-4 pb-4 pt-2">
                    <table className="w-full text-sm">
                      <thead>
                        <tr>
                          <Th>Indicator</Th>
                          <Th className="text-right">Value</Th>
                          <Th className="text-right">Cohort median</Th>
                          <Th className="text-right">Score</Th>
                          <Th className="text-right">Weight</Th>
                          <Th className="text-right">Gap share</Th>
                          <Th>Provenance</Th>
                        </tr>
                      </thead>
                      <tbody>
                        {s.indicators.map((i) => (
                          <tr key={i.code}>
                            <Td>
                              <p className="text-bright">{i.name}</p>
                              <p className="text-[11px] text-dim-2">
                                {i.source} · target {withUnit(i.targetRef, i.unit)} ·{" "}
                                {i.direction === "lower_better" ? "lower is better" : "higher is better"}
                              </p>
                              {i.proxySource && (
                                <p className="mt-0.5 text-[11px] text-sky-700/80">{i.proxySource}</p>
                              )}
                            </Td>
                            <Td className="text-right font-semibold text-bright">
                              {withUnit(i.rawValue, i.unit)}
                              <span className={`ml-1 text-[10px] ${i.yoyDelta >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                                {delta(i.yoyDelta)}
                              </span>
                            </Td>
                            <Td className="text-right text-dim-2">{withUnit(i.cohortMedianRaw, i.unit)}</Td>
                            <Td className="text-right font-bold" >
                              <span style={{ color: scoreColor(i.score) }}>{i.score.toFixed(1)}</span>
                              <span className="ml-1 text-[10px] text-dim-2">
                                p{i.cohortPercentile.toFixed(0)}
                              </span>
                            </Td>
                            <Td className="text-right text-dim-2">{Math.round(i.weight * 100)}%</Td>
                            <Td className="text-right text-dim">{i.gapSharePct.toFixed(1)}%</Td>
                            <Td>
                              <ProvenanceBadge p={i.provenance} />
                            </Td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {s.excludedReason && s.excludedReason.length > 0 && (
                      <p className="mt-3 text-xs text-amber-700/80">
                        Excluded from scoring: {s.excludedReason.join("; ")}.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card
          title="Data integrity"
          subtitle={`${flags.length} flag${flags.length === 1 ? "" : "s"} raised on this ULB's submissions.`}
          right={
            <span className="flex items-center gap-1 font-mono text-[10px] text-dim-2">
              <KeyRound size={11} /> {data.signingKey.slice(0, 16)}…
            </span>
          }
        >
          {flags.length === 0 ? (
            <p className="text-sm text-dim-2">
              No anomalies detected. Every submission verified against the ULB&apos;s registered signing key.
            </p>
          ) : (
            <ul className="space-y-3">
              {flags.map((f, idx) => (
                <li key={idx} className="rounded-xl border border-line bg-panel p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={severityTone[f.severity]}>
                      <ShieldAlert size={11} /> {f.severity}
                    </Badge>
                    <span className="text-sm font-semibold text-bright">{f.indicator}</span>
                    <span className="text-xs text-dim-2">{f.year}</span>
                    <Badge>{f.type.replace(/_/g, " ")}</Badge>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-dim">{f.rationale}</p>
                  <p className="mt-1 text-xs font-semibold text-brand-3">{f.action}</p>
                </li>
              ))}
            </ul>
          )}
          <Link href="/integrity" className="mt-4 inline-block text-xs font-semibold text-brand-3 hover:underline">
            Verify signatures for this ULB
          </Link>
        </Card>

        <Card
          title="Scheme money against outcomes"
          subtitle="Points gained per rupee utilised, ranked inside each scheme."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <Th>Scheme</Th>
                  <Th className="text-right">Released</Th>
                  <Th className="text-right">Utilised</Th>
                  <Th className="text-right">Outcome</Th>
                  <Th>Reading</Th>
                </tr>
              </thead>
              <tbody>
                {data.funds.map((f) => {
                  const meta = classificationMeta[f.classification] ?? classificationMeta.balanced;
                  return (
                    <tr key={f.scheme}>
                      <Td>
                        <p className="font-semibold text-bright">{f.scheme}</p>
                        <p className="text-[11px] text-dim-2">{f.sectorName}</p>
                      </Td>
                      <Td className="text-right text-dim">{inr(f.releasedCrore)}</Td>
                      <Td className="text-right text-dim">
                        {f.utilisationPct.toFixed(0)}%
                        <p className="text-[10px] text-dim-2">₹{f.spendPerCapita}/person</p>
                      </Td>
                      <Td className={`text-right font-semibold ${f.scoreDelta >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                        {delta(f.scoreDelta)}
                      </Td>
                      <Td>
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <Card title="Strengths worth protecting">
        <div className="grid gap-3 md:grid-cols-4">
          {a.topStrengths.map((s) => (
            <div
              key={s.code}
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"
            >
              <p className="text-sm font-semibold text-bright">{s.name}</p>
              <p className="mt-1 text-xs text-dim-2">
                {withUnit(s.rawValue, s.unit)} · score {s.score} · {s.cohortPercentile.toFixed(0)}th percentile
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
