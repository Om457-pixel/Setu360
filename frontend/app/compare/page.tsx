"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import {
  apiPost,
  useApi,
  type Assessment,
  type Municipality,
} from "@/lib/api";
import {
  Badge,
  Card,
  ErrorBox,
  Loading,
  Meter,
  PageHead,
  Td,
  Th,
} from "@/components/ui";
import { SectorRadar } from "@/components/charts";
import { population, scoreColor } from "@/lib/format";

interface CompareResponse {
  year: number;
  assessments: Assessment[];
  sectorSpread: {
    sector: string;
    sectorName: string;
    color: string;
    leader: string;
    leaderScore: number;
    laggard: string;
    laggardScore: number;
    spread: number;
  }[];
}

const palette = [
  "#1d6ff2",
  "#f59e0b",
  "#a855f7",
  "#0891b2",
  "#dc2626",
  "#65a30d",
  "#ea580c",
  "#e879f9",
  "#0f766e",
  "#7c3aed",
];

/** The /compare endpoint accepts 2 to 10 ULBs. */
const MAX_COMPARE = 10;

/** useSearchParams needs a Suspense boundary during prerender. */
export default function ComparePage() {
  return (
    <Suspense fallback={<Loading label="Loading comparison" />}>
      <CompareView />
    </Suspense>
  );
}

