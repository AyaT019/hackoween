import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, Loader2, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DemoBadge, StatusBadge, fmtDate, fmtDateTime, fmtMoney } from "@/components/verity/status";
import { DocumentsPanel } from "@/components/verity/documents-panel";
import { FieldsPanel } from "@/components/verity/fields-panel";
import { FindingsPanel } from "@/components/verity/findings-panel";
import { ReasonDialog } from "@/components/verity/reason-dialog";
import {
  CaseManagement,
  DuplicateDocuments,
  ProcessingTimeline,
} from "@/components/verity/case-management";
import { processDocumentFn, runAnalysisFn } from "@/lib/pipeline.functions";
import { caseKey, loadInvestigation, type CaseData } from "@/lib/queries";
import { can, logAudit } from "@/lib/session";

const auth = getRouteApi("/_authenticated");
export const Route = createFileRoute("/_authenticated/investigations/$id")({
  validateSearch: (s: Record<string, unknown>): { autorun?: number } =>
    s["autorun"] ? { autorun: 1 } : {},
  head: () => ({
    meta: [
      { title: "Investigation workspace — Verity" },
      { name: "description", content: "Investigation workspace." },
      { property: "og:title", content: "Investigation — Verity" },
      { property: "og:description", content: "Investigation workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Workspace,
});

function Workspace() {
  const { id } = Route.useParams();
  const { autorun } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { session } = auth.useRouteContext();
  const perms = can(session);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: caseKey(id), queryFn: () => loadInvestigation(id) });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: caseKey(id) });
    qc.invalidateQueries({ queryKey: ["investigations"] });
  };
  const [sel, setSel] = useState<{ id: string | null; page: number | null }>({
    id: null,
    page: null,
  });
  const [running, setRunning] = useState<string | null>(null);
  const processDoc = useServerFn(processDocumentFn);
  const analyze = useServerFn(runAnalysisFn);
  const started = useRef(false);

  const data = q.data;
  useEffect(() => {
    if (data && !sel.id && data.documents[0]) setSel({ id: data.documents[0].id, page: null });
  }, [data, sel.id]);

  async function runPipeline() {
    if (!data) return;
    try {
      const pending = data.documents.filter(
        (d) =>
          d.storage_path && !d.replaced_by && (d.status === "uploaded" || d.status === "failed"),
      );
      for (const [i, d] of pending.entries()) {
        setRunning(`Processing document ${i + 1}/${pending.length}: ${d.file_name}`);
        const r = await processDoc({ data: { documentId: d.id } });
        if (r.status === "failed") toast.error(`${d.file_name}: ${r.message}`);
        refresh();
      }
      setRunning("Running checks and AI agents…");
      const r = await analyze({ data: { investigationId: id } });
      const failed = [
        !r.fraudOk && "Fraud agent",
        !r.compOk && "Compliance agent",
        !r.explOk && "Explanation agent",
      ].filter(Boolean);
      if (failed.length)
        toast.warning(`Checks completed (${r.flagged} flagged). Failed: ${failed.join(", ")}.`);
      else toast.success(`Analysis complete: ${r.checks} checks, ${r.flagged} flagged.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Analysis failed");
    } finally {
      setRunning(null);
      refresh();
    }
  }
  useEffect(() => {
    if (autorun && data && !started.current) {
      started.current = true;
      navigate({ to: ".", search: {}, replace: true });
      runPipeline();
    }
  }, [autorun, data]); // eslint-disable-line react-hooks/exhaustive-deps

  if (q.isLoading)
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  if (q.error)
    return (
      <p className="p-6 text-sm text-destructive">
        Could not load investigation: {(q.error as Error).message}
      </p>
    );
  if (!data?.inv)
    return (
      <div className="p-6">
        <p className="text-sm">Investigation not found, or you don't have access.</p>
        <Link to="/investigations" className="text-sm text-primary">
          Back to investigations
        </Link>
      </div>
    );
  const inv = data.inv;
  const locked = inv.status === "completed";
  const openHigh = data.findings.filter(
    (f) =>
      !f.superseded && f.status === "open" && (f.severity === "high" || f.severity === "critical"),
  );
  const analysed = !!inv.last_analysis_at;
  const blockers = [
    !analysed && "analysis has not been run",
    openHigh.length > 0 && `${openHigh.length} high-severity finding(s) still open`,
  ].filter(Boolean) as string[];

  async function complete(reason: string) {
    const r = await supabase
      .from("investigations")
      .update({
        status: "completed",
        final_resolution: reason,
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (r.error) return void toast.error(r.error.message);
    await logAudit(id, session.userId, "investigation.status_changed", {
      from: inv.status,
      to: "completed",
      resolution: reason,
    });
    refresh();
    toast.success("Investigation completed");
  }
  async function reopen(reason: string) {
    await supabase
      .from("investigations")
      .update({
        status: "awaiting_review",
        completed_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", id);
    await logAudit(id, session.userId, "investigation.status_changed", {
      from: "completed",
      to: "awaiting_review",
      reason,
    });
    refresh();
  }
  async function assign(userId: string) {
    const r = await supabase
      .from("investigations")
      .update({ assigned_to: userId === "none" ? null : userId })
      .eq("id", id);
    if (r.error) return void toast.error(r.error.message);
    await logAudit(id, session.userId, "investigation.assigned", { to: userId });
    refresh();
  }
  const onEvidence = (docId: string, page?: number | null) =>
    setSel({ id: docId, page: page ?? null });

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      <div className="flex flex-col gap-3 border-b bg-card px-4 py-3 lg:flex-row lg:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-lg font-semibold">{inv.reference}</h1>
            <StatusBadge value={inv.status} />
            <StatusBadge value={inv.analysis_status} />
            {inv.is_demo && <DemoBadge />}
          </div>
          <p className="truncate text-sm text-muted-foreground">
            {data.borrower?.full_name} · Loan {data.loan?.loan_reference} (
            {fmtMoney(data.loan?.amount, data.loan?.currency ?? "EUR")}) · Policy{" "}
            {data.insurance?.policy_number} · Last analysis {fmtDateTime(inv.last_analysis_at)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {perms.supervisor && (
            <Select value={inv.assigned_to ?? "none"} onValueChange={assign} disabled={locked}>
              <SelectTrigger className="h-9 w-44" aria-label="Assign investigator">
                <SelectValue placeholder="Assign" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {data.profiles.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.full_name ?? p.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {!locked && (
            <Button onClick={runPipeline} disabled={!!running}>
              {running ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Play className="mr-1 h-4 w-4" />
              )}
              {analysed ? "Re-run analysis" : "Run analysis"}
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link to="/investigations/$id/report" params={{ id }}>
              <FileText className="mr-1 h-4 w-4" />
              Report
            </Link>
          </Button>
          {!locked ? (
            <ReasonDialog
              title="Complete investigation — final resolution"
              confirmLabel="Complete"
              trigger={
                <Button
                  variant="outline"
                  disabled={blockers.length > 0}
                  title={blockers.join("; ")}
                >
                  <CheckCircle2 className="mr-1 h-4 w-4" />
                  Complete
                </Button>
              }
              onSubmit={complete}
            />
          ) : (
            <ReasonDialog
              title="Reopen investigation"
              confirmLabel="Reopen"
              trigger={
                <Button variant="outline">
                  <RotateCcw className="mr-1 h-4 w-4" />
                  Reopen
                </Button>
              }
              onSubmit={reopen}
            />
          )}
        </div>
      </div>
      {running && (
        <div className="border-b bg-info-soft px-4 py-2 text-sm text-primary">
          <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
          {running}
        </div>
      )}
      {!locked && blockers.length > 0 && analysed && (
        <div className="border-b bg-warning-soft px-4 py-1.5 text-xs">
          Completion requires: {blockers.join("; ")}.
        </div>
      )}
      {locked && (
        <div className="border-b bg-success-soft px-4 py-1.5 text-xs">
          Completed {fmtDateTime(inv.completed_at)} — {inv.final_resolution}
        </div>
      )}
      <div className="grid flex-1 grid-cols-1 lg:h-[calc(100vh-8rem)] lg:grid-cols-[300px_minmax(0,1fr)_440px]">
        <section className="min-h-0 border-r bg-card">
          <DocumentsPanel
            data={data}
            session={session}
            selected={sel.id}
            page={sel.page}
            onSelect={(i, p) => setSel({ id: i, page: p ?? null })}
            onChanged={refresh}
            canMedical={perms.medical}
            locked={locked}
          />
        </section>
        <section className="min-h-0 border-r">
          <FieldsPanel
            data={data}
            session={session}
            onChanged={refresh}
            onEvidence={onEvidence}
            locked={locked}
          />
        </section>
        <section className="min-h-0 bg-card">
          <FindingsPanel
            data={data}
            session={session}
            onChanged={refresh}
            onEvidence={onEvidence}
            locked={locked}
          />
        </section>
      </div>
      <CaseTabs
        id={id}
        data={data}
        medical={perms.medical}
        userId={session.userId}
        onChanged={refresh}
        locked={locked}
      />
    </div>
  );
}

function CaseTabs({
  id,
  data,
  medical,
  userId,
  onChanged,
  locked,
}: {
  id: string;
  data: CaseData;
  medical: boolean;
  userId: string;
  onChanged: () => void;
  locked: boolean;
}) {
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<"note" | "document_request">("note");
  const name = (u: string | null) => data.profiles.find((p) => p.id === u)?.full_name ?? "system";
  async function add() {
    const r = await supabase
      .from("investigation_notes")
      .insert({ investigation_id: id, author_id: userId, kind, body });
    if (r.error) return void toast.error(r.error.message);
    await logAudit(id, userId, kind === "note" ? "note.added" : "document.requested", { body });
    setBody("");
    onChanged();
  }
  return (
    <div className="border-t bg-card">
      <Tabs defaultValue="notes" className="p-4">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="notes">Notes & requests ({data.notes.length})</TabsTrigger>
          <TabsTrigger value="case">Case details</TabsTrigger>
          <TabsTrigger value="audit">Audit trail ({data.audit.length})</TabsTrigger>
          <TabsTrigger value="manage">Management</TabsTrigger>
          <TabsTrigger value="timeline">Processing timeline</TabsTrigger>
          <TabsTrigger value="duplicates">Duplicate files</TabsTrigger>
        </TabsList>
        <TabsContent value="manage">
          <CaseManagement data={data} userId={userId} locked={locked} onChanged={onChanged} />
        </TabsContent>
        <TabsContent value="timeline">
          <ProcessingTimeline data={data} />
        </TabsContent>
        <TabsContent value="duplicates">
          <DuplicateDocuments investigationId={id} />
        </TabsContent>
        <TabsContent value="notes" className="space-y-3">
          {!locked && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                <SelectTrigger className="sm:w-52">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="note">Investigation note</SelectItem>
                  <SelectItem value="document_request">Request additional document</SelectItem>
                </SelectContent>
              </Select>
              <Textarea
                className="min-h-10"
                placeholder={
                  kind === "note" ? "Add a note…" : "Describe the document needed and why…"
                }
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <Button onClick={add} disabled={!body.trim()}>
                Add
              </Button>
            </div>
          )}
          <ul className="space-y-2">
            {data.notes.map((n) => (
              <li key={n.id} className="rounded border p-2 text-sm">
                <div className="mb-1 flex gap-2 text-xs text-muted-foreground">
                  <StatusBadge value={n.kind} />
                  {name(n.author_id)} · {fmtDateTime(n.created_at)}
                </div>
                {n.body}
              </li>
            ))}
          </ul>
        </TabsContent>
        <TabsContent value="case" className="grid gap-4 text-sm md:grid-cols-4">
          <div>
            <h3 className="mb-1 font-medium">Borrower</h3>
            <p>{data.borrower?.full_name}</p>
            <p className="text-muted-foreground">
              ID {data.borrower?.id_number} · born {fmtDate(data.borrower?.date_of_birth)}
            </p>
            <p className="text-muted-foreground">Ref {data.borrower?.borrower_reference ?? "—"}</p>
          </div>
          <div>
            <h3 className="mb-1 font-medium">Loan</h3>
            <p>{data.loan?.bank_name}</p>
            <p className="text-muted-foreground">
              {fmtMoney(data.loan?.amount, data.loan?.currency ?? "EUR")} ·{" "}
              {data.loan?.duration_months} months · {fmtDate(data.loan?.start_date)} →{" "}
              {fmtDate(data.loan?.end_date)}
            </p>
            <p className="text-muted-foreground">
              Income {fmtMoney(data.loan?.declared_income)} · {data.loan?.employer_name}
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-medium">Insurance</h3>
            <p>
              {data.insurance?.provider} — {data.insurance?.product}
            </p>
            <p className="text-muted-foreground">
              Insured {fmtMoney(data.insurance?.insured_amount)} · premium{" "}
              {fmtMoney(data.insurance?.premium_amount)}/{data.insurance?.premium_frequency}
            </p>
            <p className="text-muted-foreground">
              {fmtDate(data.insurance?.coverage_start)} → {fmtDate(data.insurance?.coverage_end)} ·{" "}
              {data.insurance?.occupation}
            </p>
          </div>
          <div>
            <h3 className="mb-1 font-medium">Health declaration</h3>
            {medical ? (
              data.health ? (
                <p>{data.health.declaration}</p>
              ) : (
                <p className="text-muted-foreground">None on file.</p>
              )
            ) : (
              <p className="text-muted-foreground">Restricted to insurance reviewers.</p>
            )}
          </div>
        </TabsContent>
        <TabsContent value="audit">
          <ul className="max-h-72 space-y-1 overflow-y-auto font-mono text-xs">
            {data.audit.map((a) => (
              <li key={a.id} className="flex gap-3 border-b py-1">
                <span className="w-40 shrink-0 text-muted-foreground">
                  {fmtDateTime(a.created_at)}
                </span>
                <span className="w-56 shrink-0 font-semibold">{a.event_type}</span>
                <span className="w-32 shrink-0">{name(a.actor_id)}</span>
                <span className="truncate text-muted-foreground">{JSON.stringify(a.details)}</span>
              </li>
            ))}
          </ul>
        </TabsContent>
      </Tabs>
    </div>
  );
}
