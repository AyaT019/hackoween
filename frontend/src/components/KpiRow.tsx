"use client";

import React from "react";

export interface KpiMetrics {
  totalCases: number;
  urgentCount: number;
  awaitingCount: number;
  solved: number;
  rejected: number;
  reviewedCount: number;
  completionRate: number;
}

export function KpiRow({ metrics }: { metrics: KpiMetrics }) {
  return (
    <section
      aria-label="Operations KPI Summary"
      className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6"
    >
      <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-4 shadow-sm">
        <p className="text-xs font-medium text-slate-500">Total Investigations</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{metrics.totalCases}</p>
        <p className="mt-1 text-xs text-slate-400">All dossiers</p>
      </div>

      <div className="rounded-xl border border-rose-200/90 bg-white px-4 py-4 shadow-sm">
        <p className="text-xs font-medium text-rose-700">Discrepancies</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{metrics.urgentCount}</p>
        <p className="mt-1 text-xs text-rose-600/80">Open findings</p>
      </div>

      <div className="rounded-xl border border-amber-200/90 bg-white px-4 py-4 shadow-sm">
        <p className="text-xs font-medium text-amber-700">Awaiting Review</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{metrics.awaitingCount}</p>
        <p className="mt-1 text-xs text-amber-600/80">Pending decision</p>
      </div>

      <div className="rounded-xl border border-emerald-200/80 bg-white px-4 py-4 shadow-sm">
        <p className="text-xs font-medium text-emerald-700">Completed</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{metrics.solved}</p>
        <p className="mt-1 text-xs text-emerald-600/80">Approved &amp; closed</p>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-4 shadow-sm">
        <p className="text-xs font-medium text-slate-600">Rejected</p>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{metrics.rejected}</p>
        <p className="mt-1 text-xs text-slate-400">Declined</p>
      </div>

      <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-4 shadow-sm">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-slate-500">Completion Rate</p>
          <span className="font-mono text-xs text-slate-400">
            {metrics.reviewedCount}/{metrics.totalCases}
          </span>
        </div>
        <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          {metrics.completionRate}%
        </p>
        <div
          className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-valuenow={metrics.completionRate}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-emerald-600 transition-all duration-500"
            style={{ width: `${metrics.completionRate}%` }}
          />
        </div>
      </div>
    </section>
  );
}
