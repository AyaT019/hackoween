"use client";

import React from "react";
import {
  ClipboardCheck,
  FileCheck2,
  FolderKanban,
  FolderPlus,
  History,
  LayoutDashboard,
  ShieldCheck,
  X,
} from "lucide-react";
import type { NavTab } from "@/components/OneCaseApp";
import type { InvestigationRow } from "@/lib/queries";

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  investigations: InvestigationRow[];
  selectedId: string | null;
  onSelectCase: (id: string) => void;
  onOpenUploadModal: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  auditCount: number;
}

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "cases", label: "Cases", icon: FolderKanban },
  { id: "documents", label: "Documents", icon: FileCheck2 },
  { id: "verification", label: "Verification", icon: ClipboardCheck },
  { id: "audit", label: "Audit Log", icon: History },
];

function statusCategory(status: string): "urgent" | "awaiting" | "completed" {
  if (status === "completed" || status === "rejected") return "completed";
  if (status === "awaiting_review") return "awaiting";
  return "awaiting";
}

function dotColor(status: string) {
  if (status === "completed") return "bg-emerald-500";
  if (status === "rejected") return "bg-slate-400";
  if (status === "awaiting_review") return "bg-amber-400";
  return "bg-slate-300";
}

export function Sidebar({
  activeTab,
  onSelectTab,
  investigations,
  selectedId,
  onSelectCase,
  onOpenUploadModal,
  mobileOpen,
  onCloseMobile,
  auditCount,
}: SidebarProps) {
  const renderCaseButton = (inv: InvestigationRow) => {
    const isSelected = inv.id === selectedId;
    const name =
      (inv.borrowers as unknown as { full_name: string } | null)?.full_name ??
      inv.reference ??
      inv.id.slice(0, 8);
    return (
      <button
        key={inv.id}
        type="button"
        onClick={() => {
          onSelectCase(inv.id);
          onCloseMobile();
        }}
        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
          isSelected ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
        }`}
      >
        <div className="min-w-0 pr-2">
          <p className="truncate font-medium">{name}</p>
          <p className={`font-mono text-[10px] ${isSelected ? "text-slate-300" : "text-slate-400"}`}>
            {inv.reference ?? inv.id.slice(0, 12)}
          </p>
        </div>
        <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor(inv.status)}`} />
      </button>
    );
  };

  const open = investigations.filter((i) => i.status !== "completed" && i.status !== "rejected");
  const closed = investigations.filter((i) => i.status === "completed" || i.status === "rejected");

  const sidebarBody = (
    <aside className="flex h-full w-64 flex-col border-r border-slate-200/90 bg-white">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <span className="block text-sm font-bold tracking-tight text-slate-900">OneCase</span>
            <span className="block text-[11px] text-slate-500">Shared Decision Support</span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Upload CTA */}
      <div className="px-4 pb-4">
        <button
          type="button"
          onClick={() => {
            onOpenUploadModal();
            onCloseMobile();
          }}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
        >
          <FolderPlus className="h-4 w-4 text-emerald-400" />
          New Investigation
        </button>
      </div>

      {/* Nav */}
      <nav className="space-y-1 px-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          let badge: number | null = null;
          if (item.id === "cases" && investigations.length > 0) badge = investigations.length;
          if (item.id === "audit" && auditCount > 0) badge = auditCount;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 ${isActive ? "text-slate-900" : "text-slate-400"}`} />
                {item.label}
              </span>
              {badge !== null && (
                <span className="text-xs font-medium text-slate-400">{badge}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Case switcher */}
      <div className="mt-6 flex-1 space-y-4 overflow-y-auto border-t border-slate-100 px-4 py-4">
        {investigations.length === 0 ? (
          <p className="text-xs leading-relaxed text-slate-400">
            No investigations yet. Click New Investigation to begin.
          </p>
        ) : (
          <>
            {open.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-amber-600">
                  <span>Open</span>
                  <span>{open.length}</span>
                </p>
                <div className="space-y-1">{open.map(renderCaseButton)}</div>
              </div>
            )}
            {closed.length > 0 && (
              <div>
                <p className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>Completed</span>
                  <span>{closed.length}</span>
                </p>
                <div className="space-y-1">{closed.map(renderCaseButton)}</div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="border-t border-slate-100 px-5 py-3.5 text-[11px] text-slate-400">
        Bank &amp; Insurer Shared Console
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block">{sidebarBody}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{sidebarBody}</div>
        </div>
      )}
    </>
  );
}
