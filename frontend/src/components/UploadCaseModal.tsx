"use client";

import React, { useState } from "react";
import { Loader2, X } from "lucide-react";
import { createInvestigation, uploadDocument } from "@/lib/queries";

interface UploadCaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}

const CATEGORIES = [
  { value: "identity", label: "National ID" },
  { value: "payslip", label: "Salary Slip" },
  { value: "loan_application", label: "Loan Application" },
  { value: "health_declaration", label: "Health Declaration" },
];

export function UploadCaseModal({ isOpen, onClose, onCreated }: UploadCaseModalProps) {
  const [borrowerName, setBorrowerName] = useState("");
  const [reference, setReference] = useState("");
  const [files, setFiles] = useState<{ file: File; category: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  function addFiles(fileList: FileList | null) {
    if (!fileList) return;
    const added = [...fileList].map((file) => ({ file, category: "identity" }));
    setFiles((prev) => [...prev, ...added]);
  }

  function removeFile(idx: number) {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!borrowerName.trim()) { setError("Applicant name is required."); return; }
    setError(null);
    setBusy(true);
    try {
      const id = await createInvestigation({
        borrowerName: borrowerName.trim(),
        reference: reference.trim() || undefined,
      });
      for (const { file, category } of files) {
        await uploadDocument(id, file, category);
      }
      setBorrowerName("");
      setReference("");
      setFiles([]);
      onCreated(id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create investigation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-semibold text-slate-900">New Investigation</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-lg bg-rose-50 px-4 py-2.5 text-xs text-rose-700">{error}</div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Applicant Name <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={borrowerName}
              onChange={(e) => setBorrowerName(e.target.value)}
              placeholder="Full name of the borrower"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Reference / Case Number (optional)
            </label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. OC-2024-001"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-slate-400 focus:bg-white"
            />
          </div>

          {/* File Upload */}
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Documents (optional — you can upload later)
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 py-4 text-xs text-slate-500 hover:border-slate-400">
              Click to add files (PDF, PNG, JPG, CSV, Excel)
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                className="hidden"
                onChange={(e) => addFiles(e.target.files)}
              />
            </label>
          </div>

          {files.length > 0 && (
            <ul className="space-y-2">
              {files.map(({ file, category }, idx) => (
                <li key={idx} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <span className="flex-1 truncate font-medium text-slate-700">{file.name}</span>
                  <select
                    value={category}
                    onChange={(e) => setFiles((prev) => prev.map((f, i) => i === idx ? { ...f, category: e.target.value } : f))}
                    className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs text-slate-700 outline-none"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                  <button type="button" onClick={() => removeFile(idx)} className="text-slate-400 hover:text-rose-500">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create Investigation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
