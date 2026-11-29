"use client";

import React, { useState } from "react";
import { CheckCircle2, FilePlus2, XCircle } from "lucide-react";
import type { CaseData, InvestigationRow } from "@/lib/queries";
import { recordDecision } from "@/lib/queries";

interface DecisionAndAuditSectionProps {
  caseData: CaseData;
  investigation: InvestigationRow;
  onChanged: () => void;
  fullAuditView?: boolean;
}

type AuditEvent = CaseData["audit"][number];

const ACTION_BADGE: Record<string, string> = {
  "investigation.approved": "bg-emerald-50 text-emerald-700",
  "investigation.rejected": "bg-rose-50 text-rose-700",
  "investigation.awaiting_review": "bg-amber-50 text-amber-800",
  "document.uploaded": "bg-slate-100 text-slate-700",
  "document.replaced": "bg-slate-100 text-slate-700",
  "document.reclassified": "bg-slate-100 text-slate-700",
  "field.manual_entry": "bg-slate-100 text-slate-700",
};

function fmtDate(ts: string | null | undefined) {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function DecisionAndAuditSection({
  caseData,
  investigation,
  onChanged,
  fullAuditView = false,
}: DecisionAndAuditSectionProps) {
  const [reviewerName, setReviewerName] = useState("Reviewer");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [caseFilter, setCaseFilter] = useState<"selected" | "all">(
    fullAuditView ? "all" : "selected"
  );

  const auditEntries: AuditEvent[] = caseData.audit;

  async function handleDecision(action: "approved" | "rejected" | "awaiting_review") {
    if (!caseData.inv) return;
    setBusy(true);
    setDecisionError(null);
    try {
      const defaultComments: Record<typeof action, string> = {
        approved: `Investigation approved after human verification.`,
        rejected: `Investigation rejected due to unresolved discrepancies.`,
        awaiting_review: `Requested additional documents / review.`,
      };
      await recordDecision(
        caseData.inv.id,
        action,
        reviewerName.trim() || "Reviewer",
        comment.trim() || defaultComments[action]
      );
      setComment("");
      onChanged();
    } catch (e) {
      setDecisionError(e instanceof Error ? e.message : "Failed to save decision.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Human Decision */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm xl:col-span-5">
        <h3 className="text-base font-semibold text-slate-900">Human Decision</h3>
        <p className="mt-0.5 text-xs text-slate-500">
          Record final decision for{" "}
          {(investigation.borrowers as unknown as { full_name: string } | null)?.full_name ??
            investigation.reference}
        </p>

        <div className="mt-4 space-y-3.5">
          {decisionError && (
            <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {decisionError}
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Reviewer Name</label>
            <input
              type="text"
              value={reviewerName}
              onChange={(e) => setReviewerName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Comment</label>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add verification notes..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3 xl:grid-cols-1">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDecision("approved")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <CheckCircle2 className="h-4 w-4" />
              Approve
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleDecision("rejected")}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-60"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleDecision("awaiting_review")}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-60"
            >
              <FilePlus2 className="h-4 w-4 text-amber-700" />
              Request Docs
            </button>
          </div>
        </div>
      </section>

      {/* Audit Log */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm xl:col-span-7">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Audit Log</h3>
            <p className="text-xs text-slate-500">Timestamped activity</p>
          </div>
          {!fullAuditView && (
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
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-3.5 py-2.5">Time</th>
                <th className="px-3.5 py-2.5">Event</th>
                <th className="px-3.5 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {auditEntries.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 py-8 text-center text-xs text-slate-400">
                    No activity recorded yet.
                  </td>
                </tr>
              ) : (
                auditEntries.map((entry) => {
                  const e = entry as typeof entry & {
                    created_at?: string;
                    event_type?: string;
                    details?: Record<string, unknown>;
                    actor_id?: string;
                  };
                  const badgeClass = ACTION_BADGE[e.event_type ?? ""] ?? "bg-slate-100 text-slate-700";
                  const reviewer =
                    caseData.profiles.find((p) => p.id === e.actor_id)?.full_name ??
                    (e.details as { reviewer_name?: string } | undefined)?.reviewer_name ??
                    "System";
                  return (
                    <tr key={e.id}>
                      <td className="whitespace-nowrap px-3.5 py-3 font-mono text-[11px] text-slate-500">
                        {fmtDate(e.created_at)}
                      </td>
                      <td className="whitespace-nowrap px-3.5 py-3">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}>
                          {e.event_type?.replace(".", " › ") ?? "event"}
                        </span>
                        <div className="mt-0.5 text-[11px] text-slate-400">{reviewer}</div>
                      </td>
                      <td className="min-w-[180px] px-3.5 py-3 text-slate-600">
                        {(e.details as { comment?: string } | undefined)?.comment ??
                          (e.details as { file_name?: string } | undefined)?.file_name ??
                          ""}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
