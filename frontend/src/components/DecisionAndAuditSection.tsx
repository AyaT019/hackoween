"use client";

import React, { useState } from "react";
import { CheckCircle2, FilePlus2, XCircle } from "lucide-react";
import {
  AuditLogEntry,
  CaseRecord,
  DecisionAction,
  InstitutionAttribution,
} from "@/types/onecase";

interface DecisionAndAuditSectionProps {
  caseData: CaseRecord;
  auditEntries: AuditLogEntry[];
  onRecordDecision: (params: {
    action: "Approved" | "Rejected" | "Requested additional documents";
    reviewerName: string;
    reviewerRole: InstitutionAttribution;
    comment: string;
  }) => void;
  fullAuditView?: boolean;
}

const ACTION_BADGE_MAP: Record<DecisionAction, string> = {
  Approved: "bg-emerald-50 text-emerald-700",
  Rejected: "bg-rose-50 text-rose-700",
  "Requested additional documents": "bg-amber-50 text-amber-800",
  "Batch uploaded": "bg-slate-100 text-slate-700",
  "Case uploaded": "bg-slate-100 text-slate-700",
  "Document updated": "bg-slate-100 text-slate-700",
};

export function DecisionAndAuditSection({
  caseData,
  auditEntries,
  onRecordDecision,
  fullAuditView = false,
}: DecisionAndAuditSectionProps) {
  const [reviewerName, setReviewerName] = useState("Amira Trabelsi");
  const [reviewerRole, setReviewerRole] =
    useState<InstitutionAttribution>("Bank & Insurer");
  const [comment, setComment] = useState("");
  const [caseFilter, setCaseFilter] = useState<"selected" | "all">(
    fullAuditView ? "all" : "selected"
  );

  const handleDecision = (
    action: "Approved" | "Rejected" | "Requested additional documents"
  ) => {
    const cleanName = reviewerName.trim() || `${reviewerRole} Reviewer`;
    const defaultComments: Record<typeof action, string> = {
      Approved: `Case ${caseData.caseNumber} approved after human verification.`,
      Rejected: `Case ${caseData.caseNumber} rejected due to unresolved discrepancies.`,
      "Requested additional documents": `Requested supporting documents for ${caseData.caseNumber}.`,
    };

    onRecordDecision({
      action,
      reviewerName: cleanName,
      reviewerRole,
      comment: comment.trim() || defaultComments[action],
    });

    setComment("");
  };

  const displayedEntries =
    caseFilter === "selected"
      ? auditEntries.filter((e) => e.caseNumber === caseData.caseNumber)
      : auditEntries;

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Human Decision */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm xl:col-span-5">
        <h3 className="text-base font-semibold text-slate-900">
          Human Decision
        </h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Record final decision for {caseData.applicantName} (
          {caseData.caseNumber})
        </p>

        <div className="mt-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="reviewer-name"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Reviewer Name
              </label>
              <input
                id="reviewer-name"
                type="text"
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="reviewer-role"
                className="mb-1 block text-xs font-medium text-slate-600"
              >
                Role
              </label>
              <select
                id="reviewer-role"
                value={reviewerRole}
                onChange={(e) =>
                  setReviewerRole(e.target.value as InstitutionAttribution)
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
              >
                <option value="Bank & Insurer">Bank &amp; Insurer</option>
                <option value="Bank">Bank</option>
                <option value="Insurer">Insurer</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="decision-comment"
              className="mb-1 block text-xs font-medium text-slate-600"
            >
              Comment
            </label>
            <textarea
              id="decision-comment"
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add verification notes or document request details..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3 xl:grid-cols-1">
            <button
              type="button"
              onClick={() => handleDecision("Approved")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve
            </button>

            <button
              type="button"
              onClick={() => handleDecision("Rejected")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </button>

            <button
              type="button"
              onClick={() => handleDecision("Requested additional documents")}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
            >
              <FilePlus2 className="h-4 w-4 text-amber-700" />
              Request additional documents
            </button>
          </div>
        </div>
      </section>

      {/* Audit Log */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm xl:col-span-7">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Audit Log
            </h3>
            <p className="text-xs text-slate-500">
              Timestamped human &amp; upload activity
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setCaseFilter("selected")}
              className={`rounded-md px-2.5 py-1 transition ${
                caseFilter === "selected"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              This Case
            </button>
            <button
              type="button"
              onClick={() => setCaseFilter("all")}
              className={`rounded-md px-2.5 py-1 transition ${
                caseFilter === "all"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              All ({auditEntries.length})
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Time</th>
                <th className="px-3.5 py-2.5">Reviewer</th>
                <th className="px-3.5 py-2.5">Action</th>
                <th className="px-3.5 py-2.5">Comment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {displayedEntries.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-4 py-8 text-center text-xs text-slate-400"
                  >
                    No activity recorded yet.
                  </td>
                </tr>
              ) : (
                displayedEntries.map((entry) => (
                  <tr key={entry.id}>
                    <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-slate-500">
                      <div>{entry.timestamp}</div>
                      <div className="text-[10px] text-slate-400">
                        {entry.caseNumber}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3">
                      <div className="font-medium text-slate-900">
                        {entry.reviewerName}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {entry.role}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3.5 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          ACTION_BADGE_MAP[entry.action]
                        }`}
                      >
                        {entry.action}
                      </span>
                    </td>
                    <td className="min-w-[200px] px-3.5 py-3 text-slate-600">
                      {entry.comment}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
