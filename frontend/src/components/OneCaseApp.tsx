"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Layers, Loader2, Menu } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { CaseBanner } from "@/components/CaseBanner";
import { CasesQueueView } from "@/components/CasesQueueView";
import { DocumentSection } from "@/components/DocumentSection";
import { VerificationSection } from "@/components/VerificationSection";
import { DecisionAndAuditSection } from "@/components/DecisionAndAuditSection";
import { KpiRow } from "@/components/KpiRow";
import { UploadCaseModal } from "@/components/UploadCaseModal";
import {
  deleteInvestigation,
  listInvestigations,
  loadInvestigation,
  loadDashboardStats,
  type InvestigationRow,
  type CaseData,
} from "@/lib/queries";

export type NavTab = "dashboard" | "cases" | "documents" | "verification" | "audit";

const TAB_HEADERS: Record<NavTab, string> = {
  dashboard: "Dashboard",
  cases: "Cases",
  documents: "Documents",
  verification: "Verification",
  audit: "Audit Log",
};

export function OneCaseApp() {
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [investigations, setInvestigations] = useState<InvestigationRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [caseData, setCaseData] = useState<CaseData | null>(null);
  const [stats, setStats] = useState({ discrepancies: 0, suspicious: 0 });
  const [loading, setLoading] = useState(true);
  const [caseLoading, setCaseLoading] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  // ── Load investigation list ────────────────────────────────────────────────
  const refreshList = useCallback(async () => {
    try {
      const [rows, s] = await Promise.all([listInvestigations(), loadDashboardStats()]);
      setInvestigations(rows);
      setStats(s);
      if (!selectedId && rows.length > 0) setSelectedId(rows[0].id);
    } catch (err) {
      console.error("Failed to load investigations:", err);
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    refreshList();
  }, [refreshList]);

  // ── Load case detail whenever selectedId changes ───────────────────────────
  const refreshCase = useCallback(async () => {
    if (!selectedId) return;
    setCaseLoading(true);
    try {
      const data = await loadInvestigation(selectedId);
      setCaseData(data);
    } catch (err) {
      console.error("Failed to load case:", err);
    } finally {
      setCaseLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    refreshCase();
  }, [refreshCase]);

  // ── KPI metrics derived from live data ────────────────────────────────────
  const count = (s: string) => investigations.filter((r) => r.status === s).length;
  const rejectedCount = investigations.filter(
    (r) => r.status === "completed" && r.final_resolution === "rejected"
  ).length;
  const approvedCount = investigations.filter(
    (r) => r.status === "completed" && r.final_resolution !== "rejected"
  ).length;
  const kpi = {
    totalCases: investigations.length,
    urgentCount: stats.discrepancies,
    awaitingCount: count("awaiting_review"),
    solved: approvedCount,
    rejected: rejectedCount,
    reviewedCount: count("completed"),
    completionRate:
      investigations.length > 0
        ? Math.round((count("completed") / investigations.length) * 100)
        : 0,
  };

  const selectedInv = investigations.find((r) => r.id === selectedId) ?? null;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        investigations={investigations}
        selectedId={selectedId}
        onSelectCase={(id) => {
          setSelectedId(id);
          setActiveTab("dashboard");
        }}
        onOpenUploadModal={() => setUploadModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        auditCount={caseData?.audit.length ?? 0}
      />

      <div className="lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 px-6 py-4 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-lg font-semibold tracking-tight text-slate-900">
                {TAB_HEADERS[activeTab]}
              </h1>
            </div>

            <button
              type="button"
              onClick={() => setUploadModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            >
              <Layers className="h-3.5 w-3.5 text-emerald-400" />
              New Investigation
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
          <KpiRow metrics={kpi} />

          {/* Empty State */}
          {!selectedInv && activeTab !== "cases" ? (
            <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-sm">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
                <Layers className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                No investigations yet
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Create a new investigation to get started. Upload documents and let the AI agents run
                cross-document checks automatically.
              </p>
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                <Layers className="h-4 w-4 text-emerald-400" />
                New Investigation
              </button>
            </section>
          ) : (
            <>
              {selectedInv && activeTab !== "cases" && (
                <CaseBanner investigation={selectedInv} caseData={caseData} />
              )}

              {caseLoading && activeTab !== "cases" && (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                </div>
              )}

              {!caseLoading && caseData && selectedInv && activeTab === "dashboard" && (
                <div className="space-y-6">
                  <VerificationSection
                    caseData={caseData}
                    onAnalysisComplete={async () => {
                      await Promise.all([refreshCase(), refreshList()]);
                    }}
                  />
                  <DocumentSection
                    caseData={caseData}
                    onChanged={refreshCase}
                  />
                  <DecisionAndAuditSection
                    caseData={caseData}
                    investigation={selectedInv}
                    onChanged={async () => {
                      await refreshCase();
                      await refreshList();
                    }}
                  />
                </div>
              )}

              {activeTab === "cases" && (
                <CasesQueueView
                  investigations={investigations}
                  selectedId={selectedId}
                  onInspectCase={(id) => {
                    setSelectedId(id);
                    setActiveTab("dashboard");
                  }}
                  onDeleteCase={async (id) => {
                    await deleteInvestigation(id);
                    if (selectedId === id) {
                      setSelectedId(null);
                      setCaseData(null);
                    }
                    await refreshList();
                  }}
                  onOpenUploadModal={() => setUploadModalOpen(true)}
                />
              )}

              {!caseLoading && caseData && selectedInv && activeTab === "documents" && (
                <DocumentSection caseData={caseData} onChanged={refreshCase} />
              )}

              {!caseLoading && caseData && selectedInv && activeTab === "verification" && (
                <VerificationSection
                  caseData={caseData}
                  showMatrix
                  onAnalysisComplete={async () => {
                    await Promise.all([refreshCase(), refreshList()]);
                  }}
                />
              )}

              {!caseLoading && caseData && selectedInv && activeTab === "audit" && (
                <DecisionAndAuditSection
                  caseData={caseData}
                  investigation={selectedInv}
                  fullAuditView
                  onChanged={async () => {
                    await refreshCase();
                    await refreshList();
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      <UploadCaseModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onCreated={async (newId) => {
          await refreshList();
          setSelectedId(newId);
          setActiveTab("dashboard");
        }}
      />
    </div>
  );
}
