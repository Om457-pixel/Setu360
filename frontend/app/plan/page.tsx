"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import {
  useApi,
  type Assessment,
  type IndicatorScore,
  type LeaderboardRow,
  type Overview,
} from "@/lib/api";
import { Badge, Card, ErrorBox, Loading, Meter, PageHead, Td, Th } from "@/components/ui";
import { scoreColor } from "@/lib/format";
import {
  cheapestPath,
  cohortRankWith,
  findPeerTwin,
  isImplausible,
  plausibleRange,
  project,
  rankWith,
  scoreOf,
  valueOf,
  type Overrides,
} from "@/lib/scenario";

interface Detail {
  assessment: Assessment;
}

const TARGETS = [2, 5, 10] as const;

function format(value: number, unit: string): string {
  const rounded = Math.abs(value) >= 100 ? value.toFixed(0) : value.toFixed(1);
  return unit === "%" ? `${rounded}%` : `${rounded} ${unit}`;
}

function signed(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}`;
}

export default function PlanPage() {
  const { data: ov, error, loading } = useApi<Overview>("/overview");
  const { data: rows } = useApi<LeaderboardRow[]>("/leaderboard");
  const [ulbId, setUlbId] = useState<string>("");
  const [overrides, setOverrides] = useState<Overrides>({});
  const [target, setTarget] = useState<number>(5);

  // Default to the ULB with the most room to improve, or the one linked to.
  useEffect(() => {
    if (ulbId || !ov) return;
    const requested = new URLSearchParams(window.location.search).get("ulb");
    const known = requested && ov.leaderboard.some((r) => r.municipality.id === requested);
    setUlbId(known && requested ? requested : ov.lowest.municipality.id);
  }, [ov, ulbId]);

  const { data: detail } = useApi<Detail>(ulbId ? `/municipalities/${ulbId}` : null);
  const assessment = detail?.assessment ?? null;

  useEffect(() => {
    setOverrides({});
  }, [ulbId]);

  const projection = useMemo(
    () => (assessment ? project(assessment, overrides) : null),
    [assessment, overrides],
  );
  const plan = useMemo(
    () => (assessment ? cheapestPath(assessment, target) : null),
    [assessment, target],
  );
  const twin = useMemo(
    () => (assessment && rows ? findPeerTwin(assessment, rows) : null),
    [assessment, rows],
  );

  if (error) return <ErrorBox message={error} />;
  if (loading || !ov) return <Loading label="Loading scoring model" />;

  return (
    <div className="space-y-5">
      <PageHead
        index="Planning"
        title="Scenario planner"
        lede="Move any indicator and the composite is recomputed with the same goalpost normalisation the backend uses, so the projection is arithmetic rather than illustration. Plans stay inside one cycle's plausible movement, because anything beyond it would be flagged by the anti-gaming screen."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={ulbId}
              onChange={(event) => setUlbId(event.target.value)}
              className="field"
              aria-label="Choose a municipality to plan for"
            >
              {ov.leaderboard.map((row) => (
                <option key={row.municipality.id} value={row.municipality.id}>
                  {row.municipality.shortName} · {row.score.toFixed(1)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setOverrides({})}
              disabled={Object.keys(overrides).length === 0}
              className="btn btn-line btn-sm disabled:opacity-45"
            >
              <RotateCcw size={13} /> Reset
            </button>
          </div>
        }
      />

      {!assessment || !projection || !plan ? (
        <Loading label="Loading scorecard" />
      ) : (
        <>
          <ProjectionRow
            assessment={assessment}
            projection={projection}
            rows={rows ?? []}
          />

          <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
            <Card
              title="Cheapest path to improvement"
              subtitle="Ranked by composite points gained per unit of raw movement. Greedy ordering is optimal here because each indicator contributes independently to its sector."
              right={
                <div className="flex items-center gap-1.5">
                  {TARGETS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setTarget(option)}
                      className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition ${
                        target === option
                          ? "bg-brand text-white"
                          : "border border-line-2 bg-panel-2 text-dim hover:bg-panel"
                      }`}
                    >
                      +{option}
                    </button>
                  ))}
                </div>
              }
            >
              <PlanTable
                plan={plan}
                onApply={() => setOverrides(plan.overrides)}
                target={target}
              />
            </Card>

            <TwinCard twin={twin} assessment={assessment} />
          </div>

          <Card
            title="Indicator levers"
            subtitle="Shaded track marks what one cycle can plausibly deliver. Push past it and the move is labelled — the same band the anomaly engine screens against."
          >
            <div className="space-y-5">
              {assessment.sectors.map((sector) => (
                <div key={sector.code}>
                  <div className="flex items-center justify-between gap-3 border-b border-line pb-2">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-bright">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: sector.color }}
                      />
                      {sector.name}
                    </p>
                    <p className="text-[11.5px] text-dim-2">
                      {projection.sectors
                        .find((item) => item.code === sector.code)
                        ?.baseline.toFixed(1) ?? sector.score.toFixed(1)}
                      {" → "}
                      <span className="font-semibold text-bright">
                        {projection.sectors
                          .find((item) => item.code === sector.code)
                          ?.projected.toFixed(1) ?? sector.score.toFixed(1)}
                      </span>
                      <span className="ml-2 text-dim-3">
                        weight {(sector.weight * 100).toFixed(0)}%
                      </span>
                    </p>
                  </div>
                  <div className="mt-3 space-y-3">
                    {(sector.indicators ?? []).map((indicator) => (
                      <Lever
                        key={indicator.code}
                        indicator={indicator}
                        value={valueOf(indicator, overrides)}
                        onChange={(next) =>
                          setOverrides((current) => ({
                            ...current,
                            [indicator.code]: next,
                          }))
                        }
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

/* ---------------- projection summary ---------------- */

function ProjectionRow({
  assessment,
  projection,
  rows,
}: {
  assessment: Assessment;
  projection: NonNullable<ReturnType<typeof project>>;
  rows: LeaderboardRow[];
}) {
  const before = {
    state: rankWith(rows, assessment.municipality.id, projection.baseline),
    cohort: cohortRankWith(rows, assessment.municipality, projection.baseline),
  };
  const after = {
    state: rankWith(rows, assessment.municipality.id, projection.composite),
    cohort: cohortRankWith(rows, assessment.municipality, projection.composite),
  };
  // The engine mirrors the backend; a visible gap would mean the model drifted.
  const drift = Math.abs(projection.baseline - assessment.composite);
  const moved = Math.abs(projection.delta) > 0.049;

  return (
    <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr_1fr]">
      <div className="card p-5">
        <p className="text-[11.5px] font-medium text-dim-2">
          Projected composite · {assessment.municipality.shortName}
        </p>
        <div className="mt-2 flex flex-wrap items-end gap-3">
          <span className="text-[15px] font-semibold text-dim-3">
            {projection.baseline.toFixed(1)}
          </span>
          <ArrowRight size={15} className="mb-1 text-dim-3" />
          <span
            className="text-[34px] font-bold leading-none tracking-tight"
            style={{ color: scoreColor(projection.composite) }}
          >
            {projection.composite.toFixed(1)}
          </span>
          <span
            className={`mb-1 text-[13px] font-semibold ${
              projection.delta >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {signed(projection.delta)}
          </span>
        </div>
        <div className="mt-3">
          <Meter value={projection.composite} median={projection.baseline} height={6} />
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-dim-3">
          Tick marks the current score. Published band is ±{assessment.uncertainty}, so a
          move smaller than that is inside measurement noise.
        </p>
        {drift > 0.2 && (
          <p className="mt-2 text-[10.5px] text-amber-700">
            Engine baseline differs from the published {assessment.composite.toFixed(1)} by{" "}
            {drift.toFixed(2)} due to rounding of published weights.
          </p>
        )}
      </div>

      <div className="card p-5">
        <p className="text-[11.5px] font-medium text-dim-2">Rank movement</p>
        <dl className="mt-3 space-y-3">
          <RankRow
            label="State-wide"
            before={before.state.rank}
            after={after.state.rank}
            total={after.state.total}
            moved={moved}
          />
          <RankRow
            label={`${assessment.cohort.popTier} cohort`}
            before={before.cohort.rank}
            after={after.cohort.rank}
            total={after.cohort.total}
            moved={moved}
          />
        </dl>
        <p className="mt-3 text-[10.5px] leading-relaxed text-dim-3">
          Ranks are recomputed by placing the projected score back into the live
          leaderboard. Peers are held at their current scores.
        </p>
      </div>

      <div className="card p-5">
        <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-dim-2">
          <ShieldAlert size={13} className="text-dim-3" /> Plausibility
        </p>
        {projection.hasImplausibleMove ? (
          <>
            <p className="mt-2 flex items-start gap-2 text-[12px] font-semibold text-amber-700">
              <AlertTriangle size={15} className="mt-0.5 flex-none" />
              Outside one cycle&apos;s plausible movement
            </p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-dim-2">
              At least one lever exceeds the indicator&apos;s plausible annual band. Filed
              as real, a move like this would be flagged by the anti-gaming screen as an
              improbable jump — and capital-intensive indicators are additionally
              cross-checked against scheme spending.
            </p>
            <Link
              href="/integrity"
              className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand hover:underline"
            >
              See how screening works <ArrowRight size={12} />
            </Link>
          </>
        ) : (
          <>
            <p className="mt-2 text-[12px] font-semibold text-emerald-700">
              Deliverable within one cycle
            </p>
            <p className="mt-2 text-[11.5px] leading-relaxed text-dim-2">
              Every lever sits inside the plausible movement band for its indicator, so
              this scenario would pass the anti-gaming screen if filed and verified.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

function RankRow({
  label,
  before,
  after,
  total,
  moved,
}: {
  label: string;
  before: number;
  after: number;
  total: number;
  moved: boolean;
}) {
  const gained = before - after;
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-[12px] text-dim">{label}</dt>
      <dd className="flex items-center gap-2 text-[13px] font-semibold text-bright">
        <span className="text-dim-3">#{before}</span>
        <ArrowRight size={13} className="text-dim-3" />
        <span>
          #{after}
          <span className="ml-1 text-[10.5px] font-normal text-dim-3">of {total}</span>
        </span>
        {moved && gained !== 0 && (
          <Badge
            tone={
              gained > 0
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-rose-200 bg-rose-50 text-rose-700"
            }
          >
            {gained > 0 ? `↑ ${gained}` : `↓ ${Math.abs(gained)}`}
          </Badge>
        )}
      </dd>
    </div>
  );
}

/* ---------------- plan table ---------------- */

function PlanTable({
  plan,
  target,
  onApply,
}: {
  plan: NonNullable<ReturnType<typeof cheapestPath>>;
  target: number;
  onApply: () => void;
}) {
  if (plan.steps.length === 0) {
    return (
      <p className="text-[12.5px] text-dim-2">
        Every indicator is already at the top of its plausible band for this cycle.
      </p>
    );
  }

  return (
    <>
      <div className="-mx-5 overflow-x-auto">
        <table className="w-full min-w-[620px]">
          <thead>
            <tr>
              <Th className="pl-5">#</Th>
              <Th>Move this</Th>
              <Th className="text-right">From → to</Th>
              <Th className="text-right">Gain</Th>
              <Th className="pr-5 text-right">Composite</Th>
            </tr>
          </thead>
          <tbody>
            {plan.steps.map((step, index) => (
              <tr key={step.code} className="transition hover:bg-panel/70">
                <Td className="pl-5 text-dim-3">{index + 1}</Td>
                <Td>
                  <p className="font-medium text-bright">{step.name}</p>
                  <p className="text-[10.5px] text-dim-3">
                    {step.gainPerUnit.toFixed(3)} composite points per {step.unit || "unit"}
                  </p>
                </Td>
                <Td className="text-right text-dim">
                  {format(step.fromValue, step.unit)}
                  <span className="mx-1 text-dim-3">→</span>
                  <span className="font-semibold text-bright">
                    {format(step.toValue, step.unit)}
                  </span>
                  <p className="text-[10.5px] text-dim-3">
                    score {step.fromScore.toFixed(0)} → {step.toScore.toFixed(0)}
                  </p>
                </Td>
                <Td className="text-right font-semibold text-emerald-600">
                  +{step.gain.toFixed(2)}
                </Td>
                <Td className="pr-5 text-right font-semibold text-bright">
                  {step.runningComposite.toFixed(1)}
                </Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onApply} className="btn btn-accent btn-sm">
          <Target size={13} /> Apply this plan to the levers
        </button>
        <p className="text-[11.5px] text-dim-2">
          {plan.shortOfTarget ? (
            <>
              Plausible moves reach{" "}
              <span className="font-semibold text-amber-700">
                +{plan.achievedGain.toFixed(1)}
              </span>{" "}
              this cycle, short of the +{target} target. The rest needs more than one cycle.
            </>
          ) : (
            <>
              {plan.steps.length} move{plan.steps.length === 1 ? "" : "s"} deliver{" "}
              <span className="font-semibold text-emerald-700">
                +{plan.achievedGain.toFixed(1)}
              </span>{" "}
              composite points.
            </>
          )}
        </p>
      </div>
    </>
  );
}

/* ---------------- peer twin ---------------- */

function TwinCard({
  twin,
  assessment,
}: {
  twin: ReturnType<typeof findPeerTwin>;
  assessment: Assessment;
}) {
  if (!twin) {
    return (
      <Card title="Closest better peer">
        <p className="text-[12.5px] text-dim-2">
          No ULB in the {assessment.cohort.popTier} cohort scores higher, so there is no
          peer to copy. This is the cohort benchmark.
        </p>
      </Card>
    );
  }

  return (
    <Card
      title="Closest better peer"
      subtitle="Nearest neighbour by sector profile, not by rank — a structurally similar ULB that is already ahead."
      right={
        <Link
          href={`/ulb/${twin.row.municipality.id}`}
          className="text-[11.5px] font-semibold text-brand hover:underline"
        >
          Scorecard
        </Link>
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-bright">
            <Users size={15} className="text-brand" /> {twin.row.municipality.shortName}
          </p>
          <p className="mt-1 text-[11px] text-dim-2">
            {twin.row.municipality.district} · profile distance{" "}
            {twin.distance.toFixed(1)} pts
          </p>
        </div>
        <div className="text-right">
          <p
            className="text-[22px] font-bold leading-none tracking-tight"
            style={{ color: scoreColor(twin.row.score) }}
          >
            {twin.row.score.toFixed(1)}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-emerald-600">
            +{twin.scoreGap.toFixed(1)} ahead
          </p>
        </div>
      </div>

      <p className="mt-4 text-[10.5px] font-semibold uppercase tracking-wide text-dim-2">
        Where the gap sits
      </p>
      <ul className="mt-2.5 space-y-2.5">
        {twin.gaps
          .filter((gap) => gap.points > 0.01)
          .slice(0, 4)
          .map((gap) => (
            <li key={gap.code}>
              <div className="flex items-center justify-between gap-2 text-[11.5px]">
                <span className="truncate text-dim">{gap.name}</span>
                <span className="flex-none font-semibold text-bright">
                  {gap.sharePct.toFixed(0)}%
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2">
                <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-panel">
                  <span
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{ width: `${gap.sharePct}%`, background: gap.color }}
                  />
                </span>
                <span className="w-24 flex-none text-right text-[10.5px] text-dim-3">
                  {gap.subjectScore.toFixed(1)} vs {gap.twinScore.toFixed(1)}
                </span>
              </div>
            </li>
          ))}
      </ul>

      <p className="mt-4 flex items-start gap-2 rounded-lg bg-panel px-3 py-2.5 text-[11px] leading-relaxed text-dim">
        <Sparkles size={13} className="mt-0.5 flex-none text-brand" />
        {twin.gaps[0] && twin.gaps[0].points > 0.01 ? (
          <>
            Closing the {twin.gaps[0].name.toLowerCase()} gap alone would recover{" "}
            {twin.gaps[0].points.toFixed(1)} of the {twin.scoreGap.toFixed(1)} point
            difference. Start there.
          </>
        ) : (
          <>
            The gap is spread thinly across sectors rather than concentrated in one, so
            expect incremental gains instead of a single fix.
          </>
        )}
      </p>
    </Card>
  );
}

/* ---------------- indicator lever ---------------- */

function Lever({
  indicator,
  value,
  onChange,
}: {
  indicator: IndicatorScore;
  value: number;
  onChange: (value: number) => void;
}) {
  const bandLow = Math.min(indicator.worstRef, indicator.targetRef);
  const bandHigh = Math.max(indicator.worstRef, indicator.targetRef);
  const span = bandHigh - bandLow;
  const range = plausibleRange(indicator);
  const currentScore = scoreOf(indicator, indicator.rawValue);
  const projectedScore = scoreOf(indicator, value);
  const changed = Math.abs(value - indicator.rawValue) > 1e-9;
  const flagged = isImplausible(indicator, value);
  const pct = (input: number) => (span > 0 ? ((input - bandLow) / span) * 100 : 0);

  return (
    <div className="rounded-xl border border-line px-3.5 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <label
          htmlFor={`lever-${indicator.code}`}
          className="text-[12px] font-medium text-bright"
        >
          {indicator.name}
          {indicator.direction === "lower_better" && (
            <span className="ml-1.5 text-[10px] font-normal text-dim-3">lower is better</span>
          )}
        </label>
        <div className="flex items-center gap-2 text-[11.5px]">
          <span className={changed ? "text-dim-3 line-through" : "text-dim"}>
            {format(indicator.rawValue, indicator.unit)}
          </span>
          {changed && (
            <span className="font-semibold text-bright">
              {format(value, indicator.unit)}
            </span>
          )}
          <span className="text-dim-3">
            score {currentScore.toFixed(0)}
            {changed && (
              <>
                {" → "}
                <span
                  className={
                    projectedScore >= currentScore ? "text-emerald-600" : "text-rose-600"
                  }
                >
                  {projectedScore.toFixed(0)}
                </span>
              </>
            )}
          </span>
          {flagged && (
            <Badge tone="border-amber-200 bg-amber-50 text-amber-700">
              <AlertTriangle size={10} /> implausible
            </Badge>
          )}
        </div>
      </div>

      <div className="relative mt-2.5">
        {/* plausible window for one cycle */}
        <span
          className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-brand/15"
          style={{
            left: `${pct(range.min)}%`,
            width: `${Math.max(0, pct(range.max) - pct(range.min))}%`,
          }}
          aria-hidden
        />
        <input
          id={`lever-${indicator.code}`}
          type="range"
          min={bandLow}
          max={bandHigh}
          step={span > 0 ? span / 200 : 1}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          aria-describedby={`lever-help-${indicator.code}`}
          className="relative w-full accent-[color:var(--color-brand)]"
        />
      </div>
      <p
        id={`lever-help-${indicator.code}`}
        className="mt-1 flex flex-wrap items-center gap-x-3 text-[10px] text-dim-3"
      >
        <span>
          goalposts {format(indicator.worstRef, indicator.unit)} → {format(indicator.targetRef, indicator.unit)}
        </span>
        <span>
          one cycle {format(range.min, indicator.unit)} – {format(range.max, indicator.unit)}
        </span>
        <span>cohort median {format(indicator.cohortMedianRaw, indicator.unit)}</span>
        <span>weight {(indicator.globalWeight * 100).toFixed(1)}% of composite</span>
      </p>
    </div>
  );
}
