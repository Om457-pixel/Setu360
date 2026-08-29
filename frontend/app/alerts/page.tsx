"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, BadgeCheck, ShieldAlert, TrendingDown } from "lucide-react";
import {
  useApi,
  type AnomalyFlag,
  type ForecastResult,
  type Overview,
} from "@/lib/api";
import { Badge, Card, ErrorBox, Loading, Meter, PageHead, Stat, Td, Th } from "@/components/ui";
import { scoreColor, severityTone } from "@/lib/format";

interface AnomalyResponse {
  summary: {
    total: number;
    high: number;
    medium: number;
    low: number;
    byType: Record<string, number>;
    affectedUlbs: number;
    screenedSeries: number;
  };
  flags: AnomalyFlag[];
}

export default function AlertsPage() {
  const { data: ov, error, loading } = useApi<Overview>("/overview");
  const { data: warnings } = useApi<ForecastResult[]>("/early-warnings");
  const { data: anomalies } = useApi<AnomalyResponse>("/anomalies");

  if (error) return <ErrorBox message={error} />;
  if (loading || !ov) return <Loading label="Loading open alerts" />;

  const warningRows = warnings ?? [];
  const flagRows = anomalies?.flags ?? [];
  const attention = ov.earlyWarnings + ov.anomalies.total;

  return (
    <div className="space-y-6">
      <PageHead
        index="Areas needing attention"
        title="Alerts"
        lede="Everything that needs a decision, in one queue. Early warnings come from trajectory forecasts: ULBs on track to fall behind their own peer cohort. Integrity flags come from statistical screening of filed indicator values."
        action={
          <Link href="/integrity" className="btn btn-line">
            <BadgeCheck size={14} /> Verify submissions
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Open alerts"
          value={attention}
          chip={<AlertTriangle size={19} />}
          chipTone="red"
          sub="early warnings plus integrity flags"
        />
        <Stat
          label="Early warnings"
          value={ov.earlyWarnings}
          chip={<TrendingDown size={19} />}
          chipTone="amber"
          sub={`across ${ov.ulbCount} ULBs`}
        />
        <Stat
          label="Integrity flags"
          value={ov.anomalies.total}
          chip={<ShieldAlert size={19} />}
          chipTone="purple"
          sub={`${ov.anomalies.high} high severity · ${ov.anomalies.affectedUlbs} ULBs`}
        />
        <Stat
          label="Series screened"
          value={ov.anomalies.screenedSeries}
          chip={<BadgeCheck size={19} />}
          chipTone="cyan"
          sub="every ULB × indicator time series"
        />
      </div>

      <Card
        title="Early warnings"
        subtitle="Projected to 2028 from the fitted trend. The cross year is when the ULB is expected to slip below its peer median."
        className="scroll-mt-24"
      >
        <div id="warnings" />
        {warnings === undefined ? (
          <Loading label="Fitting trajectories" />
        ) : warningRows.length === 0 ? (
          <p className="text-[12.5px] text-dim-2">No ULB is currently trending below its peer cohort.</p>
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr>
                  <Th className="pl-5">Municipality</Th>
                  <Th>Scope</Th>
                  <Th className="text-right">Now</Th>
                  <Th className="text-right">2028</Th>
                  <Th className="text-right">Peer 2028</Th>
                  <Th className="text-right">Trend / yr</Th>
                  <Th className="pr-5">Why it is flagged</Th>
                </tr>
              </thead>
              <tbody>
                {warningRows.map((w) => (
                  <tr
                    key={`${w.municipalityId}-${w.scope}`}
                    className="transition hover:bg-panel/70"
                  >
                    <Td className="pl-5">
                      <Link
                        href={`/ulb/${w.municipalityId}`}
                        className="font-medium text-bright hover:text-brand"
                      >
                        {w.municipality}
                      </Link>
                      <p className="text-[10.5px] capitalize text-dim-3">
                        {w.verdict.replace(/_/g, " ")}
                      </p>
                    </Td>
                    <Td className="text-dim">{w.scopeName}</Td>
                    <Td className="text-right font-semibold">
                      <span style={{ color: scoreColor(w.current) }}>
                        {w.current.toFixed(1)}
                      </span>
                    </Td>
                    <Td className="text-right font-semibold">
                      <span style={{ color: scoreColor(w.projected2028) }}>
                        {w.projected2028.toFixed(1)}
                      </span>
                    </Td>
                    <Td className="text-right text-dim">{w.peerMedian2028.toFixed(1)}</Td>
                    <Td
                      className={`text-right font-medium ${
                        w.slopePerYear >= 0 ? "text-emerald-600" : "text-rose-600"
                      }`}
                    >
                      {w.slopePerYear >= 0 ? "+" : ""}
                      {w.slopePerYear.toFixed(2)}
                      <p className="text-[10px] font-normal text-dim-3">
                        {w.crossYear > 0 ? `crosses ${w.crossYear}` : "no crossing"}
                      </p>
                    </Td>
                    <Td className="pr-5 max-w-md">
                      <p className="text-[11.5px] leading-relaxed text-dim">{w.message}</p>
                      <div className="mt-1.5 w-40">
                        <Meter value={w.current} median={w.peerMedianNow} height={4} />
                      </div>
                      <Link
                        href={`/plan?ulb=${w.municipalityId}`}
                        className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-semibold text-brand hover:underline"
                      >
                        Plan a recovery <ArrowRight size={11} />
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="Integrity flags"
        subtitle="Raised by the anti-gaming screen, worst first. A correctly signed number can still be implausible."
        right={
          <Link
            href="/integrity"
            className="text-[11.5px] font-semibold text-brand hover:underline"
          >
            Open verification
          </Link>
        }
      >
        <div id="flags" />
        {anomalies === undefined ? (
          <Loading label="Screening indicator series" />
        ) : (
          <div className="-mx-5 overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr>
                  <Th className="pl-5">Severity</Th>
                  <Th>Municipality</Th>
                  <Th>Indicator</Th>
                  <Th className="text-right">Year</Th>
                  <Th className="text-right">Movement</Th>
                  <Th className="pr-5">Recommended action</Th>
                </tr>
              </thead>
              <tbody>
                {flagRows.map((f, index) => (
                  <tr
                    key={`${f.municipalityId}-${f.indicatorCode}-${index}`}
                    className="transition hover:bg-panel/70"
                  >
                    <Td className="pl-5">
                      <Badge tone={severityTone[f.severity]}>
                        <ShieldAlert size={11} /> {f.severity}
                      </Badge>
                    </Td>
                    <Td>
                      <Link
                        href={`/ulb/${f.municipalityId}`}
                        className="font-medium text-bright hover:text-brand"
                      >
                        {f.municipality}
                      </Link>
                    </Td>
                    <Td className="text-dim">
                      {f.indicator}
                      <p className="text-[10.5px] text-dim-3">{f.type.replace(/_/g, " ")}</p>
                    </Td>
                    <Td className="text-right text-dim-2">{f.year}</Td>
                    <Td className="text-right">
                      <span className={f.delta >= 0 ? "text-amber-700" : "text-rose-600"}>
                        {f.delta > 0 ? "+" : ""}
                        {f.delta}
                        {f.unit === "%" ? "%" : ` ${f.unit}`}
                      </span>
                      <p className="text-[10px] text-dim-3">band ±{f.plausibleBand}</p>
                    </Td>
                    <Td className="pr-5 max-w-md">
                      <p className="text-[11.5px] leading-relaxed text-dim">{f.rationale}</p>
                      <p className="mt-1 text-[11.5px] font-semibold text-brand-3">{f.action}</p>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="What to do next">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            {
              title: "Verify a filing",
              body: "Re-check the signature on any flagged submission before acting on the number.",
              href: "/integrity",
            },
            {
              title: "Trace the funding",
              body: "See whether the released money for that sector converted into score movement.",
              href: "/funds",
            },
            {
              title: "Ask the copilot",
              body: "Get a written brief on why a ULB is losing ground against its cohort.",
              href: "/copilot",
            },
          ].map((action) => (
            <Link
              key={action.href}
              href={action.href}
              className="rounded-xl border border-line p-3.5 transition hover:border-brand/40 hover:bg-brand/[0.03]"
            >
              <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-bright">
                {action.title} <ArrowRight size={13} className="text-brand" />
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-dim-2">{action.body}</p>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
