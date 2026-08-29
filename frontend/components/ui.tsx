"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { chipTone, provenanceMeta, scoreBand, scoreColor, type ChipTone } from "@/lib/format";
import type { Provenance } from "@/lib/api";

/** Soft tinted icon chip. Used on stats, quick actions and section heads. */
export function Chip({
  tone = "blue",
  size = 42,
  children,
}: {
  tone?: ChipTone;
  size?: number;
  children: ReactNode;
}) {
  const t = chipTone[tone];
  return (
    <span
      className="grid flex-none place-items-center rounded-xl"
      style={{ background: t.bg, color: t.fg, width: size, height: size }}
    >
      {children}
    </span>
  );
}

export function Card({
  title,
  subtitle,
  right,
  children,
  className = "",
  pad = true,
}: {
  title?: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  pad?: boolean;
  /** kept for compatibility with earlier call sites */
  markers?: boolean;
}) {
  return (
    <section className={`card fade-up ${className}`}>
      {(title || right) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4 pb-3">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold text-bright">{title}</h2>}
            {subtitle && (
              <p className="mt-1 max-w-3xl text-[11.5px] leading-relaxed text-dim-2">
                {subtitle}
              </p>
            )}
          </div>
          {right}
        </header>
      )}
      <div className={pad ? "px-5 pb-5" : ""}>{children}</div>
    </section>
  );
}

/**
 * Stat is the KPI card: tinted icon, label, big value, delta line.
 * Passing `href` turns the whole card into a link to the matching detail view.
 */
export function Stat({
  label,
  value,
  sub,
  tone = "text-bright",
  chip,
  chipTone: ct = "blue",
  trend,
  href,
  hint,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: string;
  chip?: ReactNode;
  chipTone?: ChipTone;
  trend?: { value: number; suffix?: string };
  /** Destination for the whole card. Omit for a static stat. */
  href?: string;
  /** Short call to action shown when the card is a link. */
  hint?: string;
}) {
  const body = (
    <>
      {chip && <Chip tone={ct}>{chip}</Chip>}
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-medium text-dim-2">{label}</p>
        <p className={`mt-1 text-[26px] font-bold leading-none tracking-tight ${tone}`}>
          {value}
        </p>
        {trend && (
          <p
            className={`mt-1.5 text-[11px] font-medium ${
              trend.value >= 0 ? "text-emerald-600" : "text-rose-600"
            }`}
          >
            {trend.value >= 0 ? "▲" : "▼"} {Math.abs(trend.value).toFixed(1)}
            {trend.suffix ?? ""}
          </p>
        )}
        {sub && <p className="mt-1.5 text-[11px] leading-relaxed text-dim-2">{sub}</p>}
        {href && (
          <p className="mt-2 flex items-center gap-1 text-[10.5px] font-semibold text-brand">
            {hint ?? "Open"} <span aria-hidden>&rarr;</span>
          </p>
        )}
      </div>
    </>
  );

  if (!href) {
    return <div className="card flex items-start gap-3.5 p-4">{body}</div>;
  }

  return (
    <Link
      href={href}
      className="card group flex items-start gap-3.5 p-4 transition hover:border-brand/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
    >
      {body}
    </Link>
  );
}

export function Badge({
  children,
  tone = "text-dim border-line-2 bg-panel",
  title,
}: {
  children: ReactNode;
  tone?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${tone}`}
    >
      {children}
    </span>
  );
}

export function ProvenanceBadge({ p }: { p: Provenance }) {
  const meta = provenanceMeta[p];
  if (!meta) return null;
  return (
    <Badge tone={meta.tone} title={meta.help}>
      {meta.label}
    </Badge>
  );
}

/** ScoreDial: ring gauge with the uncertainty band drawn behind the score. */
export function ScoreDial({
  score,
  low,
  high,
  label = "Composite",
  size = 148,
}: {
  score: number;
  low?: number;
  high?: number;
  label?: string;
  size?: number;
}) {
  const r = size / 2 - 11;
  const c = 2 * Math.PI * r;
  const color = scoreColor(score);
  return (
    <div className="flex items-center gap-5">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="img"
        aria-label={`${label} ${score} out of 100`}
      >
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eef2f7" strokeWidth="9" />
        {low !== undefined && high !== undefined && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeOpacity="0.22"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={`${(c * high) / 100} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(c * score) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text
          x="50%"
          y="49%"
          textAnchor="middle"
          fill="#0f172a"
          fontSize={size * 0.25}
          fontWeight="700"
        >
          {score.toFixed(1)}
        </text>
        <text x="50%" y="64%" textAnchor="middle" fill="#94a3b8" fontSize={size * 0.08}>
          / 100
        </text>
      </svg>
      <div>
        <p className="text-[11.5px] font-medium text-dim-2">{label}</p>
        <p className="mt-1 text-[19px] font-bold tracking-tight" style={{ color }}>
          {scoreBand(score)}
        </p>
        {low !== undefined && high !== undefined && (
          <p className="mt-1.5 text-[11.5px] text-dim-2">
            Band {low.toFixed(1)} – {high.toFixed(1)}
          </p>
        )}
      </div>
    </div>
  );
}

/** Meter: rounded score bar with an optional peer-median tick. */
export function Meter({
  value,
  median,
  color,
  height = 6,
}: {
  value: number;
  median?: number;
  color?: string;
  height?: number;
}) {
  return (
    <div
      className="relative w-full overflow-hidden rounded-full bg-panel"
      style={{ height }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{
          width: `${Math.max(0, Math.min(100, value))}%`,
          background: color ?? scoreColor(value),
        }}
      />
      {median !== undefined && (
        <span
          title={`Cohort median ${median}`}
          className="absolute top-0 h-full w-[2px] bg-bright/45"
          style={{ left: `${Math.max(0, Math.min(100, median))}%` }}
        />
      )}
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="card flex items-center gap-3 px-5 py-6 text-[12.5px] text-dim-2">
      <span className="blink h-2 w-2 rounded-full bg-brand" />
      {label}…
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-[12.5px]">
      <p className="font-semibold text-rose-700">Cannot reach the Setu360 API</p>
      <p className="mt-1 text-rose-900/80">{message}</p>
      <p className="mt-2 text-[11.5px] leading-relaxed text-rose-900/60">
        Start the Go backend with <code className="font-mono">go run .</code> in{" "}
        <code className="font-mono">setu360/backend</code> (PORT=8787).
      </p>
    </div>
  );
}

export function Th({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <th
      className={`border-b border-line bg-panel/60 px-3 py-2.5 text-left text-[10.5px] font-semibold uppercase tracking-wide text-dim-2 ${className}`}
    >
      {children}
    </th>
  );
}

export function Td({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <td className={`border-b border-line px-3 py-2.5 align-middle text-[12.5px] ${className}`}>
      {children}
    </td>
  );
}

/** PageHead: title, lede and an optional action cluster. */
export function PageHead({
  title,
  lede,
  action,
  index,
}: {
  title: string;
  lede?: string;
  action?: ReactNode;
  index?: string;
}) {
  return (
    <div className="fade-up mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {index && <p className="eyebrow mb-1.5">{index}</p>}
        <h1 className="text-[22px] font-bold tracking-tight text-bright sm:text-[25px]">
          {title}
        </h1>
        {lede && (
          <p className="mt-2 max-w-3xl text-[12.5px] leading-relaxed text-dim-2">{lede}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/** Legacy ornaments from the previous design; retained as no-ops. */
export function Markers() {
  return null;
}
export function Brackets() {
  return null;
}
