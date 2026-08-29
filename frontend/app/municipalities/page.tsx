"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, FileText, Search } from "lucide-react";
import { API_BASE, useApi, type LeaderboardRow, type Overview } from "@/lib/api";
import { Badge, Card, ErrorBox, Loading, Meter, PageHead, Td, Th } from "@/components/ui";
import { delta, population, scoreColor } from "@/lib/format";

export default function MunicipalitiesPage() {
  const { data: ov, error, loading } = useApi<Overview>("/overview");
  const [tier, setTier] = useState("");
  const [sector, setSector] = useState("");
  const [q, setQ] = useState("");
  const [seeded, setSeeded] = useState(false);

  // Dashboard sector tiles and the header search land here with query params.
  useEffect(() => {
    if (seeded || !ov) return;
    const params = new URLSearchParams(window.location.search);
    const requestedSector = params.get("sector");
    const requestedQuery = params.get("q");
    if (requestedSector && ov.sectors.some((s) => s.code === requestedSector)) {
      setSector(requestedSector);
    }
    if (requestedQuery) setQ(requestedQuery);
    setSeeded(true);
  }, [ov, seeded]);

  const lbPath = useMemo(() => {
    const p = new URLSearchParams();
    if (tier) p.set("popTier", tier);
    if (sector) p.set("sector", sector);
    const s = p.toString();
    return `/leaderboard${s ? `?${s}` : ""}`;
  }, [tier, sector]);

  const { data: rows } = useApi<LeaderboardRow[]>(lbPath);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows ?? [];
    return (rows ?? []).filter(
      (r) =>
        r.municipality.name.toLowerCase().includes(needle) ||
        r.municipality.shortName.toLowerCase().includes(needle) ||
        r.municipality.district.toLowerCase().includes(needle),
    );
  }, [rows, q]);

  if (error) return <ErrorBox message={error} />;
  if (loading || !ov) return <Loading label="Loading municipalities" />;

  return (
    <>
      <PageHead
        title="Municipalities"
        lede="Every benchmarked urban local body, with its composite score, peer-normalised index and cohort standing. Open any ULB for the full explainable scorecard."
        action={
          <Link href="/compare" className="btn btn-accent">
            Compare ULBs <ArrowRight size={14} />
          </Link>
        }
      />

      <Card
        title={`${filtered.length} of ${rows?.length ?? 0} municipalities`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            <span className="relative">
              <Search
                size={13}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-dim-3"
              />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name or district"
                aria-label="Search municipalities"
                className="field pl-7"
              />
            </span>
            <select
              value={sector}
              onChange={(e) => setSector(e.target.value)}
              className="field"
              aria-label="Score by sector"
            >
              <option value="">Composite</option>
              {ov.sectors.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={tier}
              onChange={(e) => setTier(e.target.value)}
              className="field"
              aria-label="Filter by population tier"
            >
              <option value="">All tiers</option>
              {ov.cohorts.map((c) => (
                <option key={c.popTier} value={c.popTier}>
                  {c.popTier}
                </option>
              ))}
            </select>
          </div>
        }
      >
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr>
                <Th className="pl-5">#</Th>
                <Th>Municipality</Th>
                <Th>Tier</Th>
                <Th className="text-right">Score</Th>
                <Th>Distribution</Th>
                <Th className="text-right">YoY</Th>
                <Th className="text-right">Peer index</Th>
                <Th className="text-right">Cohort</Th>
                <Th className="pr-5 text-right">Brief</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.municipality.id} className="transition hover:bg-panel/70">
                  <Td className="pl-5 text-dim-3">{r.rank}</Td>
                  <Td>
                    <Link
                      href={`/ulb/${r.municipality.id}`}
                      className="font-medium text-bright hover:text-brand"
                    >
                      {r.municipality.shortName}
                    </Link>
                    <p className="text-[10.5px] text-dim-2">
                      {r.municipality.ulbType} · {r.municipality.district} ·{" "}
                      {population(r.municipality.population)}
                    </p>
                  </Td>
                  <Td>
                    <Badge>{r.municipality.popTier}</Badge>
                  </Td>
                  <Td className="text-right font-bold">
                    <span style={{ color: scoreColor(r.score) }}>{r.score.toFixed(1)}</span>
                    <span className="ml-1 text-[10px] font-normal text-dim-3">
                      ±{r.uncertainty}
                    </span>
                  </Td>
                  <Td className="w-32">
                    <Meter value={r.score} median={ov.stateMedian} height={5} />
                  </Td>
                  <Td
                    className={`text-right font-medium ${
                      r.yoyDelta >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {delta(r.yoyDelta)}
                  </Td>
                  <Td className="text-right text-dim">{r.peerScore.toFixed(0)}</Td>
                  <Td className="text-right text-dim-3">#{r.cohortRank}</Td>
                  <Td className="pr-5 text-right">
                    <a
                      href={`${API_BASE}/report/${r.municipality.id}/html`}
                      target="_blank"
                      rel="noreferrer"
                      title="Open policy brief"
                      className="inline-flex items-center gap-1 rounded-md bg-panel px-2 py-1 text-[10.5px] font-semibold text-dim transition hover:bg-brand/10 hover:text-brand"
                    >
                      <FileText size={11} /> PDF
                    </a>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <p className="py-8 text-center text-[12.5px] text-dim-2">
            No municipality matches “{q}”.
          </p>
        )}
      </Card>
    </>
  );
}
