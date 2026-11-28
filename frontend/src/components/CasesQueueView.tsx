"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FolderPlus,
  Search,
  Trash2,
} from "lucide-react";
import { CaseRecord } from "@/types/onecase";

interface CasesQueueViewProps {
  cases: CaseRecord[];
  selectedCaseId: string | null;
  onInspectCase: (caseId: string) => void;
  onDeleteCase: (caseId: string) => void;
  onOpenUploadModal: () => void;
}

type QueueFilter = "all" | "urgent" | "awaiting" | "solved" | "rejected";

function getDisplayQueueState(c: CaseRecord): {
  category: Exclude<QueueFilter, "all">;
  label: string;
  className: string;
} {
  if (c.status === "solved") {
    return {
      category: "solved",
      label: "Solved",
      className: "bg-emerald-50 text-emerald-700",
    };
  }
  if (c.status === "rejected") {
    return {
      category: "rejected",
      label: "Rejected",
      className: "bg-slate-100 text-slate-700",
    };
  }
  if (c.flags.length > 0) {
    return {
      category: "urgent",
      label: c.status === "docs_requested" ? "Urgent · Docs Req." : "Urgent",
      className: "bg-rose-50 text-rose-700",
    };
  }
  return {
    category: "awaiting",
    label: c.status === "docs_requested" ? "Awaiting · Docs Req." : "Awaiting",
    className: "bg-amber-50 text-amber-700",
  };
}

export function CasesQueueView({
  cases,
  selectedCaseId,
  onInspectCase,
  onDeleteCase,
  onOpenUploadModal,
}: CasesQueueViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<QueueFilter>("all");

  const counts = {
    all: cases.length,
    urgent: cases.filter(
      (c) => getDisplayQueueState(c).category === "urgent"
    ).length,
    awaiting: cases.filter(
      (c) => getDisplayQueueState(c).category === "awaiting"
    ).length,
    solved: cases.filter(
      (c) => getDisplayQueueState(c).category === "solved"
    ).length,
    rejected: cases.filter(
      (c) => getDisplayQueueState(c).category === "rejected"
    ).length,
  };

  const filtered = cases.filter((c) => {
    const state = getDisplayQueueState(c);
    const matchesStatus = filter === "all" ? true : state.category === filter;
    const q = query.trim().toLowerCase();
    const matchesQuery =
      q.length === 0 ||
      c.applicantName.toLowerCase().includes(q) ||
      c.caseNumber.toLowerCase().includes(q) ||
      (c.employer ?? "").toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const tabs: Array<{ id: QueueFilter; label: string }> = [
    { id: "all", label: `All (${counts.all})` },
    { id: "urgent", label: `Urgent (${counts.urgent})` },
    { id: "awaiting", label: `Awaiting (${counts.awaiting})` },
    { id: "solved", label: `Solved (${counts.solved})` },
    { id: "rejected", label: `Rejected (${counts.rejected})` },
  ];

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Cases</h3>
          <p className="text-xs text-slate-500">
            Urgent flagged dossiers separated from awaiting sign-off dossiers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cases..."
              className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
            />
          </div>

          <button
            type="button"
            onClick={onOpenUploadModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FolderPlus className="h-3.5 w-3.5 text-emerald-400" />
            Upload Cases
          </button>
        </div>
      </div>

      {/* Separated Filter Tabs */}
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
          <h4 className="mt-3 text-sm font-semibold text-slate-900">
            No cases in this view
          </h4>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            Upload a batch of cases (CSV, JSON, or document folder) or create a
            single case to get started.
          </p>
          <button
            type="button"
            onClick={onOpenUploadModal}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <FolderPlus className="h-4 w-4 text-emerald-400" />
            Upload Cases
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500">
              <tr>
                <th className="px-4 py-3">Case</th>
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Documents</th>
                <th className="px-4 py-3">Checks</th>
                <th className="px-4 py-3">Queue</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtered.map((item) => {
                const badge = getDisplayQueueState(item);
                const isSelected = item.id === selectedCaseId;
                return (
                  <tr
                    key={item.id}
                    className={
                      isSelected ? "bg-slate-50/80" : "hover:bg-slate-50/60"
                    }
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-medium text-slate-700">
                      {item.caseNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {item.applicantName}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {item.submittedAt}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {Object.values(item.documents).filter((d) => d.previewUrl).length}/4
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {item.flags.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {item.flags.length}{" "}
                          {item.flags.length === 1 ? "flag" : "flags"}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Consistent
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onInspectCase(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-900 hover:text-white"
                        >
                          Open
                          <ArrowRight className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCase(item.id)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-rose-600"
                          aria-label={`Remove ${item.caseNumber}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
