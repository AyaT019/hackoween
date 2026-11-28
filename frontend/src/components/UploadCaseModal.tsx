"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  FolderOpen,
  ImageIcon,
  Layers,
  Loader2,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { parseImageFilesInParallel } from "@/data/mockCases";
import { NewCaseUploadPayload } from "@/types/onecase";

interface UploadCaseModalProps {
  isOpen: boolean;
  nextIndex: number;
  onClose: () => void;
  onCreateCasesBatch: (payloads: NewCaseUploadPayload[]) => void;
}

export function UploadCaseModal({
  isOpen,
  nextIndex,
  onClose,
  onCreateCasesBatch,
}: UploadCaseModalProps) {
  const [stagedPayloads, setStagedPayloads] = useState<NewCaseUploadPayload[]>(
    []
  );
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  if (!isOpen) return null;

  const processFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;

    setIsParsing(true);
    try {
      const parsed = await parseImageFilesInParallel(
        arr,
        nextIndex + stagedPayloads.length
      );
      if (parsed.length > 0) {
        setStagedPayloads((prev) => [...prev, ...parsed]);
      }
    } finally {
      setIsParsing(false);
    }
  };

  const handleImport = () => {
    if (stagedPayloads.length === 0) return;
    onCreateCasesBatch(stagedPayloads);
    setStagedPayloads([]);
    onClose();
  };

  const totalDocs = stagedPayloads.reduce(
    (sum, p) => sum + Object.keys(p.files).length,
    0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Upload cases"
    >
      <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
              <Layers className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Upload Cases
              </h2>
              <p className="text-xs text-slate-500">
                Drop document images — data extraction happens automatically
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              if (e.dataTransfer.files) {
                void processFiles(e.dataTransfer.files);
              }
            }}
            className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
              isDragging
                ? "border-emerald-500 bg-emerald-50/50"
                : "border-slate-300 bg-slate-50/60"
            }`}
          >
            {isParsing ? (
              <div className="flex flex-col items-center py-2">
                <Loader2 className="h-7 w-7 animate-spin text-slate-700" />
                <p className="mt-2 text-xs font-medium text-slate-700">
                  Reading images...
                </p>
              </div>
            ) : (
              <>
                <ImageIcon className="mx-auto h-8 w-8 text-slate-400" />
                <h3 className="mt-3 text-sm font-semibold text-slate-900">
                  Drop document images here
                </h3>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                  Upload National IDs, salary slips, loan applications, and
                  health declarations. Name files or use subfolders to group
                  documents per applicant (e.g.{" "}
                  <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-[11px]">
                    OC-001/payslip.png
                  </code>
                  ). A backend agent will extract all data automatically.
                </p>

                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800">
                    <Upload className="h-3.5 w-3.5 text-emerald-400" />
                    Select Images
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={(e) => {
                        if (e.target.files) {
                          void processFiles(e.target.files);
                        }
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50">
                    <FolderOpen className="h-3.5 w-3.5 text-slate-500" />
                    Select Folder
                    <input
                      type="file"
                      multiple
                      {...({
                        webkitdirectory: "",
                        directory: "",
                      } as React.InputHTMLAttributes<HTMLInputElement>)}
                      onChange={(e) => {
                        if (e.target.files) {
                          void processFiles(e.target.files);
                        }
                        e.target.value = "";
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </>
            )}
          </div>

          {/* Staged Preview */}
          {stagedPayloads.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-500">
                  {stagedPayloads.length}{" "}
                  {stagedPayloads.length === 1 ? "case" : "cases"} ready · {totalDocs}{" "}
                  document images
                </h4>
                <button
                  type="button"
                  onClick={() => setStagedPayloads([])}
                  className="text-xs font-medium text-slate-500 hover:text-rose-600"
                >
                  Clear all
                </button>
              </div>

              <div className="max-h-48 space-y-2 overflow-y-auto">
                {stagedPayloads.map((item, idx) => {
                  const docCount = Object.keys(item.files).length;
                  const slotNames = Object.keys(item.files)
                    .map(
                      (k) =>
                        ({ id: "ID", payslip: "Payslip", loan_form: "Loan", health_form: "Health" }[k] ?? k)
                    )
                    .join(", ");

                  return (
                    <div
                      key={`${item.caseNumber}-${idx}`}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/40 px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {item.caseNumber}
                            <span className="ml-2 font-normal text-slate-500">
                              {item.label}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {docCount}/4 documents · {slotNames}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStagedPayloads((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="text-slate-400 hover:text-rose-600"
                        aria-label="Remove"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                After import, a backend agent will extract applicant names,
                income figures, professions, and ID details from the uploaded
                images and run cross-document consistency checks automatically.
              </p>
            </div>
          )}

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={stagedPayloads.length === 0}
              onClick={handleImport}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Layers className="h-4 w-4 text-emerald-400" />
              Import {stagedPayloads.length || ""}{" "}
              {stagedPayloads.length === 1 ? "Case" : "Cases"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
