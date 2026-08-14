"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useApi, type FundRow } from "@/lib/api";
import {
  Badge,
  Card,
  ErrorBox,
  Loading,
  PageHead,
  Stat,
  Td,
  Th,
} from "@/components/ui";
import { FundsScatter } from "@/components/charts";
import { classificationMeta, delta, inr } from "@/lib/format";

interface FundsAnalysis {
  fromYear: number;
  toYear: number;
  rows: FundRow[];
  bySector: {
    sector: string;
    sectorName: string;
    pearson: number;
    n: number;
    reading: string;
    medianSpendPerCapita: number;
    medianScoreDelta: number;
  }[];
  bestPractice: FundRow[];
  spendWithoutOutcome: FundRow[];
  underspending: FundRow[];
  method: string;
}

export default function FundsPage() {
  const { data, error, loading } = useApi<FundsAnalysis>("/funds");
  const [scheme, setScheme] = useState("");

  const schemes = useMemo(
    () => Array.from(new Set((data?.rows ?? []).map((r) => r.scheme))).sort(),
    [data],
  );

  const rows = useMemo(() => {
    const all = data?.rows ?? [];
    const filtered = scheme ? all.filter((r) => r.scheme === scheme) : all;
    return [...filtered].sort((a, b) => b.efficiencyIndex - a.efficiencyIndex);
  }, [data, scheme]);

  if (error) return <ErrorBox message={error} />;
  if (loading || !data) return <Loading label="Correlating spend with outcomes" />;

  const totalReleased = data.rows.reduce((s, r) => s + r.releasedCrore, 0);
  const totalUtilised = data.rows.reduce((s, r) => s + r.utilisedCrore, 0);

  return (
    <div className="space-y-6">
      <PageHead
        title="Fund to outcome"
        lede={`Scheme money overlaid on actual indicator movement, ${data.fromYear}–${data.toYear}. The useful question is not who spent the most, but who converted spending into measured improvement.`}
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Released" value={inr(totalReleased)} sub="across five schemes" />
        <Stat
          label="Utilised"
          value={inr(totalUtilised)}
          sub={`${((100 * totalUtilised) / totalReleased).toFixed(0)}% of releases`}
        />
        <Stat
          label="Best practice"
          value={data.bestPractice.length}
          sub="high conversion, worth replicating"
          tone="text-brand-3"
        />
        <Stat
          label="Spend without outcome"
          value={data.spendWithoutOutcome.length}
          sub="audit candidates"
          tone="text-brand-3"
        />
      </div>

      <Card
        title="Spend against outcome movement"
        subtitle={data.method}
        right={
          <select
            value={scheme}
            onChange={(e) => setScheme(e.target.value)}
            className="field"
            aria-label="Filter by scheme"
          >
            <option value="">All schemes</option>
            {schemes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        }
      >
        <FundsScatter rows={rows} />
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card
          title="Correlation by sector"
          subtitle="Pearson r between per-capita utilisation and score movement across ULBs."
        >
          <ul className="space-y-3">
            {data.bySector.map((s) => (
              <li key={s.sector} className="rounded-xl border border-line bg-panel p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-bright">{s.sectorName}</p>
                  <Badge
                    tone={
                      s.pearson >= 0.5
                        ? "text-emerald-700 border-teal-700/35 bg-teal-600/10"
                        : s.pearson >= 0.15
                          ? "text-amber-700 border-yellow-700/40 bg-yellow-500/15"
                          : "text-brand-3 border-brand/40 bg-brand/10"
                    }
                  >
                    r = {s.pearson.toFixed(2)}
                  </Badge>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-dim-2">{s.reading}</p>
                <p className="mt-1 text-[11px] text-dim-3">
                  Median ₹{s.medianSpendPerCapita}/resident → {delta(s.medianScoreDelta)} points,
                  n = {s.n}
                </p>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Replicate and audit" subtitle="The two lists a state secretary actually needs.">
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-emerald-700">
                Replicate this delivery model
              </p>
              <ul className="space-y-2">
                {data.bestPractice.map((r, i) => (
                  <li
                    key={i}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"
                  >
                    <Link
                      href={`/ulb/${r.municipalityId}`}
                      className="text-sm font-semibold text-bright hover:text-brand-3"
                    >
                      {r.municipality} · {r.scheme}
                    </Link>
                    <p className="mt-1 text-xs leading-relaxed text-dim-2">{r.recommendation}</p>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-brand-3">
                Commission an outcome audit
              </p>
              <ul className="space-y-2">
                {data.spendWithoutOutcome.map((r, i) => (
                  <li key={i} className="rounded-xl border border-brand/25 bg-brand/5 p-3">
                    <Link
                      href={`/ulb/${r.municipalityId}`}
                      className="text-sm font-semibold text-bright hover:text-brand-3"
                    >
                      {r.municipality} · {r.scheme}
                    </Link>
                    <p className="mt-1 text-xs leading-relaxed text-dim-2">{r.recommendation}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      </div>

      <Card title="All scheme allocations" subtitle={`${rows.length} ULB / scheme pairs, best conversion first.`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <Th>ULB</Th>
                <Th>Scheme</Th>
                <Th className="text-right">Released</Th>
                <Th className="text-right">Utilised</Th>
                <Th className="text-right">₹/resident</Th>
                <Th className="text-right">Outcome</Th>
                <Th className="text-right">Efficiency</Th>
                <Th>Reading</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => {
                const meta = classificationMeta[r.classification] ?? classificationMeta.balanced;
                return (
                  <tr key={i} className="hover:bg-panel">
                    <Td>
                      <Link
                        href={`/ulb/${r.municipalityId}`}
                        className="font-semibold text-bright hover:text-brand-3"
                      >
                        {r.municipality}
                      </Link>
                      <p className="text-[11px] text-dim-2">{r.popTier}</p>
                    </Td>
                    <Td className="text-dim">{r.scheme}</Td>
                    <Td className="text-right text-dim">{inr(r.releasedCrore)}</Td>
                    <Td className="text-right text-dim">{r.utilisationPct.toFixed(0)}%</Td>
                    <Td className="text-right text-dim-2">₹{r.spendPerCapita}</Td>
                    <Td className={`text-right font-semibold ${r.scoreDelta >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                      {delta(r.scoreDelta)}
                    </Td>
                    <Td className="text-right text-dim">{r.efficiencyIndex.toFixed(0)}</Td>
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
  );
}
