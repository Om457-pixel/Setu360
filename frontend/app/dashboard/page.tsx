"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Banknote,
  Building2,
  CalendarDays,
  Droplets,
  FileText,
  GitCompareArrows,
  GraduationCap,
  HeartPulse,
  Landmark,
  MessageSquare,
  Sparkles,
  SlidersHorizontal,
  TrendingUp,
  Trophy,
  Upload,
} from "lucide-react";
import {
  API_BASE,
  useApi,
  type Assessment,
  type LeaderboardRow,
  type Overview,
} from "@/lib/api";
import { Badge, Card, Chip, ErrorBox, Loading, Meter, Stat, Td, Th } from "@/components/ui";
import { SectorRadar, StateTrendChart } from "@/components/charts";
import Map, { type MapFeature } from "@/components/Map";
import { delta, population, scoreColor, type ChipTone } from "@/lib/format";

interface StateTrend {
  series: Record<string, number>[];
  sectors: { code: string; name: string; color: string }[];
}

interface GeoResponse {
  features: MapFeature[];
  note: string;
}

interface Detail {
  assessment: Assessment;
}

const sectorIcon: Record<string, React.ReactNode> = {
  sanitation: <Droplets size={17} />,
  healthcare: <HeartPulse size={17} />,
  education: <GraduationCap size={17} />,
  infrastructure: <Building2 size={17} />,
  governance: <Landmark size={17} />,
};

const sectorChip: Record<string, ChipTone> = {
  sanitation: "cyan",
  healthcare: "red",
  education: "purple",
  infrastructure: "amber",
  governance: "green",
};

