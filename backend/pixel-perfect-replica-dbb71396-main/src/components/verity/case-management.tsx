import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { StatusBadge, fmtDateTime } from "@/components/verity/status";
import { isOverdue } from "@/lib/management";
import { logAudit } from "@/lib/session";
import type { CaseData } from "@/lib/queries";

/** Priority, escalation, deadline and external-document controls for one investigation. */
export function CaseManagement({
  data,
  userId,
  locked,
  onChanged,
}: {
  data: CaseData;
  userId: string;
  locked: boolean;
  onChanged: () => void;
}) {
  const inv = data.inv!;
  async function update(patch: Record<string, unknown>, event: string) {
    const r = await supabase.from("investigations").update(patch as never).eq("id", inv.id);
    if (r.error) return void toast.error(r.error.message);
    await logAudit(inv.id, userId, event, patch);
    onChanged();
  }
  const overdue = isOverdue(inv);
  return (
    <div className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <label className="block">
        <span className="mb-1 block text-xs text-muted-foreground">Priority</span>
        <select
          disabled={locked}
          className="h-9 w-full rounded-md border bg-background px-2"
          value={inv.priority}
          onChange={(e) => update({ priority: e.target.value }, "investigation.priority_changed")}
        >
          {["low", "normal", "high", "urgent"].map((p) => (
            <option key={p} value={p}>{p[0]!.toUpperCase() + p.slice(1)}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-muted-foreground">Escalation level</span>
        <select
          disabled={locked}
          className="h-9 w-full rounded-md border bg-background px-2"
          value={inv.escalation_level}
          onChange={(e) =>
            update({ escalation_level: Number(e.target.value) }, "investigation.escalation_changed")
          }
        >
          <option value={0}>None</option>
          <option value={1}>Level 1 — team lead</option>
          <option value={2}>Level 2 — supervisor</option>
          <option value={3}>Level 3 — senior management</option>
        </select>
      </label>
      <label className="block">
        <span className="mb-1 block text-xs text-muted-foreground">
          Deadline {overdue && <span className="font-medium text-destructive">· overdue</span>}
        </span>
        <Input
          type="date"
          disabled={locked}
          value={inv.due_at ? inv.due_at.slice(0, 10) : ""}
          onChange={(e) =>
            e.target.value &&
            update({ due_at: new Date(e.target.value + "T17:00:00").toISOString() }, "investigation.deadline_changed")
          }
        />
      </label>
      <label className="flex items-end gap-2 pb-2">
        <Switch
          disabled={locked}
          checked={inv.awaiting_external_docs}
          onCheckedChange={(v) =>
            update({ awaiting_external_docs: v }, v ? "investigation.awaiting_documents" : "investigation.documents_received")
          }
        />
        Awaiting external documents
      </label>
    </div>
  );
}

/** Processing timeline: documents, verification services, each agent, status changes, assignments. */
export function ProcessingTimeline({ data }: { data: CaseData }) {
  const id = data.inv!.id;
  const extra = useQuery({
    queryKey: ["case-history", id],
    queryFn: async () => {
      const [s, a] = await Promise.all([
        supabase.from("investigation_status_history").select("*").eq("investigation_id", id),
        supabase.from("investigation_assignments").select("*").eq("investigation_id", id),
      ]);
      return { status: s.data ?? [], assignments: a.data ?? [] };
    },
  });
  const name = (u: string | null) =>
    data.profiles.find((p) => p.id === u)?.full_name ?? (u ? "a user" : "nobody");
  type Ev = { at: string; kind: string; title: string; status?: string | undefined; detail?: string | undefined };
  const evs: Ev[] = [
    ...data.audit
      .filter((e) => e.event_type.startsWith("document.") || e.event_type === "verification.executed" || e.event_type.startsWith("analysis."))
      .map((e) => {
        const d = e.details as Record<string, unknown>;
        return {
          at: e.created_at,
          kind: e.event_type.startsWith("document.") ? "Document processing" : e.event_type === "verification.executed" ? "Verification services" : "Analysis",
          title: e.event_type.replace(/[._]/g, " "),
          detail: d["file_name"] ? String(d["file_name"]) : d["checks"] !== undefined ? `${String(d["checks"])} checks, ${String(d["flagged"])} flagged` : undefined,
        };
      }),
    ...data.runs.map((r) => ({
      at: r.started_at ?? r.created_at,
      kind: "AI agent",
      title: `${r.agent} agent`,
      status: r.status,
      detail: r.duration_ms ? `${(r.duration_ms / 1000).toFixed(1)}s` : (r.error ?? undefined),
    })),
    ...(extra.data?.status ?? []).map((s) => ({
      at: s.created_at,
      kind: "Status",
      title: `${s.field}: ${s.from_value ?? "—"} → ${s.to_value ?? "—"}`,
      detail: `by ${name(s.changed_by)}`,
    })),
    ...(extra.data?.assignments ?? []).map((a) => ({
      at: a.created_at,
      kind: "Assignment",
      title: `Assigned to ${name(a.assigned_to)}`,
      detail: `previously ${name(a.previous_assignee)}, by ${name(a.assigned_by)}`,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  if (!evs.length) return <p className="text-sm text-muted-foreground">No processing activity yet.</p>;
  return (
    <ol className="relative max-h-96 space-y-3 overflow-y-auto border-l pl-4">
      {evs.map((e, i) => (
        <li key={i} className="text-sm">
          <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border bg-card" />
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{fmtDateTime(e.at)}</span>
            <span className="rounded bg-muted px-1.5 text-[11px]">{e.kind}</span>
            <span className="font-medium capitalize">{e.title}</span>
            {e.status && <StatusBadge value={e.status} />}
          </div>
          {e.detail && <div className="text-xs text-muted-foreground">{e.detail}</div>}
        </li>
      ))}
    </ol>
  );
}

/** Identical files (same SHA-256) found in other investigations the viewer may open. */
export function DuplicateDocuments({ investigationId }: { investigationId: string }) {
  const q = useQuery({
    queryKey: ["duplicates", investigationId],
    queryFn: async () => {
      const r = await supabase.rpc("find_duplicate_documents", { _investigation: investigationId });
      if (r.error) throw r.error;
      return r.data ?? [];
    },
  });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Checking…</p>;
  if (!q.data?.length)
    return (
      <p className="text-sm text-muted-foreground">
        No identical files found in other investigations you can access. Only uploaded files are
        fingerprinted; fictional demo documents have no file.
      </p>
    );
  return (
    <div className="space-y-2 text-sm">
      <p className="text-muted-foreground">
        An identical file is not proof of fraud — it can be a legitimate re-submission. Review the
        linked case before drawing conclusions.
      </p>
      {q.data.map((d) => (
        <div key={`${d.document_id}-${d.other_document_id}`} className="rounded border p-2">
          <span className="font-medium">{d.file_name}</span> is byte-for-byte identical to{" "}
          <span className="font-medium">{d.other_file_name}</span> in{" "}
          <Link to="/investigations/$id" params={{ id: d.other_investigation_id }} className="font-mono text-primary hover:underline">
            {d.other_reference}
          </Link>
          <div className="font-mono text-[11px] text-muted-foreground">SHA-256 {d.sha256.slice(0, 16)}…</div>
        </div>
      ))}
    </div>
  );
}
