"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Play } from "lucide-react";
import type { CaseData } from "@/lib/queries";
import { runAnalysis } from "@/lib/pipeline";

interface VerificationSectionProps {
  caseData: CaseData;
  showMatrix?: boolean;
  onAnalysisComplete?: () => void;
}

const SOURCE_BADGE: Record<string, { label: string; className: string }> = {
  bank: { label: "Bank", className: "bg-slate-100 text-slate-700" },
  insurance: { label: "Insurer", className: "bg-amber-50 text-amber-800" },
  cross: { label: "Cross-party", className: "bg-indigo-50 text-indigo-800" },
  fraud_agent: { label: "Fraud Agent", className: "bg-rose-50 text-rose-800" },
  compliance_agent: { label: "Compliance Agent", className: "bg-purple-50 text-purple-800" },
  manual: { label: "Manual", className: "bg-slate-100 text-slate-700" },
};

export function VerificationSection({ caseData, showMatrix = false, onAnalysisComplete }: VerificationSectionProps) {
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<{ checks: number; flagged: number } | null>(null);

  const openFindings = caseData.findings.filter((f) => !f.superseded && f.status === "open");
  const passedChecks = caseData.checks.filter((c) => c.result === "pass").length;
  const totalChecks = caseData.checks.length;
  const investigationId = (caseData.inv as { id?: string } | null)?.id;

  async function handleRunAnalysis() {
    if (!investigationId) return;
    setRunning(true);
    setRunError(null);
    setRunResult(null);
    try {
      const result = await runAnalysis(investigationId);
      setRunResult({ checks: result.checks, flagged: result.flagged });
      onAnalysisComplete?.();
    } catch (e) {
      setRunError(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Verification Results</h3>
          <p className="text-xs text-slate-500">
            Cross-document consistency checks · {passedChecks}/{totalChecks} checks passed
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              openFindings.length > 0 ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"
            }`}
          >
            {openFindings.length} {openFindings.length === 1 ? "open flag" : "open flags"}
          </span>
          {investigationId && (
            <button
              type="button"
              onClick={handleRunAnalysis}
              disabled={running}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60 transition"
            >
              {running ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {running ? "Analysing…" : "Run Analysis"}
            </button>
          )}
        </div>
      </div>

      {/* Run result / error feedback */}
      {runResult && !running && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-4 py-3">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-600" />
          <p className="text-xs font-medium text-indigo-900">
            Analysis complete — {runResult.checks} check{runResult.checks !== 1 ? "s" : ""} run,{" "}
            {runResult.flagged} flagged. Reload to see updated findings.
          </p>
        </div>
      )}
      {runError && !running && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-rose-200/80 bg-rose-50/40 px-4 py-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          <p className="text-xs font-medium text-rose-900">{runError}</p>
        </div>
      )}

      {openFindings.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-4">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-semibold text-emerald-950">All automated checks consistent</p>
            <p className="text-xs text-emerald-700">
              No open findings for{" "}
              {investigationId ?? "this investigation"}.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {openFindings.map((f) => {
            const src = SOURCE_BADGE[f.source] ?? { label: f.source, className: "bg-slate-100 text-slate-700" };
            const isCritical = f.severity === "critical" || f.severity === "high";
            const conflicts = (Array.isArray(f.conflicting_values) ? f.conflicting_values : []) as {
              source: string;
              value: string;
            }[];
            return (
              <article
                key={f.id}
                className={`rounded-xl border p-4 ${
                  isCritical ? "border-rose-200/90 bg-rose-50/25" : "border-amber-200/90 bg-amber-50/25"
                }`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isCritical ? "text-rose-600" : "text-amber-600"
                      }`}
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">{f.title}</h4>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${src.className}`}>
                          {src.label}
                        </span>
                      </div>
                      {f.description && (
                        <p className="text-xs font-medium text-slate-800">{f.description}</p>
                      )}
                      {conflicts.length > 0 && (
                        <p className="text-xs text-slate-500">
                          Conflict:{" "}
                          {conflicts.map((c) => `${c.source}: ${c.value}`).join(" vs ")}
                        </p>
                      )}
                      {f.recommended_action && (
                        <p className="text-xs text-slate-400 italic">→ {f.recommended_action}</p>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showMatrix && caseData.checks.length > 0 && (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">Verification Checks</h4>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Check</th>
                  <th className="px-4 py-2.5">Service</th>
                  <th className="px-4 py-2.5">Result</th>
                  <th className="px-4 py-2.5">Explanation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {caseData.checks.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{c.title}</td>
                    <td className="px-4 py-2.5 text-slate-600">{c.service}</td>
                    <td className="px-4 py-2.5">
                      {c.result === "pass" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Pass
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {c.result}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{c.explanation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
