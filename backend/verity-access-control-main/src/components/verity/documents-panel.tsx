import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ExternalLink,
  FileImage,
  FileText,
  Loader2,
  PenLine,
  RefreshCw,
  Upload,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { StatusBadge, fmtDateTime } from "@/components/verity/status";
import { DOC_TYPES, DOC_TYPE_LABEL, UPLOAD_CATEGORIES } from "@/lib/fields";
import { processDocumentFn } from "@/lib/pipeline.functions";
import { signedUrl, type CaseData } from "@/lib/queries";
import { logAudit, type SessionInfo } from "@/lib/session";
import { cn } from "@/lib/utils";

export function DocumentsPanel({
  data,
  session,
  selected,
  page,
  onSelect,
  onChanged,
  canMedical,
  locked,
}: {
  data: CaseData;
  session: SessionInfo;
  selected: string | null;
  page: number | null;
  onSelect: (id: string, page?: number | null) => void;
  onChanged: () => void;
  canMedical: boolean;
  locked: boolean;
}) {
  const docs = data.documents.filter((d) => !d.replaced_by);
  const doc = docs.find((d) => d.id === selected) ?? null;
  const processDoc = useServerFn(processDocumentFn);
  const [busy, setBusy] = useState<string | null>(null);
  const [cat, setCat] = useState("identity");
  const url = useQuery({
    queryKey: ["signed", doc?.storage_path],
    queryFn: () => signedUrl(doc!.storage_path!),
    enabled: !!doc?.storage_path,
    staleTime: 5 * 60_000,
  });

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    for (const file of [...files]) {
      if (!["application/pdf", "image/png", "image/jpeg"].includes(file.type)) {
        toast.error(`${file.name}: unsupported type`);
        continue;
      }
      const path = `${data.inv!.id}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
      const up = await supabase.storage
        .from("case-documents")
        .upload(path, file, { contentType: file.type });
      if (up.error) {
        toast.error(up.error.message);
        continue;
      }
      const medical = cat === "medical";
      const side = UPLOAD_CATEGORIES.find((c) => c.value === cat)?.side ?? "bank";
      const prev = docs.find((d) => d.declared_category === cat && !medical);
      const ins = await supabase
        .from("documents")
        .insert({
          investigation_id: data.inv!.id,
          side,
          declared_category: medical ? "other" : cat,
          classified_type: medical ? "other" : cat,
          storage_path: path,
          file_name: file.name,
          mime_type: file.type,
          size_bytes: file.size,
          is_medical: medical,
          uploaded_by: session.userId,
        })
        .select("id")
        .single();
      if (ins.error) {
        toast.error(ins.error.message);
        continue;
      }
      await logAudit(data.inv!.id, session.userId, "document.uploaded", {
        document_id: ins.data.id,
        file_name: file.name,
        category: cat,
      });
      const r = await processDoc({ data: { documentId: ins.data.id } });
      toast[r.status === "failed" ? "error" : "success"](`${file.name}: ${r.message}`);
      if (
        prev &&
        r.status !== "failed" &&
        window.confirm(`Mark "${prev.file_name}" as replaced by "${file.name}"?`)
      ) {
        await supabase.from("documents").update({ replaced_by: ins.data.id }).eq("id", prev.id);
        await logAudit(data.inv!.id, session.userId, "document.replaced", {
          old: prev.id,
          new: ins.data.id,
        });
      }
    }
    onChanged();
  }
  async function reprocess(id: string) {
    setBusy(id);
    try {
      const r = await processDoc({ data: { documentId: id, force: true } });
      toast[r.status === "failed" ? "error" : "success"](r.message);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Processing failed");
    } finally {
      setBusy(null);
      onChanged();
    }
  }
  async function reclassify(id: string, type: string, old: string | null) {
    const r = await supabase
      .from("documents")
      .update({ classified_type: type, classification_corrected_by: session.userId })
      .eq("id", id);
    if (r.error) return void toast.error(r.error.message);
    await logAudit(data.inv!.id, session.userId, "document.reclassified", {
      document_id: id,
      from: old,
      to: type,
    });
    onChanged();
  }
  async function manual(id: string) {
    const r = await supabase
      .from("documents")
      .update({
        status: "processed",
        processing_mode: "manual",
        error: null,
        processed_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (r.error) return void toast.error(r.error.message);
    await logAudit(data.inv!.id, session.userId, "document.manual_processing", { document_id: id });
    toast.success("Marked as manually processed — add values in the extracted information panel.");
    onChanged();
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b p-3">
        <h2 className="text-sm font-semibold">
          Documents <span className="font-normal text-muted-foreground">({docs.length})</span>
        </h2>
        {!locked && (
          <div className="mt-2 flex gap-2">
            <Select value={cat} onValueChange={setCat}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UPLOAD_CATEGORIES.filter((c) => c.value !== "medical" || canMedical).map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {DOC_TYPE_LABEL[c.value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border bg-card px-2 text-xs font-medium hover:bg-muted">
              <Upload className="h-3.5 w-3.5" />
              Upload
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg"
                className="sr-only"
                aria-label="Upload more documents"
                onChange={(e) => {
                  upload(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        )}
      </div>
      <ul className="max-h-[38vh] overflow-y-auto border-b">
        {docs.map((d) => (
          <li key={d.id}>
            <button
              onClick={() => onSelect(d.id)}
              className={cn(
                "flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-muted",
                d.id === selected && "bg-info-soft",
              )}
            >
              {d.mime_type?.startsWith("image") ? (
                <FileImage className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              ) : (
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{d.file_name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {d.side === "bank" ? "Bank" : "Insurance"} ·{" "}
                  {DOC_TYPE_LABEL[d.classified_type ?? "other"] ?? d.classified_type}
                  {d.is_medical && " · medical"}
                </span>
              </span>
              <StatusBadge value={d.status} />
            </button>
          </li>
        ))}
        {!docs.length && (
          <li className="p-3 text-sm text-muted-foreground">No documents uploaded.</li>
        )}
      </ul>
      {doc && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-2 border-b p-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{doc.file_name}</span>
              {url.data && (
                <a
                  href={url.data}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-muted-foreground">
              <span>Mode: {doc.processing_mode ?? "—"}</span>
              <span>Pages: {doc.page_count ?? "—"}</span>
              <span>Size: {doc.size_bytes ? `${(doc.size_bytes / 1024).toFixed(0)} KB` : "—"}</span>
              <span>Attempts: {doc.attempts}</span>
              <span className="col-span-2">Processed: {fmtDateTime(doc.processed_at)}</span>
              {doc.classification_confidence !== null && (
                <span className="col-span-2">
                  Classification confidence:{" "}
                  {Math.round(Number(doc.classification_confidence) * 100)}%
                  {doc.classification_corrected_by && " (corrected by reviewer)"}
                </span>
              )}
            </div>
            {doc.processing_mode === "demo" && (
              <p className="rounded bg-accent p-1.5 text-accent-foreground">
                Fictional demo document — values were seeded, not produced by AI.
              </p>
            )}
            {doc.processing_mode === "manual" && (
              <p className="rounded bg-warning-soft p-1.5">
                Manually processed — no AI extraction.
              </p>
            )}
            {doc.error && (
              <p className="rounded bg-danger-soft p-1.5 text-destructive">{doc.error}</p>
            )}
            {Array.isArray((doc.analysis as { observations?: string[] })?.observations) &&
              (doc.analysis as { observations: string[] }).observations.length > 0 && (
                <div className="rounded border p-1.5">
                  <div className="font-medium text-foreground">Document observations</div>
                  <ul className="list-disc pl-4">
                    {(doc.analysis as { observations: string[] }).observations.map((o, i) => (
                      <li key={i}>{o}</li>
                    ))}
                  </ul>
                </div>
              )}
            {!locked && (
              <div className="flex flex-wrap gap-1.5">
                <Select
                  value={doc.classified_type ?? "other"}
                  onValueChange={(v) => reclassify(doc.id, v, doc.classified_type)}
                >
                  <SelectTrigger className="h-7 w-44 text-xs" aria-label="Correct classification">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DOC_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {DOC_TYPE_LABEL[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {doc.storage_path && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={busy === doc.id}
                    onClick={() => reprocess(doc.id)}
                  >
                    {busy === doc.id ? (
                      <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                    ) : (
                      <RefreshCw className="mr-1 h-3 w-3" />
                    )}
                    {doc.status === "failed" ? "Retry" : "Reprocess"}
                  </Button>
                )}
                {(doc.status === "failed" ||
                  doc.status === "needs_review" ||
                  doc.status === "uploaded") && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => manual(doc.id)}
                  >
                    <PenLine className="mr-1 h-3 w-3" />
                    Enter manually
                  </Button>
                )}
              </div>
            )}
          </div>
          <div className="min-h-[320px] flex-1 bg-muted">
            {!doc.storage_path ? (
              <div className="flex h-full items-center justify-center p-4 text-center text-xs text-muted-foreground">
                No original file for this fictional demo document.
                <br />
                Its seeded values are shown in the extracted information panel.
              </div>
            ) : url.isLoading ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : url.data ? (
              doc.mime_type === "application/pdf" ? (
                <iframe
                  key={`${doc.id}-${page}`}
                  title={doc.file_name}
                  src={`${url.data}#page=${page ?? 1}`}
                  className="h-full min-h-[320px] w-full"
                />
              ) : (
                <img src={url.data} alt={doc.file_name} className="h-full w-full object-contain" />
              )
            ) : (
              <p className="p-4 text-xs text-destructive">Preview unavailable.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
