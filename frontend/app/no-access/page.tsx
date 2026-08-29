"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Lock } from "lucide-react";
import { ROLE_LABEL, type Role } from "@/lib/auth/roles";
import { Card, PageHead } from "@/components/ui";

interface Denial {
  path: string;
  role: Role;
  scope?: string;
}

const REASON: Record<string, string> = {
  "/upload":
    "Submitting evidence is restricted to accounts that file data for a ULB. Auditor accounts are read-only by design, so the trail cannot be altered by the people checking it.",
};

export default function NoAccessPage() {
  const [denial, setDenial] = useState<Denial | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const path = params.get("path");
    if (!path) return;
    setDenial({
      path,
      role: (params.get("role") as Role) ?? "viewer",
      scope: params.get("scope") ?? undefined,
    });
  }, []);

  const scoped = denial?.path.startsWith("/ulb/") && denial.scope;

  return (
    <div>
      <PageHead
        index="Access"
        title="Not available on this account"
        lede="Setu360 scopes what each role can open. This is enforced on the server, so the restriction holds even if the interface is bypassed."
      />

      <Card>
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-rose-50 text-rose-600">
            <Lock size={18} />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-bright">
              {denial ? (
                <>
                  <span className="font-mono text-[12px]">{denial.path}</span> is outside the{" "}
                  {ROLE_LABEL[denial.role]} scope
                </>
              ) : (
                "That page is outside your role's scope"
              )}
            </p>
            <p className="mt-2 max-w-2xl text-[12px] leading-relaxed text-dim-2">
              {scoped
                ? "Commissioner accounts see the scorecard for their own ULB. State-wide pages such as the dashboard, comparative analytics and the alerts queue remain open, because benchmarking only makes sense against peers."
                : (denial && REASON[denial.path]) ??
                  "Your account does not carry the permission this page requires."}
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              {scoped && (
                <Link href={`/ulb/${denial!.scope}`} className="btn btn-accent btn-sm">
                  Open my ULB scorecard <ArrowRight size={13} />
                </Link>
              )}
              <Link href="/dashboard" className="btn btn-line btn-sm">
                Back to dashboard
              </Link>
              <Link href="/alerts" className="btn btn-line btn-sm">
                Open alerts
              </Link>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
