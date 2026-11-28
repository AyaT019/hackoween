"use client";

import React, { useMemo, useState } from "react";
import { FolderPlus, Layers, Menu } from "lucide-react";
import { CaseBanner } from "@/components/CaseBanner";
import { CasesQueueView } from "@/components/CasesQueueView";
import { DecisionAndAuditSection } from "@/components/DecisionAndAuditSection";
import { DocumentSection } from "@/components/DocumentSection";
import { KpiRow } from "@/components/KpiRow";
import { Sidebar } from "@/components/Sidebar";
import { TransparencyPanel } from "@/components/TransparencyPanel";
import { UploadCaseModal } from "@/components/UploadCaseModal";
import { VerificationSection } from "@/components/VerificationSection";
import {
  buildUploadedCaseFromPayload,
  DOC_SLOT_META,
  INITIAL_AUDIT_LOG,
  INITIAL_CASES,
} from "@/data/mockCases";
import {
  AuditLogEntry,
  CaseRecord,
  CaseStatus,
  DocSlotKey,
  InstitutionAttribution,
  KpiMetrics,
  NavTab,
  NewCaseUploadPayload,
} from "@/types/onecase";

function formatNowTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(
    now.getDate()
  )} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

const TAB_HEADERS: Record<NavTab, string> = {
  dashboard: "Dashboard",
  cases: "Cases",
  documents: "Documents",
  verification: "Verification",
  audit: "Audit Log",
};

