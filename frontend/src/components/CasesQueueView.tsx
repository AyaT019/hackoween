"use client";

import React, { useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, FolderPlus, Loader2, Search, Trash2 } from "lucide-react";
import { CASE_PARTY_BADGE, detectCaseParty, type InvestigationRow } from "@/lib/queries";

interface CasesQueueViewProps {
  investigations: InvestigationRow[];
  selectedId: string | null;
  onInspectCase: (id: string) => void;
  onDeleteCase: (id: string) => Promise<void>;
  onOpenUploadModal: () => void;
}

type QueueFilter = "all" | "open" | "completed";

export function CasesQueueView({
  investigations,
  selectedId,
  onInspectCase,
  onDeleteCase,
  onOpenUploadModal,
}: CasesQueueViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function categoryOf(inv: InvestigationRow): QueueFilter {
    if (inv.status === "completed" || inv.status === "rejected") return "completed";
    return "open";
  }

  const counts = {
    all: investigations.length,
    open: investigations.filter((i) => categoryOf(i) === "open").length,
    completed: investigations.filter((i) => categoryOf(i) === "completed").length,
  };

  const filtered = investigations.filter((inv) => {
    const matchStatus = filter === "all" ? true : categoryOf(inv) === filter;
    const q = query.trim().toLowerCase();
    const name = ((inv.borrowers as unknown) as { full_name: string } | null)?.full_name ?? "";
    const ref = inv.reference ?? inv.id;
    const matchQuery = !q || name.toLowerCase().includes(q) || ref.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  const tabs: Array<{ id: QueueFilter; label: string }> = [
    { id: "all", label: `All (${counts.all})` },
    { id: "open", label: `Open (${counts.open})` },
    { id: "completed", label: `Completed (${counts.completed})` },
  ];

  const statusBadge = (inv: InvestigationRow) => {
    if (inv.status === "completed" && inv.final_resolution === "rejected") {
      return { label: "Rejected", className: "bg-rose-50 text-rose-700" };
    }
    switch (inv.status) {
      case "completed":
        return { label: "Completed", className: "bg-emerald-50 text-emerald-700" };
      case "awaiting_review":
        return { label: "Awaiting Review", className: "bg-amber-50 text-amber-700" };
      case "processing":
        return { label: "Processing", className: "bg-blue-50 text-blue-700" };
      case "pending":
        return { label: "Pending", className: "bg-slate-100 text-slate-500" };
      default:
        return { label: inv.status, className: "bg-slate-100 text-slate-500" };
    }
  };

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Investigations</h3>
          <p className="text-xs text-slate-500">All investigations from Supabase</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search..."
              className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
            />
          </div>
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FolderPlus className="h-3.5 w-3.5 text-emerald-400" />
            New
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              filter === tab.id
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-12 text-center">
          <FolderPlus className="h-8 w-8 text-slate-400" />
          <h4 className="mt-3 text-sm font-semibold text-slate-900">No investigations</h4>
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FolderPlus className="h-4 w-4 text-emerald-400" />
            New Investigation
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Documents</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.map((inv) => {
                const badge = statusBadge(inv);
                const isSelected = inv.id === selectedId;
                const borrowerName =
                  (inv.borrowers as unknown as { full_name: string } | null)?.full_name ?? "—";
                const docs = (inv.documents as unknown as Array<{ id: string; classified_type?: string | null; replaced_by?: string | null }> | null) ?? [];
                const activeDocs = docs.filter((d) => !d.replaced_by);
                const fields = (inv.extracted_fields as unknown as Array<{ field_key?: string | null; value?: string | null; superseded?: boolean | null }> | null) ?? [];
                const loan = inv.loans as unknown as { loan_reference?: string | null; amount?: number | null } | null;
                const ins = inv.insurance_applications as unknown as { policy_number?: string | null; insured_amount?: number | null } | null;
                const partyBadge = CASE_PARTY_BADGE[detectCaseParty(activeDocs, fields, loan, ins, Boolean(inv.health_declarations))];
                return (
                  <tr key={inv.id} className={isSelected ? "bg-slate-50/80" : "hover:bg-slate-50/60"}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-slate-700">
                      {inv.reference ?? inv.id.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{borrowerName}</div>
                      <div className="text-[11px] text-slate-400">
                        {new Date(inv.created_at).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${partyBadge.className}`}>
                        {partyBadge.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {activeDocs.length} {activeDocs.length === 1 ? "doc" : "docs"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectCase(inv.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-900 hover:text-white"
                        >
                          Open <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === inv.id}
                          onClick={async () => {
                            if (!window.confirm(`Delete investigation "${borrowerName}"?`)) return;
                            setDeletingId(inv.id);
                            try {
                              await onDeleteCase(inv.id);
                            } finally {
                              setDeletingId(null);
                            }
                          }}
                          className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                          title="Delete investigation"
                        >
                          {deletingId === inv.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
