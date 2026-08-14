"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Banknote,
  Building2,
  FileText,
  Layers,
  MessageSquare,
  ScanSearch,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiGet, type Assessment, type Overview } from "@/lib/api";
import { Card, Chip, Stat } from "@/components/ui";
import { Wordmark } from "@/components/Shell";
import { population, scoreColor, type ChipTone } from "@/lib/format";

interface Detail {
  assessment: Assessment;
}

const capabilities: {
  t: string;
  b: string;
  icon: React.ReactNode;
  tone: ChipTone;
  href?: string;
}[] = [
  {
    t: "Explainable by construction",
    b: "Goalpost normalisation means any score can be recomputed by hand. The composite then decomposes into the indicators that caused it — Urban Infrastructure is 29.7% of Sambhajinagar's gap, water supply duration alone is 9.2%.",
    icon: <Layers size={18} />,
    tone: "blue",
  },
  {
    t: "Fair peer cohorts",
    b: "A 76,000-person council is never ranked against a 12-million-person corporation. Ratnagiri sits 10th on raw score and 1st in its own tier — the distortion a flat leaderboard hides.",
    icon: <Users size={18} />,
    tone: "green",
  },
  {
    t: "Scope normalisation",
    b: "A ULB is never scored on a utility it does not operate. Latur runs no sewerage network, so those indicators are dropped and the remaining weights renormalised.",
    icon: <ScanSearch size={18} />,
    tone: "cyan",
  },
  {
    t: "Tamper-evident filings",
    b: "Each ULB signs its submission with Ed25519 at source. Edit a signed payload in the browser and verification fails on the spot.",
    icon: <BadgeCheck size={18} />,
    tone: "purple",
    href: "/integrity",
  },
  {
    t: "Early warning, not hindsight",
    b: "Trajectories project against the peer median's own trend, so falling behind means falling behind a moving bar. Solapur's education score declines while its cohort rises.",
    icon: <TrendingUp size={18} />,
    tone: "amber",
  },
  {
    t: "Money against movement",
    b: "Kolhapur turns modest funding into large gains. Latur spends ₹7,273 per resident under AMRUT for 4.2 points. Infrastructure correlation across the state is negative.",
    icon: <Banknote size={18} />,
    tone: "red",
    href: "/funds",
  },
];

