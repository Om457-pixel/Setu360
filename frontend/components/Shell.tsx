"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BadgeCheck,
  Banknote,
  Building2,
  ChevronDown,
  CircleHelp,
  GaugeCircle,
  GitCompareArrows,
  Landmark,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Search,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import CookieNotice from "./CookieNotice";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/municipalities", label: "Municipalities", icon: Building2 },
  { href: "/compare", label: "Comparative Analytics", icon: GitCompareArrows },
  { href: "/funds", label: "Fund to Outcome", icon: Banknote },
  { href: "/map", label: "Geo Visualization", icon: MapIcon },
  { href: "/integrity", label: "Data Integrity", icon: BadgeCheck },
  { href: "/govdata", label: "Government Data", icon: Landmark },
  { href: "/copilot", label: "Policy Copilot", icon: MessageSquare, tag: "AI" },
];

export function Wordmark({
  size = "base",
  lockup = false,
  onDark = false,
}: {
  size?: "base" | "lg";
  lockup?: boolean;
  onDark?: boolean;
}) {
  if (lockup) {
    const h = size === "lg" ? 44 : 34;
    return (
      <Image
        src="/logo.png"
        alt="Setu360"
        width={Math.round(h * 4.948)}
        height={h}
        priority
        style={{ height: h, width: "auto" }}
      />
    );
  }

  const px = size === "lg" ? 36 : 30;
  return (
    <span className="flex items-center gap-2.5">
      <Image
        src="/logo-mark.png"
        alt=""
        width={px}
        height={px}
        priority
        aria-hidden
        className="flex-none"
      />
      <span className="leading-none">
        <span
          className={`block text-[16px] font-bold tracking-tight ${
            onDark ? "text-white" : "text-bright"
          }`}
        >
          Setu360
        </span>
        <span
          className={`mt-1 block text-[9px] font-medium uppercase tracking-[0.14em] ${
            onDark ? "text-white/55" : "text-dim-3"
          }`}
        >
          Development. Connected.
        </span>
      </span>
    </span>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-screen">
      {/* ---------------- sidebar ---------------- */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col bg-gradient-to-b from-nav to-nav-2 transition-transform lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="px-5 py-5">
          <Link href="/" aria-label="Setu360 home" onClick={() => setOpen(false)}>
            <Wordmark onDark />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
          {nav.map(({ href, label, icon: Icon, tag }) => {
            const active = path === href || path.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className={`nav-item ${active ? "nav-item-active" : ""}`}
              >
                <Icon size={17} strokeWidth={active ? 2.2 : 1.8} className="flex-none" />
                <span className="flex-1 truncate">{label}</span>
                {tag && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wide ${
                      active ? "bg-white/20 text-white" : "bg-brand/20 text-brand-2"
                    }`}
                  >
                    {tag}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* AI insight promo, mirrors the reference's sidebar card */}
        <div className="mx-3 mb-3 rounded-xl border border-white/10 bg-white/[0.07] p-3.5">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-brand-2">
            <Sparkles size={12} /> AI Insight
          </p>
          <p className="mt-2 text-[11.5px] leading-relaxed text-white/70">
            12 ULB trajectories are losing ground against their own peer cohort.
          </p>
          <Link
            href="/copilot"
            onClick={() => setOpen(false)}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-[11px] font-semibold text-white transition hover:bg-white/20"
          >
            View Insight <span aria-hidden>&rarr;</span>
          </Link>
        </div>

        <div className="nav-dots" aria-hidden />
      </aside>

      {open && (
        <button
          onClick={() => setOpen(false)}
          aria-label="Close navigation"
          className="fixed inset-0 z-40 bg-bright/40 lg:hidden"
        />
      )}

      {/* ---------------- main ---------------- */}
      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-30 border-b border-line bg-panel-2/90 backdrop-blur">
          <div className="flex h-[62px] items-center gap-3 px-4 lg:px-6">
            <button
              onClick={() => setOpen((v) => !v)}
              aria-label="Toggle navigation"
              className="grid h-9 w-9 flex-none place-items-center rounded-lg text-dim transition hover:bg-panel hover:text-bright"
            >
              <Menu size={19} />
            </button>

            <div className="relative mx-auto hidden w-full max-w-[420px] sm:block">
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim-3"
              />
              <input
                className="search"
                placeholder="Search municipalities, KPIs..."
                aria-label="Search"
              />
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <Link
                href="/integrity"
                aria-label="Alerts"
                className="relative grid h-9 w-9 place-items-center rounded-lg text-dim transition hover:bg-panel hover:text-bright"
              >
                <GaugeCircle size={18} />
                <span className="absolute right-1.5 top-1.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-rose-500 text-[8px] font-bold text-white">
                  4
                </span>
              </Link>
              <a
                href="https://github.com"
                onClick={(e) => e.preventDefault()}
                aria-label="Help"
                className="hidden h-9 w-9 place-items-center rounded-lg text-dim transition hover:bg-panel hover:text-bright sm:grid"
              >
                <CircleHelp size={18} />
              </a>

              <div className="ml-1 flex items-center gap-2.5 border-l border-line pl-3">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-brand text-[12px] font-bold text-white">
                  VX
                </span>
                <span className="hidden leading-tight sm:block">
                  <span className="block text-[12.5px] font-semibold text-bright">
                    Team VisionX
                  </span>
                  <span className="block text-[10.5px] text-dim-2">State Administrator</span>
                </span>
                <ChevronDown size={15} className="hidden text-dim-3 sm:block" />
              </div>
            </div>
          </div>
        </header>

        <main className="px-4 py-5 lg:px-6 lg:py-6">{children}</main>

        <footer className="border-t border-line px-4 py-5 lg:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-[11px] text-dim-2">
              <TrendingUp size={13} className="text-brand" />
              Setu360 prototype &middot; built by{" "}
              <span className="font-semibold text-bright">Team VisionX</span>
            </p>
            <p className="max-w-[640px] text-[10.5px] leading-relaxed text-dim-3">
              <span className="font-semibold text-dim-2">Modelled data.</span>{" "}
              Indicator values are calibrated to published national ranges for
              demonstration and are not transcribed from the official indices.
              Verified government figures, with sources, are on the{" "}
              <Link href="/govdata" className="underline hover:text-brand-3">
                Government Data
              </Link>{" "}
              page.
            </p>
          </div>
        </footer>
      </div>

      <CookieNotice />
    </div>
  );
}