export default function DashboardPage() {
  const { data: ov, error, loading } = useApi<Overview>("/overview");
  const { data: trend } = useApi<StateTrend>("/state-trend");
  const { data: geo } = useApi<GeoResponse>("/geojson");
  const { data: focus } = useApi<Detail>("/municipalities/mh-csmc");
  const [sector, setSector] = useState("");

  const lbPath = useMemo(
    () => `/leaderboard${sector ? `?sector=${sector}` : ""}`,
    [sector],
  );
  const { data: rows } = useApi<LeaderboardRow[]>(lbPath);

  if (error) return <ErrorBox message={error} />;
  if (loading || !ov) return <Loading label="Computing composite scores" />;

  const top5 = (rows ?? ov.leaderboard).slice(0, 5);
  const attention = ov.earlyWarnings + ov.anomalies.total;

  return (
    <div className="space-y-5">
      {/* ---------------- welcome ---------------- */}
      <div className="fade-up flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-bright">
            Welcome back, Team VisionX
          </h1>
          <p className="mt-1 text-[12.5px] text-dim-2">Track. Benchmark. Improve.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2 text-[12px] text-dim">
            <CalendarDays size={14} className="text-dim-3" />
            Cycle 2019 – {ov.year}
          </span>
          <select
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            className="field"
            aria-label="Score by sector"
          >
            <option value="">All sectors</option>
            {ov.sectors.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name}
              </option>
            ))}
          </select>
          <Link href="/compare" className="btn btn-line btn-sm">
            <SlidersHorizontal size={13} /> Compare
          </Link>
          <Link href="/upload" className="btn btn-accent btn-sm">
            <Upload size={13} /> Upload
          </Link>
        </div>
      </div>

      {/* ---------------- KPI row ---------------- */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Total municipalities"
          value={ov.ulbCount}
          chip={<Building2 size={19} />}
          chipTone="blue"
          sub={`${ov.cohorts.length} population-tier cohorts`}
          href="/municipalities"
          hint="View all ULBs"
        />
        <Stat
          label="Median overall score"
          value={ov.stateMedian.toFixed(1)}
          chip={<TrendingUp size={19} />}
          chipTone="green"
          sub={`out of 100 across ${ov.ulbCount} ULBs`}
          href="/compare"
          hint="Benchmark ULBs"
        />
        <Stat
          label="Top performer"
          value={ov.leader.municipality.shortName}
          tone="text-[17px] font-bold text-bright"
          chip={<Trophy size={19} />}
          chipTone="amber"
          sub={`Overall score ${ov.leader.score.toFixed(1)}`}
          href={`/ulb/${ov.leader.municipality.id}`}
          hint="Open scorecard"
        />
        <Stat
          label="Areas needing attention"
          value={attention}
          chip={<AlertTriangle size={19} />}
          chipTone="red"
          sub={`${ov.earlyWarnings} early warnings · ${ov.anomalies.total} integrity flags`}
          href="/alerts"
          hint="Review alerts"
        />
      </div>

      {/* ---------------- performance overview + top 5 ---------------- */}
      <div className="grid gap-5 xl:grid-cols-[1.62fr_1fr]">
        <Card
          title="Performance overview"
          subtitle="State-wide median per sector, with movement since the previous cycle."
        >
          <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
            {ov.sectors.map((s) => {
              const d = s.stateMedian - s.prevMedian;
              return (
                <Link
                  key={s.code}
                  href={`/municipalities?sector=${s.code}`}
                  aria-label={`Rank municipalities by ${s.name}`}
                  className="block rounded-xl border border-line p-3 transition hover:border-brand/40 hover:bg-brand/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
                >
                  <Chip tone={sectorChip[s.code] ?? "blue"} size={34}>
                    {sectorIcon[s.code]}
                  </Chip>
                  <p className="mt-2.5 text-[11.5px] font-medium text-dim-2">{s.name}</p>
                  <p className="mt-0.5 text-[19px] font-bold tracking-tight text-bright">
                    {s.stateMedian.toFixed(1)}
                  </p>
                  <div className="mt-2">
                    <Meter value={s.stateMedian} height={5} />
                  </div>
                  <p
                    className={`mt-1.5 text-[10.5px] font-medium ${
                      d >= 0 ? "text-emerald-600" : "text-rose-600"
                    }`}
                  >
                    {delta(d)} vs {ov.year - 1}
                  </p>
                </Link>
              );
            })}
          </div>

          <div className="mt-5 border-t border-line pt-4">
            {trend ? (
              <StateTrendChart series={trend.series} />
            ) : (
              <Loading label="Loading trend" />
            )}
          </div>
        </Card>

        <Card
          title="Top 5 municipalities"
          right={
            <Link
              href="/municipalities"
              className="text-[11.5px] font-semibold text-brand hover:underline"
            >
              View all
            </Link>
          }
        >
          <ol className="space-y-3">
            {top5.map((r) => (
              <li key={r.municipality.id} className="flex items-center gap-3">
                <span className="w-3 flex-none text-[12px] font-semibold text-dim-3">
                  {r.rank}
                </span>
                <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-panel text-[10px] font-bold text-dim">
                  {r.municipality.shortName.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/ulb/${r.municipality.id}`}
                    className="block truncate text-[12.5px] font-medium text-bright hover:text-brand"
                  >
                    {r.municipality.name}
                  </Link>
                  <div className="mt-1.5">
                    <Meter value={r.score} height={4} />
                  </div>
                </div>
                <span
                  className="w-10 flex-none text-right text-[13px] font-bold"
                  style={{ color: scoreColor(r.score) }}
                >
                  {r.score.toFixed(1)}
                </span>
              </li>
            ))}
          </ol>
          <Link href="/municipalities" className="btn btn-soft mt-4 w-full">
            View full ranking <ArrowRight size={14} />
          </Link>
        </Card>
      </div>

      {/* ---------------- map + AI insight + briefs ---------------- */}
      <div className="grid gap-5 xl:grid-cols-3">
        <Card
          title="Performance by region"
          subtitle={geo?.note}
          right={
            <Link href="/map" className="text-[11.5px] font-semibold text-brand hover:underline">
              Expand
            </Link>
          }
        >
          <div className="h-[290px] overflow-hidden rounded-xl border border-line">
            {geo ? (
              <Map features={geo.features} metric="composite" metricLabel="Composite score" />
            ) : (
              <div className="grid h-full place-items-center text-[12px] text-dim-3">
                Loading map…
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-3">
            {[
              { l: "80+", v: 85 },
              { l: "70–79", v: 75 },
              { l: "60–69", v: 65 },
              { l: "50–59", v: 55 },
              { l: "<50", v: 40 },
            ].map((b) => (
              <span key={b.l} className="flex items-center gap-1.5 text-[10.5px] text-dim-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ background: scoreColor(b.v) }}
                />
                {b.l}
              </span>
            ))}
          </div>
        </Card>

        <Card
          title="AI benchmarking insight"
          right={<Badge tone="text-brand-3 border-brand/25 bg-brand/10">Live</Badge>}
        >
          {focus ? (
            <>
              <p className="text-[12px] leading-relaxed text-dim">
                <span className="font-semibold text-bright">
                  {focus.assessment.municipality.shortName}
                </span>{" "}
                sits {focus.assessment.cohortRank} of {focus.assessment.cohortSize} in the{" "}
                {focus.assessment.cohort.popTier} cohort. Urban Infrastructure accounts for the
                largest share of its score gap, driven by average water supply duration.
              </p>
              <div className="mt-2">
                <SectorRadar
                  sectors={focus.assessment.sectors.map((s) => ({
                    code: s.code,
                    name: s.name,
                  }))}
                  entries={[
                    {
                      name: focus.assessment.municipality.shortName,
                      color: "#1d6ff2",
                      scores: Object.fromEntries(
                        focus.assessment.sectors.map((s) => [s.code, s.score]),
                      ),
                    },
                    {
                      name: "Cohort median",
                      color: "#94a3b8",
                      scores: Object.fromEntries(
                        focus.assessment.sectors.map((s) => [s.code, s.cohortMedian]),
                      ),
                    },
                  ]}
                  height={210}
                />
              </div>
              <Link
                href={`/ulb/${focus.assessment.municipality.id}`}
                className="btn btn-soft mt-2 w-full"
              >
                View full insight <ArrowRight size={14} />
              </Link>
            </>
          ) : (
            <Loading label="Loading insight" />
          )}
        </Card>

        <Card
          title="Policy briefs"
          right={
            <Link href="/copilot" className="text-[11.5px] font-semibold text-brand hover:underline">
              Ask copilot
            </Link>
          }
        >
          <ul className="space-y-2.5">
            {(rows ?? ov.leaderboard).slice(0, 4).map((r) => (
              <li
                key={r.municipality.id}
                className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5"
              >
                <Chip tone="red" size={30}>
                  <FileText size={14} />
                </Chip>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12px] font-medium text-bright">
                    {r.municipality.shortName} performance brief
                  </p>
                  <p className="text-[10.5px] text-dim-2">
                    {ov.year} cycle · {population(r.municipality.population)}
                  </p>
                </div>
                <a
                  href={`${API_BASE}/report/${r.municipality.id}/html`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex-none rounded-md bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-600"
                >
                  PDF
                </a>
              </li>
            ))}
          </ul>
          <Link href="/municipalities" className="btn btn-accent mt-4 w-full">
            <FileText size={14} /> Generate new brief
          </Link>
        </Card>
      </div>

      {/* ---------------- quick actions ---------------- */}
      <Card title="Quick actions">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            {
              t: "Compare municipalities",
              s: "Start comparison",
              href: "/compare",
              icon: <GitCompareArrows size={17} />,
              tone: "blue" as ChipTone,
            },
            {
              t: "Fund to outcome",
              s: "Audit conversion",
              href: "/funds",
              icon: <Banknote size={17} />,
              tone: "green" as ChipTone,
            },
            {
              t: "Policy copilot",
              s: "Ask a question",
              href: "/copilot",
              icon: <MessageSquare size={17} />,
              tone: "purple" as ChipTone,
            },
            {
              t: "Verify submissions",
              s: "Check signatures",
              href: "/integrity",
              icon: <BadgeCheck size={17} />,
              tone: "cyan" as ChipTone,
            },
            {
              t: "Review alerts",
              s: `${attention} open`,
              href: "/alerts",
              icon: <AlertTriangle size={17} />,
              tone: "red" as ChipTone,
            },
          ].map((a) => (
            <Link
              key={a.t}
              href={a.href}
              className="flex items-center gap-3 rounded-xl border border-line p-3.5 transition hover:border-brand/40 hover:bg-brand/[0.03]"
            >
              <Chip tone={a.tone} size={36}>
                {a.icon}
              </Chip>
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-semibold text-bright">
                  {a.t}
                </span>
                <span className="block text-[10.5px] text-dim-2">{a.s} →</span>
              </span>
            </Link>
          ))}
        </div>
      </Card>

      {/* ---------------- full leaderboard ---------------- */}
      <Card
        title="All municipalities"
        subtitle="Raw rank is shown for transparency; the peer index is the number to act on, because it standardises within population tier."
        right={
          <Badge tone="text-dim border-line-2 bg-panel">
            <Sparkles size={11} className="text-brand" /> {ov.ulbCount} ULBs
          </Badge>
        }
      >
        <div className="-mx-5 overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead>
              <tr>
                <Th className="pl-5">#</Th>
                <Th>Municipality</Th>
                <Th>Tier</Th>
                <Th className="text-right">Score</Th>
                <Th>Distribution</Th>
                <Th className="text-right">YoY</Th>
                <Th className="text-right">Peer index</Th>
                <Th className="pr-5 text-right">Cohort</Th>
              </tr>
            </thead>
            <tbody>
              {(rows ?? []).map((r) => (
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
                      {r.municipality.district} · {population(r.municipality.population)}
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
                  <Td className="w-36">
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
                  <Td className="pr-5 text-right text-dim-3">#{r.cohortRank}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
