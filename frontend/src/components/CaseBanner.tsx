"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { CASE_PARTY_BADGE, detectCaseParty, type InvestigationRow, type CaseData } from "@/lib/queries";

interface CaseBannerProps {
  investigation: InvestigationRow;
  caseData: CaseData | null;
}

export function CaseBanner({ investigation, caseData }: CaseBannerProps) {
  const borrowerName =
    ((investigation.borrowers as unknown as { full_name: string } | null))?.full_name ??
    "Unknown Applicant";

  const loan = (investigation.loans as unknown) as
    | { loan_reference: string; amount: number; currency: string }
    | null;

  const openFindings = caseData
    ? caseData.findings.filter((f) => !f.superseded && f.status === "open")
    : null;
  const hasFlags = openFindings !== null && openFindings.length > 0;
  const isPending = caseData === null;

  const isRejected =
    investigation.status === "completed" && investigation.final_resolution === "rejected";

  const statusLabel = isRejected
    ? "Rejected"
    : investigation.status === "completed"
    ? "Completed"
    : investigation.status === "awaiting_review"
    ? "Awaiting Review"
    : isPending
    ? "Loading..."
    : hasFlags
    ? "Urgent"
    : "In Progress";

  const statusClass = isRejected
    ? "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200"
    : investigation.status === "completed"
    ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
    : hasFlags
    ? "bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200"
    : "bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200";

  const party = detectCaseParty(
    caseData?.documents ?? (investigation.documents as Array<{ classified_type?: string | null; replaced_by?: string | null }> | undefined),
    caseData?.fields ?? (investigation.extracted_fields as Array<{ field_key?: string | null; value?: string | null; superseded?: boolean | null }> | undefined),
    caseData?.loan ?? loan,
    caseData?.insurance ?? (investigation.insurance_applications as unknown as { policy_number?: string | null; insured_amount?: number | null } | null),
    Boolean(caseData?.health || investigation.health_declarations)
  );
  const partyBadge = CASE_PARTY_BADGE[party];

  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200/80 bg-white px-6 py-5 shadow-sm sm:flex-row sm:items-center">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-mono font-semibold text-slate-700">
            {investigation.reference ?? investigation.id.slice(0, 12)}
          </span>
          {loan && (
            <>
              <span>·</span>
              <span>
                {Number(loan.amount).toLocaleString("en-US")} {loan.currency}
              </span>
            </>
          )}
        </div>
        <h2 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">{borrowerName}</h2>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${partyBadge.className}`}>
          {partyBadge.label}
        </span>
        {isPending ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading…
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
              ? `${openFindings!.length} ${openFindings!.length === 1 ? "Flag" : "Flags"}`
              : "Consistent"}
          </span>
        )}
        <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${statusClass}`}>
          {statusLabel}
        </span>
      </div>
    </div>
  );
}