function CompareView() {
  const params = useSearchParams();
  const { data: list, error } = useApi<{ municipality: Municipality; composite: number }[]>(
 "/municipalities",
  );
  const [selected, setSelected] = useState<string[]>([]);
  const [result, setResult] = useState<CompareResponse | null>(null);
  const [busy, setBusy] = useState(false);

  // Seed the selection from ?ids= and top it up with sensible defaults.
  useEffect(() => {
    if (!list || selected.length) return;
    const seeded = (params.get("ids") ?? "").split(",").filter(Boolean);
    const defaults = ["mh-kmc-kolhapur", "mh-lmc-latur", "mh-nmmc"];
    const merged = Array.from(new Set([...seeded, ...defaults])).slice(0, 4);
    setSelected(merged);
  }, [list, params, selected.length]);

  useEffect(() => {
    if (selected.length < 2) {
      setResult(null);
      return;
    }
    setBusy(true);
    apiPost<CompareResponse>("/compare", { ids: selected })
      .then(setResult)
      .catch(() => setResult(null))
      .finally(() => setBusy(false));
  }, [selected]);

  const entries = useMemo(
    () =>
      (result?.assessments ?? []).map((a, i) => ({
        name: a.municipality.shortName,
        color: palette[i % palette.length],
        scores: Object.fromEntries(a.sectors.map((s) => [s.code, s.score])),
      })),
    [result],
  );

  const sectors = useMemo(
    () => result?.assessments[0]?.sectors.map((s) => ({ code: s.code, name: s.name })) ?? [],
    [result],
  );

  if (error) return <ErrorBox message={error} />;
  if (!list) return <Loading label="Loading ULBs" />;

  const toggle = (id: string) =>
    setSelected((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= MAX_COMPARE
          ? prev
          : [...prev, id],
    );

  return (
    <div className="space-y-6">
      <PageHead
        title="Comparative analytics"
        lede="Pick 2 to 10 ULBs. When they sit in different population tiers the raw scores are not directly comparable, so the peer index is shown alongside every composite."
      />

      <Card
        title="Select urban local bodies"
        subtitle={`${selected.length} of ${MAX_COMPARE} selected${
          selected.length >= MAX_COMPARE ? " — deselect one to swap" : ""
        }`}
      >
        <div className="flex flex-wrap gap-2">
          {list.map(({ municipality: m, composite }) => {
            const on = selected.includes(m.id);
            return (
              <button
                key={m.id}
                onClick={() => toggle(m.id)}
                className={`border px-3 py-1.5 text-xs transition ${
                  on
                    ? "border-brand-2/50 bg-brand-2/10 font-semibold text-brand-3"
                    : "border-line-2 bg-panel-2 text-dim hover:bg-panel"
                }`}
              >
                {m.shortName}
                <span className="ml-2 text-[10px] text-dim-2">{composite.toFixed(1)}</span>
              </button>
            );
          })}
        </div>
      </Card>

      {busy && <Loading label="Comparing" />}

      {result && (
        <>
          <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
            <Card title="Sector profile" subtitle="Five verticals, one shape per ULB.">
              <SectorRadar sectors={sectors} entries={entries} />
            </Card>

            <Card title="Head to head" subtitle={`Scores for ${result.year}.`}>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr>
                      <Th>ULB</Th>
                      <Th>Tier</Th>
                      <Th className="text-right">Composite</Th>
                      <Th>Distribution</Th>
                      <Th className="text-right">Peer index</Th>
                      <Th className="text-right">Cohort</Th>
                      <Th className="text-right">₹/resident</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.assessments.map((a, i) => (
                      <tr key={a.municipality.id}>
                        <Td>
                          <Link
                            href={`/ulb/${a.municipality.id}`}
                            className="font-semibold text-bright hover:text-brand-3"
                          >
                            <span style={{ color: palette[i % palette.length] }}>● </span>
                            {a.municipality.shortName}
                          </Link>
                          <p className="text-[11px] text-dim-2">
                            {population(a.municipality.population)}
                          </p>
                        </Td>
                        <Td>
                          <Badge>{a.municipality.popTier}</Badge>
                        </Td>
                        <Td className="text-right font-bold">
                          <span style={{ color: scoreColor(a.composite) }}>
                            {a.composite.toFixed(1)}
                          </span>
                          <span className="ml-1 text-[10px] text-dim-2">±{a.uncertainty}</span>
                        </Td>
                        <Td className="w-32">
                          <Meter value={a.composite} />
                        </Td>
                        <Td className="text-right text-dim">{a.peerScore.toFixed(0)}</Td>
                        <Td className="text-right text-dim-2">
                          #{a.cohortRank}/{a.cohortSize}
                        </Td>
                        <Td className="text-right text-dim-2">
                          {Math.round((a.municipality.budgetCrore * 1e7) / a.municipality.population)}
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card
            title="Strengths and gaps across the set"
            subtitle="Where the widest performance spread sits — these are the transferable lessons."
          >
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {result.sectorSpread.map((s) => (
                <div key={s.sector} className="rounded-xl border border-line bg-panel p-3">
                  <p className="text-xs font-semibold text-text">{s.sectorName}</p>
                  <p className="mt-2 text-lg font-bold" style={{ color: s.color }}>
                    {s.spread.toFixed(1)}
                  </p>
                  <p className="text-[11px] text-dim-2">point spread</p>
                  <p className="mt-2 text-[11px] text-brand-3">
                    {s.leader} {s.leaderScore.toFixed(1)}
                  </p>
                  <p className="text-[11px] text-rose-600">
                    {s.laggard} {s.laggardScore.toFixed(1)}
                  </p>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Top gaps per ULB" subtitle="The single largest contributor to each ULB's score gap.">
            <div className="grid gap-3 md:grid-cols-2">
              {result.assessments.map((a) => {
                const g = a.topGaps[0];
                if (!g) return null;
                return (
                  <div key={a.municipality.id} className="rounded-xl border border-line bg-panel p-3">
                    <p className="text-sm font-semibold text-bright">{a.municipality.shortName}</p>
                    <p className="mt-1 text-xs leading-relaxed text-dim-2">
                      <span className="text-text">{g.name}</span> accounts for{" "}
                      {g.gapSharePct.toFixed(0)}% of the gap — currently{" "}
                      {g.unit === "%" ? `${g.rawValue}%` : `${g.rawValue} ${g.unit}`} against a
                      target of {g.unit === "%" ? `${g.targetRef}%` : `${g.targetRef} ${g.unit}`}.
                    </p>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