export default function LandingPage() {
  const [ov, setOv] = useState<Overview | null>(null);
  const [focus, setFocus] = useState<Assessment | null>(null);

  useEffect(() => {
    apiGet<Overview>("/overview").then(setOv).catch(() => setOv(null));
    apiGet<Detail>("/municipalities/mh-csmc")
      .then((d) => setFocus(d.assessment))
      .catch(() => setFocus(null));
  }, []);

  return (
    <div className="space-y-6">
      {/* ---------------- hero ---------------- */}
      <section className="card fade-up overflow-hidden">
        <div className="grid lg:grid-cols-[1.05fr_1fr]">
          <div className="p-7 lg:p-9">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-[11px] font-semibold text-brand-3">
              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
              Team VisionX · Maharashtra pilot
            </span>

            <h1 className="mt-5 text-[30px] font-bold leading-[1.15] tracking-tight text-bright sm:text-[38px]">
              Making every urban local body
              <span className="text-brand"> comparable.</span>
            </h1>

            <p className="mt-4 max-w-[540px] text-[13.5px] leading-relaxed text-dim">
              Four national indices, different cycles, different methods, mostly
              static PDFs. Setu360 standardises them into one composite a
              commissioner can act on — and refuses to trust a number just
              because a ULB filed it.
            </p>

            <div className="mt-7 flex flex-wrap gap-2.5">
              <Link href="/dashboard" className="btn btn-accent">
                Open the dashboard <ArrowRight size={15} />
              </Link>
              <Link href="/integrity" className="btn btn-line">
                See the tamper demo
              </Link>
            </div>

            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { k: "ULBs", v: ov ? String(ov.ulbCount) : "19" },
                { k: "Indicators", v: "25" },
                {
                  k: "Observations",
                  v: ov ? ov.dataQuality.observations.toLocaleString("en-IN") : "3,325",
                },
                {
                  k: "Signed filings",
                  v: ov ? String(ov.integrity.totalSubmissions) : "190",
                },
              ].map((s) => (
                <div key={s.k}>
                  <p className="text-[20px] font-bold tracking-tight text-bright">{s.v}</p>
                  <p className="mt-0.5 text-[11px] text-dim-2">{s.k}</p>
                </div>
              ))}
            </div>
          </div>

          {/* live scorecard preview */}
          <div className="border-t border-line bg-panel/60 p-6 lg:border-l lg:border-t-0 lg:p-7">
            <p className="tick">Live scorecard</p>
            <div className="mt-4 rounded-xl border border-line bg-panel-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[14px] font-semibold text-bright">
                    {focus?.municipality.shortName ?? "Ch. Sambhajinagar"}
                  </p>
                  <p className="mt-0.5 text-[10.5px] text-dim-2">
                    {focus
                      ? `${focus.municipality.ulbType} · ${population(
                          focus.municipality.population,
                        )} · ${focus.cohort.popTier}`
                      : "Municipal Corporation · Million+"}
                  </p>
                </div>
                <span
                  className="text-[22px] font-bold tracking-tight"
                  style={{ color: focus ? scoreColor(focus.composite) : undefined }}
                >
                  {focus ? focus.composite.toFixed(1) : "—"}
                </span>
              </div>

              <p className="mt-5 text-[10.5px] font-semibold uppercase tracking-wide text-dim-2">
                Where the points are lost
              </p>
              <ul className="mt-2.5 space-y-2">
                {(focus?.topGaps ?? []).slice(0, 5).map((g) => (
                  <li key={g.code} className="flex items-center gap-2.5">
                    <span className="w-[45%] truncate text-[11px] text-dim">{g.name}</span>
                    <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-panel">
                      <span
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                          width: `${Math.min(100, g.gapSharePct * 9)}%`,
                          background: scoreColor(g.score),
                        }}
                      />
                    </span>
                    <span className="w-10 text-right text-[11px] font-semibold text-bright">
                      {g.gapSharePct.toFixed(1)}%
                    </span>
                  </li>
                ))}
                {!focus &&
                  Array.from({ length: 5 }).map((_, i) => (
                    <li key={i} className="h-1.5 rounded-full bg-panel" />
                  ))}
              </ul>

              <div className="mt-4 rounded-lg border-l-[3px] border-rose-400 bg-rose-50 px-3 py-2.5">
                <p className="text-[11px] leading-relaxed text-rose-900/80">
                  <strong className="font-semibold text-rose-700">Integrity flag. </strong>
                  Waste processing filed up 40.7 points in one cycle while
                  sanitation spending moved 5.3%.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- capabilities ---------------- */}
      <div>
        <h2 className="text-[19px] font-bold tracking-tight text-bright">
          A rank tells you where you stand. This tells you what to fix.
        </h2>
        <p className="mt-1.5 text-[12.5px] text-dim-2">
          Seven engines run live on the pilot dataset.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {capabilities.map((c) => {
          const inner = (
            <>
              <Chip tone={c.tone} size={40}>
                {c.icon}
              </Chip>
              <h3 className="mt-3.5 text-[14px] font-semibold text-bright">{c.t}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-dim-2">{c.b}</p>
              {c.href && (
                <span className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand">
                  Open <ArrowRight size={12} />
                </span>
              )}
            </>
          );
          return c.href ? (
            <Link
              key={c.t}
              href={c.href}
              className="card fade-up p-5 transition hover:border-brand/40"
            >
              {inner}
            </Link>
          ) : (
            <div key={c.t} className="card fade-up p-5">
              {inner}
            </div>
          );
        })}
      </div>

      {/* ---------------- method ---------------- */}
      <Card title="How a score is built" subtitle="Four steps, all reproducible by hand.">
        <div className="grid gap-4 lg:grid-cols-4">
          {[
            {
              n: "01",
              t: "Harmonise",
              b: "Four indices with different cycles and methods land in one indicator model. Every value carries its provenance.",
            },
            {
              n: "02",
              t: "Normalise",
              b: "Each indicator maps to 0–100 between a published worst case and a policy target. Weights renormalise over services actually operated.",
            },
            {
              n: "03",
              t: "Screen",
              b: "Implausible movement, capital gains without capital spend and zero-variance filings are flagged before anything is ranked.",
            },
            {
              n: "04",
              t: "Explain",
              b: "The composite ships with an uncertainty band, a cohort rank and full attribution of every point forgone.",
            },
          ].map((s) => (
            <div key={s.n} className="rounded-xl border border-line p-4">
              <span className="text-[11px] font-bold text-brand">{s.n}</span>
              <p className="mt-2 text-[13.5px] font-semibold text-bright">{s.t}</p>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-dim-2">{s.b}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* ---------------- closing ---------------- */}
      <section className="card fade-up flex flex-wrap items-center justify-between gap-5 p-7">
        <div>
          <h2 className="text-[22px] font-bold tracking-tight text-bright">
            India does not lack the data. <span className="text-brand">It lacks the layer.</span>
          </h2>
          <p className="mt-2 max-w-[620px] text-[12.5px] leading-relaxed text-dim-2">
            Standardised across sectors, ranked inside fair cohorts, screened for
            gaming, and explained down to the indicator that caused the gap.
          </p>
          <div className="mt-4">
            <Wordmark lockup />
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/dashboard" className="btn btn-accent">
            <Building2 size={15} /> Open the dashboard
          </Link>
          <Link href="/copilot" className="btn btn-line">
            <MessageSquare size={15} /> Ask the copilot
          </Link>
          <Link href="/municipalities" className="btn btn-line">
            <FileText size={15} /> Generate a brief
          </Link>
        </div>
      </section>
    </div>
  );
}
