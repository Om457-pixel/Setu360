"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, Eye, EyeOff, Loader, LogIn, ShieldCheck } from "lucide-react";

interface SessionInfo {
  authConfigured: boolean;
  authenticated: boolean;
  guestAvailable: boolean;
}

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export default function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [guestAvailable, setGuestAvailable] = useState(false);

  useEffect(() => {
    let live = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((response) => response.json() as Promise<SessionInfo>)
      .then((info) => {
        if (!live) return;
        setConfigured(info.authConfigured);
        setGuestAvailable(info.guestAvailable === true);
      })
      .catch(() => {
        if (live) setConfigured(null);
      });
    return () => {
      live = false;
    };
  }, []);

  const enterAsGuest = async () => {
    setGuestBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/guest", { method: "POST" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Guest access is unavailable right now.");
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch {
      setError("Could not reach the sign-in service. Check your connection.");
    } finally {
      setGuestBusy(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Sign-in failed. Please try again.");
        setPassword("");
        return;
      }
      const target = safeNext(new URLSearchParams(window.location.search).get("next"));
      router.replace(target);
      router.refresh();
    } catch {
      setError("Could not reach the sign-in service. Check your connection.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {configured === false && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[11.5px] text-amber-900">
          <AlertTriangle size={15} className="mt-0.5 flex-none text-amber-600" />
          <span>
            Sign-in is not configured on this deployment. An operator needs to set
            <code className="mx-1 font-mono">SETU360_SESSION_SECRET</code> and
            <code className="mx-1 font-mono">SETU360_USERS</code>.
          </span>
        </div>
      )}

      <div>
        <label htmlFor="username" className="block text-[12px] font-semibold text-bright">
          Username
        </label>
        <input
          id="username"
          name="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={120}
          className="field mt-1.5 w-full"
          placeholder="commissioner.pmc"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-[12px] font-semibold text-bright">
          Password
        </label>
        <div className="relative mt-1.5">
          <input
            id="password"
            name="password"
            type={reveal ? "text" : "password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            maxLength={200}
            className="field w-full pr-10"
            placeholder="••••••••••••"
          />
          <button
            type="button"
            onClick={() => setReveal((value) => !value)}
            aria-label={reveal ? "Hide password" : "Show password"}
            className="absolute right-1 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-dim-2 transition hover:bg-panel hover:text-bright"
          >
            {reveal ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[11.5px] text-rose-900"
        >
          <AlertTriangle size={15} className="mt-0.5 flex-none text-rose-600" />
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting || configured === false}
        className="btn btn-accent w-full disabled:opacity-60"
      >
        {submitting ? (
          <>
            <Loader size={15} className="animate-spin" /> Signing in…
          </>
        ) : (
          <>
            <LogIn size={15} /> Sign in
          </>
        )}
      </button>

      {guestAvailable && (
        <>
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-[10.5px] font-semibold uppercase tracking-wide text-dim-3">
              or
            </span>
            <span className="h-px flex-1 bg-line" />
          </div>
          <button
            type="button"
            onClick={enterAsGuest}
            disabled={guestBusy || submitting}
            className="btn btn-line w-full disabled:opacity-60"
          >
            {guestBusy ? (
              <>
                <Loader size={15} className="animate-spin" /> Opening…
              </>
            ) : (
              <>
                <Eye size={15} /> Explore as guest (read-only)
              </>
            )}
          </button>
          <p className="text-[10.5px] leading-relaxed text-dim-3">
            Guest sessions see every benchmarking page and all 19 ULBs, cannot submit
            evidence, and expire after 2 hours.
          </p>
        </>
      )}

      <p className="flex items-start gap-2 text-[10.5px] leading-relaxed text-dim-3">
        <ShieldCheck size={13} className="mt-0.5 flex-none text-dim-3" />
        Credentials are verified server-side against a PBKDF2 hash. The session is an
        HttpOnly, signed cookie that expires after 8 hours.
      </p>
    </form>
  );
}