export function OneCaseApp() {
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [cases, setCases] = useState<CaseRecord[]>(INITIAL_CASES);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [auditLog, setAuditLog] =
    useState<AuditLogEntry[]>(INITIAL_AUDIT_LOG);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);

  const selectedCase = useMemo(
    () => cases.find((c) => c.id === selectedCaseId) ?? cases[0] ?? null,
    [cases, selectedCaseId]
  );

  const kpiMetrics: KpiMetrics = useMemo(() => {
    const totalCases = cases.length;
    const isOpen = (c: CaseRecord) =>
      c.status === "awaiting" || c.status === "docs_requested";
    const urgentCount = cases.filter(
      (c) => isOpen(c) && c.flags.length > 0
    ).length;
    const awaitingCount = cases.filter(
      (c) => isOpen(c) && c.flags.length === 0
    ).length;
    const solved = cases.filter((c) => c.status === "solved").length;
    const rejected = cases.filter((c) => c.status === "rejected").length;
    const reviewedCount = cases.filter((c) => c.reviewed).length;
    const completionRate =
      totalCases > 0 ? Math.round((reviewedCount / totalCases) * 100) : 0;

    return {
      totalCases,
      urgentCount,
      awaitingCount,
      solved,
      rejected,
      reviewedCount,
      completionRate,
    };
  }, [cases]);

  const handleUploadFile = (slotKey: DocSlotKey, file: File) => {
    if (!selectedCase) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : null;
      if (!dataUrl) return;
      const nowStr = formatNowTimestamp();

      setCases((prev) =>
        prev.map((item) => {
          if (item.id !== selectedCase.id) return item;
          return {
            ...item,
            lastUpdated: nowStr.slice(0, 16),
            documents: {
              ...item.documents,
              [slotKey]: {
                ...item.documents[slotKey],
                fileName: file.name,
                fileSize: formatFileSize(file.size),
                uploadedAt: nowStr.slice(0, 16),
                previewUrl: dataUrl,
                status: "uploaded",
                extractedFields: [],
              },
            },
          };
        })
      );

      setAuditLog((prev) => [
        {
          id: `audit-${Date.now()}`,
          timestamp: nowStr,
          caseNumber: selectedCase.caseNumber,
          applicantName: selectedCase.applicantName,
          reviewerName: "Operator",
          role: "Bank & Insurer",
          action: "Document updated",
          comment: `Uploaded ${file.name} to ${DOC_SLOT_META[slotKey].label}.`,
        },
        ...prev,
      ]);
    };
    reader.readAsDataURL(file);
  };

  const handleClearFile = (slotKey: DocSlotKey) => {
    if (!selectedCase) return;
    const nowStr = formatNowTimestamp();
    setCases((prev) =>
      prev.map((item) => {
        if (item.id !== selectedCase.id) return item;
        return {
          ...item,
          lastUpdated: nowStr.slice(0, 16),
          documents: {
            ...item.documents,
            [slotKey]: {
              ...item.documents[slotKey],
              fileName: null,
              fileSize: null,
              uploadedAt: null,
              previewUrl: null,
              status: "missing",
              extractedFields: [],
            },
          },
        };
      })
    );
  };

  const handleCreateCasesBatch = (payloads: NewCaseUploadPayload[]) => {
    if (payloads.length === 0) return;
    const nowStr = formatNowTimestamp();

    const createdCases = payloads.map((payload, idx) =>
      buildUploadedCaseFromPayload(payload, nowStr, idx)
    );

    const newEntries: AuditLogEntry[] = createdCases.map((c, idx) => ({
      id: `audit-${Date.now()}-${idx}`,
      timestamp: nowStr,
      caseNumber: c.caseNumber,
      applicantName: c.applicantName,
      reviewerName: "System",
      role: "System",
      action: payloads.length > 1 ? "Batch uploaded" : "Case uploaded",
      comment: `${Object.values(c.documents).filter((d) => d.previewUrl).length} document images uploaded. Backend extraction queued.`,
    }));

    setCases((prev) => [...createdCases, ...prev]);
    setSelectedCaseId(createdCases[0].id);
    setActiveTab(payloads.length > 1 ? "cases" : "dashboard");
    setAuditLog((prev) => [...newEntries, ...prev]);
  };

  const handleDeleteCase = (caseId: string) => {
    setCases((prev) => {
      const next = prev.filter((c) => c.id !== caseId);
      if (selectedCaseId === caseId) {
        setSelectedCaseId(next[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleRecordDecision = (params: {
    action: "Approved" | "Rejected" | "Requested additional documents";
    reviewerName: string;
    reviewerRole: InstitutionAttribution;
    comment: string;
  }) => {
    if (!selectedCase) return;
    const nowStr = formatNowTimestamp();

    const nextStatusMap: Record<typeof params.action, CaseStatus> = {
      Approved: "solved",
      Rejected: "rejected",
      "Requested additional documents": "docs_requested",
    };

    setCases((prev) =>
      prev.map((item) =>
        item.id === selectedCase.id
          ? {
              ...item,
              status: nextStatusMap[params.action],
              reviewed: true,
              lastUpdated: nowStr.slice(0, 16),
            }
          : item
      )
    );

    setAuditLog((prev) => [
      {
        id: `audit-${Date.now()}`,
        timestamp: nowStr,
        caseNumber: selectedCase.caseNumber,
        applicantName: selectedCase.applicantName,
        reviewerName: params.reviewerName,
        role: params.reviewerRole,
        action: params.action,
        comment: params.comment,
      },
      ...prev,
    ]);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        cases={cases}
        selectedCaseId={selectedCase?.id ?? null}
        onSelectCase={setSelectedCaseId}
        onOpenUploadModal={() => setUploadModalOpen(true)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        auditCount={auditLog.length}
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
              Upload Cases
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
          <KpiRow metrics={kpiMetrics} />

          {/* Empty State */}
          {!selectedCase && activeTab !== "cases" ? (
            <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-sm">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
                <Layers className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                Ready for your cases
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Upload document images (National IDs, salary slips, loan
                applications, health declarations). A backend agent will extract
                all data and run cross-document consistency checks automatically.
              </p>
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
              >
                <Layers className="h-4 w-4 text-emerald-400" />
                Upload Cases
              </button>
            </section>
          ) : (
            <>
              {selectedCase && activeTab !== "cases" && (
                <CaseBanner caseData={selectedCase} />
              )}

              {selectedCase && activeTab === "dashboard" && (
                <div className="space-y-6">
                  <VerificationSection caseData={selectedCase} />

                  <DocumentSection
                    caseData={selectedCase}
                    onUploadFile={handleUploadFile}
                    onClearFile={handleClearFile}
                  />

                  <TransparencyPanel />

                  <DecisionAndAuditSection
                    caseData={selectedCase}
                    auditEntries={auditLog}
                    onRecordDecision={handleRecordDecision}
                  />
                </div>
              )}

              {activeTab === "cases" && (
                <CasesQueueView
                  cases={cases}
                  selectedCaseId={selectedCase?.id ?? null}
                  onInspectCase={(id) => {
                    setSelectedCaseId(id);
                    setActiveTab("dashboard");
                  }}
                  onDeleteCase={handleDeleteCase}
                  onOpenUploadModal={() => setUploadModalOpen(true)}
                />
              )}

              {selectedCase && activeTab === "documents" && (
                <DocumentSection
                  caseData={selectedCase}
                  onUploadFile={handleUploadFile}
                  onClearFile={handleClearFile}
                />
              )}

              {selectedCase && activeTab === "verification" && (
                <div className="space-y-6">
                  <VerificationSection caseData={selectedCase} showMatrix />
                  <TransparencyPanel />
                </div>
              )}

              {selectedCase && activeTab === "audit" && (
                <DecisionAndAuditSection
                  caseData={selectedCase}
                  auditEntries={auditLog}
                  onRecordDecision={handleRecordDecision}
                  fullAuditView
                />
              )}
            </>
          )}
        </main>
      </div>

      <UploadCaseModal
        isOpen={uploadModalOpen}
        nextIndex={cases.length + 1}
        onClose={() => setUploadModalOpen(false)}
        onCreateCasesBatch={handleCreateCasesBatch}
      />
    </div>
  );
}
