"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { CaseRecord, SideTag } from "@/types/onecase";

interface VerificationSectionProps {
  caseData: CaseRecord;
  showMatrix?: boolean;
}

const SIDE_BADGE_MAP: Record<
  SideTag,
  { label: string; className: string }
> = {
  bank: {
    label: "Bank",
    className: "bg-slate-100 text-slate-700",
  },
  insurer: {
    label: "Insurer",
    className: "bg-amber-50 text-amber-800",
  },
  both: {
    label: "Bank & Insurer",
    className: "bg-emerald-50 text-emerald-800",
  },
};

export function VerificationSection({
  caseData,
  showMatrix = false,
}: VerificationSectionProps) {
  const allFlags = caseData.flags;

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Verification Results
          </h3>
          <p className="text-xs text-slate-500">
            Cross-document consistency checks for Bank &amp; Insurer review
          </p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            allFlags.length > 0
              ? "bg-rose-50 text-rose-700"
              : "bg-emerald-50 text-emerald-700"
          }`}
        >
          {allFlags.length} {allFlags.length === 1 ? "flag" : "flags"}
        </span>
      </div>

      {allFlags.length === 0 ? (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 px-4 py-4">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
          <div>
            <p className="text-sm font-semibold text-emerald-950">
              All automated checks consistent
            </p>
            <p className="text-xs text-emerald-700">
              No cross-document conflicts detected for {caseData.applicantName}.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {allFlags.map((flag) => {
            const sideStyle = SIDE_BADGE_MAP[flag.side];
            const isCritical = flag.severity === "critical";

            return (
              <article
                key={flag.id}
                className={`rounded-xl border p-4 ${
                  isCritical
                    ? "border-rose-200/90 bg-rose-50/25"
                    : "border-amber-200/90 bg-amber-50/25"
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
                        <h4 className="text-sm font-semibold text-slate-900">
                          {flag.title}
                        </h4>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${sideStyle.className}`}
                        >
                          {sideStyle.label}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-800">
                        {flag.conflictDetail}
                      </p>
                      <p className="text-xs text-slate-500">
                        {flag.whyItMatters}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap gap-1.5 pl-7 sm:pl-0">
                    {flag.responsibleDocs.map((docCode) => (
                      <span
                        key={docCode}
                        className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] text-slate-600"
                      >
                        {docCode}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showMatrix && (
        <div className="mt-6 border-t border-slate-100 pt-5">
          <h4 className="mb-3 text-sm font-semibold text-slate-900">
            Field Comparison Matrix
          </h4>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Field</th>
                  <th className="px-4 py-2.5">National ID</th>
                  <th className="px-4 py-2.5">Salary Slip</th>
                  <th className="px-4 py-2.5">Loan App</th>
                  <th className="px-4 py-2.5">Health Decl</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {caseData.matrix.map((row) => (
                  <tr key={row.field}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {row.field}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{row.idDoc}</td>
                    <td className="px-4 py-2.5 text-slate-700">{row.payslip}</td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {row.loanForm}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {row.healthForm}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.consistent ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          OK
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Conflict
                        </span>
                      )}
                    </td>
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
