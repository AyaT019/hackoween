"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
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

const SEV_BADGE: Record<string, string> = {
  critical: "bg-rose-100 text-rose-900 ring-1 ring-rose-300",
  high: "bg-rose-50 text-rose-700",
  medium: "bg-amber-50 text-amber-700",
  low: "bg-slate-100 text-slate-600",
};

export function VerificationSection({
  caseData,
  showMatrix = false,
  onAnalysisComplete,
}: VerificationSectionProps) {
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [runResult, setRunResult] = useState<{
    checks: number;
    flagged: number;
    fraudOk: boolean;
    compOk: boolean;
    explOk: boolean;
  } | null>(null);
  const [expandedFinding, setExpandedFinding] = useState<string | null>(null);

  const openFindings = caseData.findings.filter((f) => !f.superseded && f.status === "open");
  const passedChecks = caseData.checks.filter((c) => c.result === "pass").length;
  const totalChecks = caseData.checks.length;
  const investigationId = (caseData.inv as { id?: string } | null)?.id;

  const latestRun = caseData.runs[0] ?? null;
  const fraudRun = caseData.runs.find((r) => (r as { agent?: string }).agent === "fraud");
  const compRun = caseData.runs.find((r) => (r as { agent?: string }).agent === "compliance");
  const explRun = caseData.runs.find((r) => (r as { agent?: string }).agent === "explanation");

  async function handleRunAnalysis() {
    if (!investigationId) return;
    setRunning(true);
    setRunError(null);
    setRunResult(null);
    try {
      const result = await runAnalysis(investigationId);
      setRunResult({
        checks: result.checks,
        flagged: result.flagged,
        fraudOk: result.fraudOk,
        compOk: result.compOk,
        explOk: result.explOk,
      });
      onAnalysisComplete?.();
    } catch (e) {
      const raw = e instanceof Error ? e.message : "Analysis failed";
      const safeMsg = /lovable|SUPABASE_SERVICE_ROLE_KEY/i.test(raw)
        ? "AI pipeline service is currently unavailable — you can still manage cases, documents, and decisions normally."
        : raw;
      setRunError(safeMsg);
    } finally {
      setRunning(false);
    }
  }

  const explanationFor = (findingId: string) =>
    caseData.explanations.find(
      (ex) => (ex as { finding_id?: string }).finding_id === findingId
    );

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Verification &amp; AI Analysis</h3>
          <p className="text-xs text-slate-500">
            Cross-document consistency checks &amp; RAG-grounded AI agents · {passedChecks}/{totalChecks} checks passed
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

      {/* Live progress */}
      {running && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-4 py-3">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
          <div>
            <p className="text-xs font-medium text-indigo-900">Running 3 AI agents + Policy RAG…</p>
            <p className="text-[11px] text-indigo-600 mt-0.5">
              Fraud Detection → Compliance Assessment → Explanation Agent (20–40s).
            </p>
          </div>
        </div>
      )}

      {/* Run result / error feedback */}
      {runResult && !running && (
        <div className="mb-4 rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-4 py-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" />
            <div className="flex-1">
              <p className="text-xs font-semibold text-indigo-900">
                Analysis complete — {runResult.checks} check{runResult.checks !== 1 ? "s" : ""} run,{" "}
                {runResult.flagged} flagged.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {[
                  { label: "Fraud Agent", ok: runResult.fraudOk },
                  { label: "Compliance Agent", ok: runResult.compOk },
                  { label: "Explanation Agent", ok: runResult.explOk },
                ].map(({ label, ok }) => (
                  <span
                    key={label}
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                    }`}
                  >
                    {ok ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                    {label}
                  </span>
                ))}
              </div>
              {(!runResult.fraudOk || !runResult.compOk || !runResult.explOk) && (
                <p className="mt-2 text-[11px] text-amber-800">
                  Note: One or more AI agents could not complete (API key expired, quota reached, or rate-limited). Deterministic checks were saved and the rest of the site continues working normally.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {runError && !running && (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 px-4 py-3">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs font-medium text-amber-900">{runError}</p>
        </div>
      )}

      {/* Agent Run Status Pills */}
      {latestRun && !runResult && (
        <div className="mb-4 flex flex-wrap gap-2">
          {[
            { run: fraudRun, label: "Fraud Agent" },
            { run: compRun, label: "Compliance Agent" },
            { run: explRun, label: "Explanation Agent" },
          ].map(({ run, label }) => {
            if (!run) return null;
            const r = run as { status?: string };
            const ok = r.status === "completed";
            const failed = r.status === "failed";
            return (
              <span
                key={label}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  ok
                    ? "bg-emerald-50 text-emerald-700"
                    : failed
                    ? "bg-rose-50 text-rose-700"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {ok ? <ShieldCheck className="h-3 w-3" /> : failed ? <ShieldAlert className="h-3 w-3" /> : null}
                {label}: {r.status ?? "unknown"}
              </span>
            );
          })}
        </div>
      )}

      {openFindings.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-4">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-semibold text-emerald-950">All automated checks consistent</p>
            <p className="text-xs text-emerald-700">
              No open findings for {investigationId ?? "this investigation"}.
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
            const citations = (Array.isArray((f as { policy_citations?: unknown }).policy_citations)
              ? (f as { policy_citations: { title: string; version: number; section: string; page?: number | null; excerpt?: string }[] }).policy_citations
              : []);
            const sevClass = SEV_BADGE[f.severity ?? "low"] ?? "bg-slate-100 text-slate-600";
            const explanation = explanationFor(f.id);
            const isExpanded = expandedFinding === f.id;

            return (
              <article
                key={f.id}
                className={`rounded-xl border p-4 ${
                  isCritical ? "border-rose-200/90 bg-rose-50/25" : "border-amber-200/90 bg-amber-50/25"
                }`}
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-3 flex-1">
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        isCritical ? "text-rose-600" : "text-amber-600"
                      }`}
                    />
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-semibold text-slate-900">{f.title}</h4>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${src.className}`}>
                          {src.label}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${sevClass}`}>
                          {f.severity}
                        </span>
                      </div>
                      {f.description && (
                        <p className="text-xs font-medium text-slate-800">{f.description}</p>
                      )}
                      {conflicts.length > 0 && (
                        <p className="text-xs text-slate-500">
                          Conflict: {conflicts.map((c) => `${c.source}: ${c.value}`).join(" vs ")}
                        </p>
                      )}
                      {f.recommended_action && (
                        <p className="text-xs text-slate-400 italic">→ {f.recommended_action}</p>
                      )}

                      {/* RAG Policy Citations */}
                      {citations.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {citations.map((cit, i) => (
                            <span
                              key={i}
                              title={cit.excerpt}
                              className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50/70 px-2 py-0.5 text-[11px] font-medium text-indigo-800"
                            >
                              <BookOpen className="h-3 w-3" />
                              {cit.title} (v{cit.version}) · {cit.section}
                              {cit.page ? ` p.${cit.page}` : ""}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Explanation Agent Toggle */}
                      {explanation && (
                        <button
                          type="button"
                          onClick={() => setExpandedFinding(isExpanded ? null : f.id)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
                        >
                          {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                          {isExpanded ? "Hide" : "Show"} AI Explanation
                        </button>
                      )}

                      {isExpanded && explanation && (
                        <div className="mt-2 rounded-lg border border-indigo-200/60 bg-indigo-50/30 px-3 py-2.5 text-xs space-y-1">
                          <p className="font-semibold text-indigo-900">
                            {(explanation as { what_detected?: string }).what_detected}
                          </p>
                          <p className="text-slate-700">
                            {(explanation as { explanation?: string }).explanation}
                          </p>
                          {(explanation as { next_action?: string }).next_action && (
                            <p className="text-indigo-700 italic">
                              → {(explanation as { next_action?: string }).next_action}
                            </p>
                          )}
                          {(explanation as { limitations?: string }).limitations && (
                            <p className="text-slate-500 text-[11px]">
                              ⚠ {(explanation as { limitations?: string }).limitations}
                            </p>
                          )}
                        </div>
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
                      ) : c.result === "warning" ? (
                        <span className="inline-flex items-center gap-1 text-amber-600">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Warning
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
