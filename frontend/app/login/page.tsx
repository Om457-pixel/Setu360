import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, Layers, ShieldCheck, TrendingUp, UserPlus } from "lucide-react";
import LoginForm from "@/components/LoginForm";
import { Wordmark } from "@/components/Shell";

export const metadata: Metadata = {
  title: "Sign in · Setu360",
  description: "Sign in to the Setu360 municipal benchmarking workspace.",
};

const highlights = [
  {
    icon: <Layers size={15} />,
    title: "Explainable scores",
    body: "Every composite decomposes to the indicator that caused the gap.",
  },
  {
    icon: <BadgeCheck size={15} />,
    title: "Tamper-evident filings",
    body: "Ed25519 signatures are verified before a number is ranked.",
  },
  {
    icon: <TrendingUp size={15} />,
    title: "Early warnings",
    body: "Trajectories are projected against a moving peer median.",
  },
];

const roles = [
  {
    role: "State Administrator",
    body: "Full state-wide view, can submit evidence for any ULB and verify filings.",
  },
  {
    role: "ULB Commissioner",
    body: "Submits evidence for one municipality and opens only that scorecard; benchmarking pages stay open so peers remain comparable.",
  },
  {
    role: "Auditor",
    body: "Reads everything and runs signature verification, but cannot submit — so the trail cannot be altered by whoever checks it.",
  },
];

export default function LoginPage() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* brand panel */}
      <div className="relative hidden flex-col justify-between bg-gradient-to-b from-nav to-nav-2 p-10 lg:flex">
        <Link href="/" aria-label="Setu360 home">
          <Wordmark size="lg" onDark />
        </Link>

        <div>
          <h2 className="max-w-[420px] text-[28px] font-bold leading-tight tracking-tight text-white">
            Making every urban local body
            <span className="text-brand-2"> comparable.</span>
          </h2>
          <p className="mt-3 max-w-[440px] text-[12.5px] leading-relaxed text-white/65">
            Standardised across sectors, ranked inside fair population cohorts,
            screened for gaming, and explained down to the indicator.
          </p>

          <ul className="mt-7 space-y-3.5">
            {highlights.map((item) => (
              <li key={item.title} className="flex items-start gap-3">
                <span className="mt-0.5 grid h-7 w-7 flex-none place-items-center rounded-lg bg-white/10 text-brand-2">
                  {item.icon}
                </span>
                <span>
                  <span className="block text-[12.5px] font-semibold text-white">
                    {item.title}
                  </span>
                  <span className="block text-[11.5px] leading-relaxed text-white/60">
                    {item.body}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="text-[10.5px] text-white/45">
          Setu360 prototype · Team VisionX · Maharashtra pilot
        </p>
        <div className="nav-dots absolute inset-x-0 bottom-0" aria-hidden />
      </div>

      {/* form panel */}
      <div className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[400px]">
          <div className="lg:hidden">
            <Link href="/" aria-label="Setu360 home">
              <Wordmark />
            </Link>
          </div>

          <span className="mt-8 inline-flex items-center gap-1.5 rounded-full border border-brand/25 bg-brand/10 px-2.5 py-1 text-[10.5px] font-semibold text-brand-3 lg:mt-0">
            <ShieldCheck size={12} /> Administrator access
          </span>
          <h1 className="mt-3 text-[24px] font-bold tracking-tight text-bright">
            Sign in to Setu360
          </h1>
          <p className="mt-1.5 text-[12.5px] leading-relaxed text-dim-2">
            The benchmarking workspace is restricted to state and ULB officials.
            Public pages remain open without an account.
          </p>

          <div className="mt-6">
            <LoginForm />
          </div>

          <div className="mt-6 border-t border-line pt-4">
            <p className="flex items-center gap-1.5 text-[12px] font-semibold text-bright">
              <UserPlus size={14} className="text-brand" /> Need an account?
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-dim-2">
              Setu360 does not offer self-registration. Accounts represent verified
              officials and are provisioned by the State Urban Development Department, the
              same way access to MoHUA index portals is issued today. Ask your department
              nodal officer to raise a request.
            </p>

            <dl className="mt-3 space-y-2">
              {roles.map((item) => (
                <div key={item.role} className="rounded-lg border border-line bg-panel/60 px-3 py-2">
                  <dt className="text-[11.5px] font-semibold text-bright">{item.role}</dt>
                  <dd className="mt-0.5 text-[10.5px] leading-relaxed text-dim-2">
                    {item.body}
                  </dd>
                </div>
              ))}
            </dl>

            <p className="mt-3 text-[11.5px] text-dim-2">
              Only browsing?{" "}
              <Link href="/" className="font-semibold text-brand hover:underline">
                The public overview
              </Link>{" "}
              needs no account.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
