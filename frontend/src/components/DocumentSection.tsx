"use client";

import React, { useRef, useState } from "react";
import { Eye, FileImage, Trash2, Upload, X } from "lucide-react";
import { DOC_SLOT_META } from "@/data/mockCases";
import {
  CaseRecord,
  DocSlotKey,
  DocStatus,
  DocumentSlotData,
} from "@/types/onecase";

interface DocumentSectionProps {
  caseData: CaseRecord;
  onUploadFile: (slotKey: DocSlotKey, file: File) => void;
  onClearFile: (slotKey: DocSlotKey) => void;
}

const SLOT_ORDER: DocSlotKey[] = ["id", "payslip", "loan_form", "health_form"];

const STATUS_PILLS: Record<DocStatus, { label: string; className: string }> = {
  verified: {
    label: "Consistent",
    className: "bg-emerald-50 text-emerald-700",
  },
  flagged: {
    label: "Flagged",
    className: "bg-rose-50 text-rose-700",
  },
  uploaded: {
    label: "Uploaded",
    className: "bg-amber-50 text-amber-700",
  },
  missing: {
    label: "Empty",
    className: "bg-slate-100 text-slate-500",
  },
};

export function DocumentSection({
  caseData,
  onUploadFile,
  onClearFile,
}: DocumentSectionProps) {
  const [previewDoc, setPreviewDoc] = useState<DocumentSlotData | null>(null);
  const inputRefs = useRef<Record<DocSlotKey, HTMLInputElement | null>>({
    id: null,
    payslip: null,
    loan_form: null,
    health_form: null,
  });

  const handleFileChange = (
    slotKey: DocSlotKey,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadFile(slotKey, file);
    }
    event.target.value = "";
  };

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Documents</h3>
          <p className="text-xs text-slate-500">
            Shared intake across Bank &amp; Insurer
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {SLOT_ORDER.map((slotKey) => {
          const doc = caseData.documents[slotKey];
          const meta = DOC_SLOT_META[slotKey];
          const pill = STATUS_PILLS[doc.status];

          return (
            <div
              key={slotKey}
              className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5"
            >
              <div>
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold text-slate-900">
                    {meta.label}
                  </h4>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${pill.className}`}
                  >
                    {pill.label}
                  </span>
                </div>

                {doc.previewUrl ? (
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(doc)}
                    className="group relative block w-full overflow-hidden rounded-lg border border-slate-200 bg-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={doc.previewUrl}
                      alt={`${meta.label} preview`}
                      className="h-32 w-full object-cover object-top"
                    />
                    <span className="absolute inset-0 flex items-center justify-center bg-slate-900/0 text-xs font-semibold text-white opacity-0 transition group-hover:bg-slate-900/40 group-hover:opacity-100">
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                      Preview
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => inputRefs.current[slotKey]?.click()}
                    className="flex h-32 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white text-center transition hover:border-slate-400"
                  >
                    <FileImage className="h-5 w-5 text-slate-400" />
                    <span className="text-xs font-medium text-slate-600">
                      Upload image
                    </span>
                  </button>
                )}

                <p className="mt-2 truncate text-[11px] text-slate-500">
                  {doc.fileName ?? meta.description}
                </p>
              </div>

              <div className="mt-3 flex items-center gap-1.5">
                <input
                  ref={(el) => {
                    inputRefs.current[slotKey] = el;
                  }}
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileChange(slotKey, e)}
                  className="hidden"
                  aria-label={`Upload ${meta.label}`}
                />
                <button
                  type="button"
                  onClick={() => inputRefs.current[slotKey]?.click()}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <Upload className="h-3.5 w-3.5 text-slate-400" />
                  {doc.previewUrl ? "Replace" : "Upload"}
                </button>
                {doc.previewUrl && (
                  <button
                    type="button"
                    onClick={() => onClearFile(slotKey)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition hover:text-rose-600"
                    aria-label={`Remove ${meta.label}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Preview Modal */}
      {previewDoc && previewDoc.previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`${previewDoc.label} preview`}
        >
          <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  {previewDoc.label} · {caseData.applicantName}
                </h4>
                <p className="text-xs text-slate-500">{previewDoc.fileName}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-slate-50 p-5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewDoc.previewUrl}
                alt={previewDoc.label}
                className="mx-auto max-h-[60vh] w-auto rounded-lg border border-slate-200 bg-white"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
