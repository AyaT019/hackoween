"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { CaseRecord } from "@/types/onecase";

interface CaseBannerProps {
  caseData: CaseRecord;
}

export function CaseBanner({ caseData }: CaseBannerProps) {
  const flagCount = caseData.flags.length;
  const hasFlags = flagCount > 0;
  const isPending = caseData.extractionStatus === "pending";

  let statusLabel = "Awaiting";
  let statusClass = "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200";

  if (isPending) {
    statusLabel = "Extracting Data...";
    statusClass = "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200";
  } else if (caseData.status === "solved") {
    statusLabel = "Solved";
    statusClass = "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200";
  } else if (caseData.status === "rejected") {
    statusLabel = "Rejected";
    statusClass = "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200";
  } else if (hasFlags) {
    statusLabel = "Urgent";
    statusClass = "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200";
  }

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-6 py-5 shadow-sm sm:flex-row sm:items-center">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-mono font-semibold text-slate-700">
            {caseData.caseNumber}
          </span>
          {caseData.employer && (
            <>
              <span>·</span>
              <span>{caseData.employer}</span>
            </>
          )}
          {caseData.loanAmountDt && caseData.loanAmountDt > 0 && (
            <>
              <span>·</span>
              <span>{caseData.loanAmountDt.toLocaleString("en-US")} DT</span>
            </>
          )}
        </div>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
          {caseData.applicantName}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {isPending ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Pending Extraction
          </span>
        ) : (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              hasFlags
                ? "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200"
                : "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
            }`}
          >
            {hasFlags ? (
              <AlertCircle className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {hasFlags
              ? `${flagCount} ${flagCount === 1 ? "Flag" : "Flags"}`
              : "Consistent"}
          </span>
        )}

        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${statusClass}`}
        >
          {statusLabel}
        </span>
      </div>
    </div>
  );
}
