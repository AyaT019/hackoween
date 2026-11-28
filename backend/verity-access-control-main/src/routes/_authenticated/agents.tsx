import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Bot, Scale, FileSearch } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { PageHeader, StatusBadge, fmtDateTime } from "@/components/verity/status";
import { agentState } from "@/lib/management";
import { can } from "@/lib/session";

const auth = getRouteApi("/_authenticated");
export const Route = createFileRoute("/_authenticated/agents")({
  head: () => ({
    meta: [
      { title: "AI Agent Management — Verity" },
      { name: "description", content: "Execution status and history of the three Verity agents." },
      { property: "og:title", content: "AI Agent Management — Verity" },
      { property: "og:description", content: "Agent monitoring and observability." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AgentsPage,
});

const AGENTS = [
  { key: "fraud", name: "Fraud Detection", icon: FileSearch, findingSource: "fraud_agent" },
  { key: "compliance", name: "Regulatory & Insurance Compliance", icon: Scale, findingSource: "compliance_agent" },
  { key: "explanation", name: "Evidence & Explanation", icon: Bot, findingSource: null },
] as const;

function AgentsPage() {
  const { session } = auth.useRouteContext();
  const allowed = can(session).supervisor || can(session).orgAdmin;
  const [agent, setAgent] = useState<string>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["agent-runs-all"],
    enabled: allowed,
    queryFn: async () => {
      const [runs, findings] = await Promise.all([
        supabase
          .from("agent_runs")
          .select(
            "id,investigation_id,run_id,agent,status,model,instruction_version,input_refs,output,error,attempt,retry_of,started_at,finished_at,duration_ms,created_at,investigations(reference)",
          )
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("verification_findings")
          .select("source,status,superseded")
          .in("source", ["fraud_agent", "compliance_agent"])
          .eq("superseded", false),
      ]);
      if (runs.error) throw runs.error;
      return { runs: runs.data ?? [], findings: findings.data ?? [] };
    },
  });
  if (!allowed)
    return (
      <div>
        <PageHeader title="AI Agent Management" />
        <p className="p-6 text-sm text-muted-foreground">
          Only administrators and investigation supervisors can open this page.
        </p>
      </div>
    );
  const runs = q.data?.runs ?? [];
  const findings = q.data?.findings ?? [];
  const shown = agent === "all" ? runs : runs.filter((r) => r.agent === agent);
  const open = runs.find((r) => r.id === openId);

  return (
    <div>
      <PageHeader
        title="AI Agent Management"
        subtitle="Execution status, history and outputs of the three specialised agents"
      />
      <div className="grid gap-4 p-6 lg:grid-cols-3">
        {AGENTS.map((a) => {
          const mine = runs.filter((r) => r.agent === a.key);
          const ok = mine.filter((r) => r.status === "completed");
          const failed = mine.filter((r) => r.status === "failed");
          const durations = ok.map((r) => r.duration_ms ?? 0).filter((d) => d > 0);
          const avg = durations.length
            ? Math.round(durations.reduce((s, d) => s + d, 0) / durations.length / 100) / 10
            : null;
          const myFindings = a.findingSource
            ? findings.filter((f) => f.source === a.findingSource)
            : [];
          const unresolved = myFindings.filter((f) => f.status !== "resolved");
          const last = mine[0];
          return (
            <Card key={a.key}>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <CardTitle className="flex min-w-0 items-center gap-2 text-sm">
                  <a.icon className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate">{a.name}</span>
                </CardTitle>
                <StatusBadge value={agentState(mine, a.key)} />
              </CardHeader>
              <CardContent>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Last execution</dt>
                  <dd className="text-right">{fmtDateTime(last?.created_at)}</dd>
                  <dt className="text-muted-foreground">Total executions</dt>
                  <dd className="text-right tabular-nums">{mine.length}</dd>
                  <dt className="text-muted-foreground">Successful</dt>
                  <dd className="text-right tabular-nums">{ok.length}</dd>
                  <dt className="text-muted-foreground">Failed</dt>
                  <dd className="text-right tabular-nums">{failed.length}</dd>
                  <dt className="text-muted-foreground">Avg. duration</dt>
                  <dd className="text-right tabular-nums">{avg === null ? "—" : `${avg}s`}</dd>
                  <dt className="text-muted-foreground">Findings</dt>
                  <dd className="text-right tabular-nums">{a.findingSource ? myFindings.length : "—"}</dd>
                  <dt className="text-muted-foreground">Unresolved</dt>
                  <dd className="text-right tabular-nums">{a.findingSource ? unresolved.length : "—"}</dd>
                </dl>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <div className="px-6 pb-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Execution history</CardTitle>
            <select
              aria-label="Filter by agent"
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={agent}
              onChange={(e) => setAgent(e.target.value)}
            >
              <option value="all">All agents</option>
              {AGENTS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.name}
                </option>
              ))}
            </select>
          </CardHeader>
          <CardContent className="p-0">
            {q.isLoading ? (
              <p className="p-6 text-sm text-muted-foreground">Loading…</p>
            ) : !shown.length ? (
              <p className="p-6 text-sm text-muted-foreground">
                No agent executions yet. Run an analysis on an investigation to see them here.
              </p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Started</TableHead>
                    <TableHead>Agent</TableHead>
                    <TableHead>Investigation</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Attempt</TableHead>
                    <TableHead className="text-right">Duration</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shown.slice(0, 200).map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-xs">{fmtDateTime(r.started_at ?? r.created_at)}</TableCell>
                      <TableCell className="capitalize">{r.agent}</TableCell>
                      <TableCell className="font-mono text-xs">
                        <Link to="/investigations/$id" params={{ id: r.investigation_id }} className="text-primary hover:underline">
                          {r.investigations?.reference ?? "—"}
                        </Link>
                      </TableCell>
                      <TableCell><StatusBadge value={r.status} /></TableCell>
                      <TableCell className="tabular-nums">{r.attempt}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.duration_ms ? `${(r.duration_ms / 1000).toFixed(1)}s` : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <button className="text-sm text-primary hover:underline" onClick={() => setOpenId(r.id)}>
                          Inspect
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle className="capitalize">{open.agent} agent run</SheetTitle>
              </SheetHeader>
              <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Status</dt><dd><StatusBadge value={open.status} /></dd>
                <dt className="text-muted-foreground">Model</dt><dd className="font-mono text-xs">{open.model ?? "—"}</dd>
                <dt className="text-muted-foreground">Instruction version</dt><dd className="font-mono text-xs">{open.instruction_version ?? "unversioned (MVP)"}</dd>
                <dt className="text-muted-foreground">Attempt</dt><dd>{open.attempt}{open.retry_of ? " (retry)" : ""}</dd>
                <dt className="text-muted-foreground">Started</dt><dd>{fmtDateTime(open.started_at)}</dd>
                <dt className="text-muted-foreground">Finished</dt><dd>{fmtDateTime(open.finished_at)}</dd>
                <dt className="text-muted-foreground">Duration</dt><dd>{open.duration_ms ? `${(open.duration_ms / 1000).toFixed(1)}s` : "—"}</dd>
              </dl>
              {open.error && (
                <div className="mt-4 rounded border border-destructive/30 bg-danger-soft p-3 text-sm">
                  <div className="font-medium">Error</div>
                  {open.error}
                </div>
              )}
              <h3 className="mt-4 text-sm font-medium">Input references</h3>
              <p className="text-xs text-muted-foreground">
                IDs only — document content is never shown here.
              </p>
              <pre className="mt-1 max-h-60 overflow-auto rounded bg-muted p-2 text-xs">
                {JSON.stringify(open.input_refs, null, 2)}
              </pre>
              <h3 className="mt-4 text-sm font-medium">Structured output</h3>
              <pre className="mt-1 max-h-96 overflow-auto rounded bg-muted p-2 text-xs">
                {open.output ? JSON.stringify(open.output, null, 2) : "—"}
              </pre>
              <h3 className="mt-4 text-sm font-medium">Retry history (same investigation)</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {runs
                  .filter((r) => r.agent === open.agent && r.investigation_id === open.investigation_id)
                  .map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2">
                      <span>{fmtDateTime(r.created_at)}</span>
                      <StatusBadge value={r.status} />
                    </li>
                  ))}
              </ul>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
