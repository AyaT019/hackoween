"use client";

import React, { useRef, useState } from "react";
import { CheckCircle2, Eye, FileImage, Loader2, Trash2, Upload, X } from "lucide-react";
import type { CaseData } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import { deleteDocument, documentParty, signedUrl } from "@/lib/queries";
import { processDocument } from "@/lib/pipeline";

const DOC_TYPE_LABEL: Record<string, string> = {
  identity: "National ID",
  payslip: "Salary Slip",
  loan_application: "Loan Application",
  health_declaration: "Health Declaration",
  bank_statement: "Bank Statement",
  other: "Other",
};

const DOC_STATUS_PILLS: Record<string, { label: string; className: string }> = {
  processed: { label: "Processed", className: "bg-emerald-50 text-emerald-700" },
  failed: { label: "Failed", className: "bg-rose-50 text-rose-700" },
  uploaded: { label: "Uploaded", className: "bg-amber-50 text-amber-700" },
  processing: { label: "Processing…", className: "bg-blue-50 text-blue-700" },
  needs_review: { label: "Needs Review", className: "bg-orange-50 text-orange-700" },
};

type Doc = CaseData["documents"][number];

interface DocumentSectionProps {
  caseData: CaseData;
  onChanged: () => void;
}

export function DocumentSection({ caseData, onChanged }: DocumentSectionProps) {
  const [previewDoc, setPreviewDoc] = useState<Doc | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [category, setCategory] = useState("identity");
  // Track per-document processing state: docId -> "processing" | "done" | "failed" | message
  const [processingStatus, setProcessingStatus] = useState<Record<string, { state: "processing" | "done" | "failed"; msg: string }>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);

  const docs = caseData.documents.filter((d) => !(d as { replaced_by?: string }).replaced_by);

  async function openPreview(doc: Doc) {
    setPreviewDoc(doc);
    setPreviewUrl(null);
    if ((doc as { storage_path?: string }).storage_path) {
      setPreviewLoading(true);
      try {
        const url = await signedUrl((doc as { storage_path: string }).storage_path);
        setPreviewUrl(url);
      } catch {
        setPreviewUrl(null);
      } finally {
        setPreviewLoading(false);
      }
    }
  }

  async function handleDelete(doc: Doc) {
    if (!caseData.inv) return;
    if (!window.confirm("Delete this document?")) return;
    setDeletingId(doc.id);
    try {
      await deleteDocument(
        caseData.inv.id,
        doc.id,
        (doc as { file_name?: string }).file_name,
        (doc as { storage_path?: string }).storage_path
      );
      onChanged();
    } catch (e) {
      alert(e instanceof Error ? e.message : "Failed to delete document");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleUpload(files: FileList | null) {
    if (!files?.length || !caseData.inv) return;
    setUploading(true);
    const uploadedIds: string[] = [];
    try {
      for (const file of [...files]) {
        const path = `${caseData.inv.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
        const { error: upErr } = await supabase.storage
          .from("case-documents")
          .upload(path, file, { contentType: file.type });
        if (upErr) { console.error(upErr); continue; }

        const { data: docRow, error: dbErr } = await supabase.from("documents").insert({
          investigation_id: caseData.inv.id,
          side: "bank",
          declared_category: category,
          classified_type: category,
          storage_path: path,
          file_name: file.name,
          mime_type: file.type,
          size_bytes: file.size,
        }).select("id").single();

        if (dbErr || !docRow) { console.error(dbErr); continue; }
        uploadedIds.push(docRow.id as string);
      }
      onChanged();
    } finally {
      setUploading(false);
    }

    // Trigger AI extraction for each uploaded document (fire-and-forget with status tracking)
    for (const docId of uploadedIds) {
      setProcessingStatus((prev) => ({ ...prev, [docId]: { state: "processing", msg: "Extracting with AI…" } }));
      processDocument(docId)
        .then((result) => {
          setProcessingStatus((prev) => ({
            ...prev,
            [docId]: { state: result.status === "failed" ? "failed" : "done", msg: result.message },
          }));
          onChanged(); // refresh to pick up status change
        })
        .catch((e: Error) => {
          setProcessingStatus((prev) => ({
            ...prev,
            [docId]: { state: "failed", msg: e.message ?? "Processing failed" },
          }));
        });
    }
  }

  return (
    <section className="rounded-xl border border-slate-200/80 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Documents</h3>
          <p className="text-xs text-slate-500">
            {docs.length} document{docs.length !== 1 ? "s" : ""} · Shared intake Bank &amp; Insurer
          </p>
        </div>

        {/* Upload controls */}
        <div className="flex items-center gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-slate-400"
          >
            {Object.entries(DOC_TYPE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="hidden"
            onChange={(e) => { handleUpload(e.target.files); e.target.value = ""; }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            Upload
          </button>
        </div>
      </div>

      {docs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-10 text-center">
          <FileImage className="h-8 w-8 text-slate-400" />
          <p className="mt-2 text-xs text-slate-500">No documents yet. Upload using the button above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {docs.map((doc) => {
            const d = doc as typeof doc & {
              file_name?: string;
              status?: string;
              classified_type?: string;
              storage_path?: string;
              side?: string;
            };
            // Show live processing state if we just uploaded it
            const liveStatus = processingStatus[d.id];
            const displayStatus = liveStatus?.state === "processing" ? "processing" : d.status ?? "uploaded";
            const pill = DOC_STATUS_PILLS[displayStatus] ?? { label: displayStatus, className: "bg-slate-100 text-slate-500" };
            const party = documentParty(d.classified_type);
            const partyPill =
              party === "bank"
                ? { label: "Bank", className: "bg-sky-50 text-sky-700" }
                : party === "insurer"
                ? { label: "Insurer", className: "bg-violet-50 text-violet-700" }
                : { label: "Shared", className: "bg-slate-100 text-slate-600" };

            return (
              <div
                key={d.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-slate-50/40 p-3.5"
              >
                <div>
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <h4 className="text-xs font-semibold text-slate-900 truncate">
                        {DOC_TYPE_LABEL[d.classified_type ?? "other"] ?? d.classified_type}
                      </h4>
                      <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${partyPill.className}`}>
                        {partyPill.label}
                      </span>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${pill.className}`}>
                      {liveStatus?.state === "processing" ? (
                        <span className="inline-flex items-center gap-1">
                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                          Extracting
                        </span>
                      ) : pill.label}
                    </span>
                  </div>

                  {/* Live processing feedback */}
                  {liveStatus && liveStatus.state !== "processing" && (
                    <p className={`mb-1.5 text-[10px] leading-tight ${liveStatus.state === "done" ? "text-emerald-700" : "text-rose-600"}`}>
                      {liveStatus.state === "done" ? "✓" : "✗"} {liveStatus.msg}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => openPreview(doc)}
                    className="flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white text-center transition hover:bg-slate-50"
                  >
                    <FileImage className="h-5 w-5 text-slate-400" />
                    <span className="text-[11px] text-slate-500 truncate max-w-full px-2">
                      {d.file_name ?? "Untitled"}
                    </span>
                  </button>
                </div>

                <div className="mt-3 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPreview(doc)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5 text-slate-400" />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(doc)}
                    disabled={deletingId === doc.id}
                    className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-100 disabled:opacity-50"
                    title="Delete document"
                  >
                    {deletingId === doc.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  {DOC_TYPE_LABEL[(previewDoc as { classified_type?: string }).classified_type ?? "other"]}
                </h4>
                <p className="text-xs text-slate-500">
                  {(previewDoc as { file_name?: string }).file_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setPreviewDoc(null); setPreviewUrl(null); }}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="bg-slate-50 p-5 min-h-[320px] flex items-center justify-center">
              {previewLoading ? (
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
              ) : previewUrl ? (
                (previewDoc as { mime_type?: string }).mime_type === "application/pdf" ? (
                  <iframe
                    title={(previewDoc as { file_name?: string }).file_name}
                    src={previewUrl}
                    className="h-[60vh] w-full rounded-lg border border-slate-200"
                  />
                ) : ((previewDoc as { mime_type?: string }).mime_type ?? "").startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={previewUrl}
                    alt={(previewDoc as { file_name?: string }).file_name}
                    className="mx-auto max-h-[60vh] w-auto rounded-lg border border-slate-200 bg-white"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-3 text-center">
                    <FileImage className="h-10 w-10 text-slate-400" />
                    <p className="text-xs text-slate-600">
                      {(previewDoc as { file_name?: string }).file_name}
                    </p>
                    <a
                      href={previewUrl}
                      download={(previewDoc as { file_name?: string }).file_name}
                      className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      Download File
                    </a>
                  </div>
                )
              ) : (
                <p className="text-xs text-slate-400">No preview available for this document.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
