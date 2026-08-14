"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, KeyRound, ShieldAlert, XCircle } from "lucide-react";
import {
  apiPost,
  useApi,
  type AnomalyFlag,
  type Submission,
  type VerifyResult,
} from "@/lib/api";
import {
  Badge,
  Card,
  ErrorBox,
  Loading,
  PageHead,
  Stat,
  Td,
  Th,
} from "@/components/ui";
import { severityTone } from "@/lib/format";

interface SubmissionsResponse {
  stats: {
    totalSubmissions: number;
    signedShare: number;
    algorithm: string;
    pqcReady: string;
    registeredKeys: number;
  };
  submissions: Submission[];
}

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

/** bumpFirstValue nudges one number in the payload — the live tamper demo. */
function bumpFirstValue(payload: string): string {
  try {
    const obj = JSON.parse(payload) as { values: Record<string, number> };
    const key = Object.keys(obj.values)[0];
    obj.values[key] = Math.round((obj.values[key] + 12) * 10) / 10;
    return JSON.stringify(obj);
  } catch {
    return payload;
  }
}

export default function IntegrityPage() {
  const { data: subs, error } = useApi<SubmissionsResponse>("/integrity/submissions");
  const { data: anom } = useApi<AnomalyResponse>("/anomalies");
  const [selected, setSelected] = useState<string>("");
  const [payload, setPayload] = useState("");
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [busy, setBusy] = useState(false);

  const current = useMemo(
    () => subs?.submissions.find((s) => s.id === selected) ?? null,
    [subs, selected],
  );

  useEffect(() => {
    if (!subs || selected) return;
    const first = subs.submissions.find((s) => s.municipalityId === "mh-csmc" && s.sector === "sanitation");
    const pick = first ?? subs.submissions[0];
    if (pick) {
      setSelected(pick.id);
      setPayload(pick.payloadJson);
    }
  }, [subs, selected]);

  useEffect(() => {
    if (current) {
      setPayload(current.payloadJson);
      setResult(null);
    }
  }, [current]);

  const verify = async (body: string | undefined) => {
    if (!current) return;
    setBusy(true);
    try {
      setResult(
        await apiPost<VerifyResult>("/integrity/verify", {
          submissionId: current.id,
          payload: body ?? "",
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  if (error) return <ErrorBox message={error} />;
  if (!subs) return <Loading label="Loading signed submissions" />;

  return (
    <div className="space-y-6">
      <PageHead
        title="Data integrity"
        lede="Two defences sit between a ULB's filing and its score. Signatures prove nobody altered the data after it was certified. Statistical screening catches implausible numbers even when they are correctly signed."
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Signed submissions" value={subs.stats.totalSubmissions} sub={`${subs.stats.registeredKeys} registered ULB keys`} />
        <Stat label="Signature algorithm" value={subs.stats.algorithm} sub="digest signed at submission" tone="text-brand-3" />
        <Stat
          label="Anomaly flags"
          value={anom?.summary.total ?? "—"}
          sub={`${anom?.summary.high ?? 0} high severity`}
          tone="text-brand-3"
        />
        <Stat
          label="Series screened"
          value={anom?.summary.screenedSeries ?? "—"}
          sub="every ULB × indicator time series"
        />
      </div>

      <Card
        title="Signature verification"
        subtitle="Pick a filing, edit the payload, and watch the signature fail. This is the whole argument for tamper-evident scoring."
      >
        <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-widest text-dim-2">
              Submission
            </label>
            <select
              value={selected}
              onChange={(e) => setSelected(e.target.value)}
              className="field w-full"
            >
              {subs.submissions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id}
                </option>
              ))}
            </select>

            {current && (
              <dl className="mt-4 space-y-2 text-[11px]">
                <div>
                  <dt className="text-dim-2">Filed</dt>
                  <dd className="text-text">{current.submittedAt}</dd>
                </div>
                <div>
                  <dt className="text-dim-2">Public key</dt>
                  <dd className="break-all font-mono text-dim">{current.publicKey}</dd>
                </div>
                <div>
                  <dt className="text-dim-2">Signed digest</dt>
                  <dd className="break-all font-mono text-dim">{current.payloadHash}</dd>
                </div>
                <div>
                  <dt className="text-dim-2">Post-quantum path</dt>
                  <dd className="text-dim">{current.pqcReady}</dd>
                </div>
              </dl>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-widest text-dim-2">
              Signed payload (editable)
            </label>
            <textarea
              value={payload}
              onChange={(e) => setPayload(e.target.value)}
              rows={9}
              spellCheck={false}
              className="field w-full leading-relaxed"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => verify(undefined)}
                disabled={busy}
                className="btn btn-line disabled:opacity-45"
              >
                Verify as filed
              </button>
              <button
                onClick={() => {
                  const t = bumpFirstValue(payload);
                  setPayload(t);
                  verify(t);
                }}
                disabled={busy}
                className="btn btn-accent disabled:opacity-45"
              >
                Tamper and verify
              </button>
              <button
                onClick={() => verify(payload)}
                disabled={busy}
                className="btn btn-line disabled:opacity-45"
              >
                Verify my edit
              </button>
            </div>

            {result && (
              <div
                className={`mt-4 border p-4 ${
                  result.signatureValid
                    ? "border-teal-700/30 bg-teal-600/[0.07]"
                    : "border-brand/40 bg-brand/5"
                }`}
              >
                <p className="flex items-center gap-2 text-sm font-bold">
                  {result.signatureValid ? (
                    <CheckCircle2 size={17} className="text-emerald-700" />
                  ) : (
                    <XCircle size={17} className="text-brand-3" />
                  )}
                  <span className={result.signatureValid ? "text-emerald-700" : "text-brand-3"}>
                    {result.verdict}
                  </span>
                </p>
                <p className="mt-2 text-xs leading-relaxed text-dim">{result.explanation}</p>
                <div className="mt-3 grid gap-2 text-[11px] sm:grid-cols-2">
                  <p className="break-all">
                    <span className="text-dim-2">Signed digest: </span>
                    <span className="font-mono text-dim">{result.storedHash}</span>
                  </p>
                  <p className="break-all">
                    <span className="text-dim-2">Computed digest: </span>
                    <span className={`font-mono ${result.hashMatches ? "text-emerald-700" : "text-rose-600"}`}>
                      {result.computedHash}
                    </span>
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      {anom && (
        <Card
          title="Anti-gaming screen"
          subtitle="Flags raised by statistical screening, worst first. A correctly signed number can still be wrong."
          right={
            <div className="flex gap-2">
              {Object.entries(anom.summary.byType).map(([k, v]) => (
                <Badge key={k}>
                  {k.replace(/_/g, " ")} {v}
                </Badge>
              ))}
            </div>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <Th>Severity</Th>
                  <Th>ULB</Th>
                  <Th>Indicator</Th>
                  <Th className="text-right">Year</Th>
                  <Th className="text-right">Movement</Th>
                  <Th>Why it was flagged</Th>
                </tr>
              </thead>
              <tbody>
                {anom.flags.map((f, i) => (
                  <tr key={i} className="hover:bg-panel">
                    <Td>
                      <Badge tone={severityTone[f.severity]}>
                        <ShieldAlert size={11} /> {f.severity}
                      </Badge>
                    </Td>
                    <Td>
                      <Link
                        href={`/ulb/${f.municipalityId}`}
                        className="font-semibold text-bright hover:text-brand-3"
                      >
                        {f.municipality}
                      </Link>
                    </Td>
                    <Td className="text-dim">
                      {f.indicator}
                      <p className="text-[11px] text-dim-3">{f.type.replace(/_/g, " ")}</p>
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
                    <Td className="max-w-md">
                      <p className="text-xs leading-relaxed text-dim">{f.rationale}</p>
                      <p className="mt-1 text-xs font-semibold text-brand-3">{f.action}</p>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card title="How the trust layer works">
        <div className="grid gap-4 md:grid-cols-3 text-xs leading-relaxed text-dim-2">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-text">
              <KeyRound size={15} className="text-brand-3" /> Sign at source
            </p>
            <p className="mt-2">
              Each ULB holds its own keypair. The commissioner&apos;s filing is
              hashed and signed inside the ULB&apos;s environment, so the private
              key never reaches Setu360.
            </p>
          </div>
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-text">
              <ShieldAlert size={15} className="text-amber-700" /> Screen before scoring
            </p>
            <p className="mt-2">
              Movement beyond an indicator&apos;s plausible band, capital gains
              without matching capital spend, and zero-variance filings are all
              flagged before the number reaches a ranking.
            </p>
          </div>
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-text">
              <CheckCircle2 size={15} className="text-brand-3" /> Stay quantum-ready
            </p>
            <p className="mt-2">
              Signing sits behind an interface, so moving from Ed25519 to
              ML-DSA (Dilithium) is a key-rotation exercise, not a rewrite.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
