"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  Building2,
  ChevronDown,
  CircleHelp,
  GaugeCircle,
  GitCompareArrows,
  LayoutDashboard,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Search,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Upload,
} from "lucide-react";
import { useApi, type Overview } from "@/lib/api";
import type { Permissions } from "@/lib/auth/roles";
import CookieNotice from "./CookieNotice";

const nav = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/municipalities", label: "Municipalities", icon: Building2 },
  { href: "/compare", label: "Comparative Analytics", icon: GitCompareArrows },
  { href: "/plan", label: "Scenario Planner", icon: SlidersHorizontal, tag: "NEW" },
  { href: "/funds", label: "Fund to Outcome", icon: Banknote },
  { href: "/map", label: "Geo Visualization", icon: MapIcon },
  { href: "/integrity", label: "Data Integrity", icon: BadgeCheck },
  { href: "/alerts", label: "Alerts", icon: AlertTriangle },
  { href: "/copilot", label: "Policy Copilot", icon: MessageSquare, tag: "AI" },
  { href: "/upload", label: "Data Upload", icon: Upload, tag: "NEW" },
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

interface SessionInfo {
  authConfigured: boolean;
  authenticated: boolean;
  user: {
    username: string;
    displayName: string;
    role: string;
    municipalityId?: string;
  } | null;
  permissions: Permissions | null;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SS";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json() as Promise<SessionInfo>)
      .then((info) => {
        if (live) setSession(info);
      })
      .catch(() => {
        if (live) setSession(null);
      });
    return () => {
      live = false;
    };
  }, [path]);

  const signOut = async () => {
    setAccountOpen(false);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    setSession((current) =>
      current ? { ...current, authenticated: false, user: null } : current,
    );
    router.replace("/login");
    router.refresh();
  };
  // The bell badge should match the dashboard's "areas needing attention" count.
  const { data: overview } = useApi<Overview>("/overview");
  const openAlerts = overview
    ? overview.earlyWarnings + overview.anomalies.total
    : null;

  const runSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const needle = query.trim();
    router.push(needle ? `/municipalities?q=${encodeURIComponent(needle)}` : "/municipalities");
  };

  // The sign-in screen owns the full viewport, without the workspace chrome.
  if (path === "/login") return <>{children}</>;

  const user = session?.user ?? null;
  const permissions = session?.permissions ?? null;
  const showSignIn = session?.authConfigured === true && !session.authenticated;
  // Hide what the account cannot open; the middleware enforces the same rules.
  const visibleNav = nav.filter((item) => {
    if (item.href === "/upload") return permissions === null || permissions.canUpload;
    return true;
  });
  const scopeId = permissions?.scopeMunicipalityId;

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
          {scopeId && (
            <Link
              href={`/ulb/${scopeId}`}
              onClick={() => setOpen(false)}
              className={`nav-item ${path === `/ulb/${scopeId}` ? "nav-item-active" : ""}`}
            >
              <Building2 size={17} strokeWidth={1.8} className="flex-none" />
              <span className="flex-1 truncate">My ULB</span>
              <span className="rounded bg-white/15 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white">
                SCOPE
              </span>
            </Link>
          )}
          {visibleNav.map(({ href, label, icon: Icon, tag }) => {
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

            <form
              role="search"
              onSubmit={runSearch}
              className="relative mx-auto hidden w-full max-w-[420px] sm:block"
            >
              <Search
                size={14}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim-3"
              />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="search"
                placeholder="Search municipalities, districts..."
                aria-label="Search municipalities"
              />
              <button type="submit" className="sr-only">
                Search
              </button>
            </form>

            <div className="ml-auto flex items-center gap-1.5">
              <Link
                href="/alerts"
                aria-label={
                  openAlerts === null ? "Alerts" : `Alerts, ${openAlerts} open`
                }
                title="Areas needing attention"
                className="relative grid h-9 w-9 place-items-center rounded-lg text-dim transition hover:bg-panel hover:text-bright"
              >
                <GaugeCircle size={18} />
                {openAlerts !== null && openAlerts > 0 && (
                  <span className="absolute -right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[8px] font-bold text-white">
                    {openAlerts > 99 ? "99+" : openAlerts}
                  </span>
                )}
              </Link>
              <Link
                href="/copilot"
                aria-label="Help and guidance"
                title="Ask the policy copilot"
                className="hidden h-9 w-9 place-items-center rounded-lg text-dim transition hover:bg-panel hover:text-bright sm:grid"
              >
                <CircleHelp size={18} />
              </Link>

              {showSignIn ? (
                <Link href="/login" className="btn btn-accent btn-sm ml-1">
                  <LogIn size={13} /> Sign in
                </Link>
              ) : (
                <div className="relative ml-1 border-l border-line pl-3">
                  <button
                    type="button"
                    onClick={() => setAccountOpen((value) => !value)}
                    aria-expanded={accountOpen}
                    aria-haspopup="menu"
                    className="flex items-center gap-2.5 rounded-lg py-1 pl-1 pr-1.5 transition hover:bg-panel"
                  >
                    <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-brand text-[12px] font-bold text-white">
                      {initials(user?.displayName ?? "Team VisionX")}
                    </span>
                    <span className="hidden leading-tight text-left sm:block">
                      <span className="block text-[12.5px] font-semibold text-bright">
                        {user?.displayName ?? "Team VisionX"}
                      </span>
                      <span className="block text-[10.5px] text-dim-2">
                        {user?.role ?? "Prototype access"}
                      </span>
                    </span>
                    <ChevronDown size={15} className="hidden text-dim-3 sm:block" />
                  </button>

                  {accountOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-[calc(100%+6px)] z-40 w-56 rounded-xl border border-line bg-panel-2 p-1.5 shadow-lg"
                    >
                      <p className="px-2.5 py-2 text-[10.5px] leading-relaxed text-dim-2">
                        {user ? (
                          <>
                            Signed in as{" "}
                            <span className="font-mono text-dim">{user.username}</span>
                            {permissions && (
                              <span className="mt-1 block text-dim-3">
                                {permissions.canUpload ? "Can submit evidence" : "Read-only"}
                                {scopeId ? ` · scoped to ${scopeId}` : " · state-wide"}
                              </span>
                            )}
                          </>
                        ) : (
                          "No session. Sign-in is not configured on this deployment."
                        )}
                      </p>
                      {user ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={signOut}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-semibold text-rose-600 transition hover:bg-rose-50"
                        >
                          <LogOut size={14} /> Sign out
                        </button>
                      ) : (
                        <Link
                          href="/login"
                          role="menuitem"
                          onClick={() => setAccountOpen(false)}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-semibold text-brand transition hover:bg-brand/5"
                        >
                          <LogIn size={14} /> Go to sign-in
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              )}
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
              Indicator values are calibrated to published national ranges for
              demonstration and are not transcribed from the official indices.
            </p>
          </div>
        </footer>
      </div>

      <CookieNotice />
    </div>
  );
}
