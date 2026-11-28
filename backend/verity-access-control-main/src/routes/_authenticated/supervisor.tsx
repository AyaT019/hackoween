import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader, StatusBadge, fmtDate } from "@/components/verity/status";
import { isOverdue, supervisorBuckets } from "@/lib/management";
import { can } from "@/lib/session";

const auth = getRouteApi("/_authenticated");
export const Route = createFileRoute("/_authenticated/supervisor")({
  head: () => ({
    meta: [
      { title: "Supervision — Verity" },
      { name: "description", content: "Assignments, workload, deadlines and escalations." },
      { property: "og:title", content: "Supervision — Verity" },
      { property: "og:description", content: "Investigation supervision." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SupervisorPage,
});

const TABS = [
  ["unassigned", "Awaiting assignment"],
  ["overdue", "Overdue"],
  ["highPriority", "High priority / escalated"],
  ["awaitingDocs", "Awaiting external documents"],
  ["needsDecision", "Needs human decision"],
] as const;

function SupervisorPage() {
  const { session } = auth.useRouteContext();
  const allowed = can(session).supervisor;
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("unassigned");
  const [teamName, setTeamName] = useState("");
  const q = useQuery({
    queryKey: ["supervisor"],
    enabled: allowed,
    queryFn: async () => {
      const [inv, profiles, teams, members] = await Promise.all([
        supabase
          .from("investigations")
          .select(
            "id,reference,status,priority,due_at,assigned_to,awaiting_external_docs,escalation_level,team_id,borrowers(full_name)",
          )
          .order("created_at", { ascending: false }),
        supabase.from("profiles").select("id,full_name,email"),
        supabase.from("teams").select("*").order("name"),
        supabase.from("team_members").select("*"),
      ]);
      if (inv.error) throw inv.error;
      return {
        cases: inv.data ?? [],
        profiles: profiles.data ?? [],
        teams: teams.data ?? [],
        members: members.data ?? [],
      };
    },
  });
  if (!allowed)
    return (
      <div>
        <PageHeader title="Supervision" />
        <p className="p-6 text-sm text-muted-foreground">Only investigation supervisors and administrators can open this page.</p>
      </div>
    );
  const d = q.data;
  const cases = d?.cases ?? [];
  const buckets = supervisorBuckets(cases);
  const name = (id: string | null) => {
    const p = d?.profiles.find((x) => x.id === id);
    return p ? (p.full_name ?? p.email ?? "—") : "Unassigned";
  };
  const reload = () => qc.invalidateQueries({ queryKey: ["supervisor"] });
  async function assign(id: string, userId: string) {
    const r = await supabase.from("investigations").update({ assigned_to: userId || null }).eq("id", id);
    if (r.error) return void toast.error(r.error.message);
    toast.success("Assignment recorded");
    reload();
  }
  async function addTeam() {
    if (!teamName.trim()) return;
    const r = await supabase.from("teams").insert({ name: teamName.trim() });
    if (r.error) return void toast.error(r.error.message);
    setTeamName("");
    reload();
  }
  async function toggleMember(teamId: string, userId: string, on: boolean) {
    const r = on
      ? await supabase.from("team_members").insert({ team_id: teamId, user_id: userId })
      : await supabase.from("team_members").delete().eq("team_id", teamId).eq("user_id", userId);
    if (r.error) return void toast.error(r.error.message);
    reload();
  }
  const workload = (d?.profiles ?? [])
    .map((p) => {
      const mine = cases.filter((c) => c.assigned_to === p.id && c.status !== "completed");
      return { p, open: mine.length, overdue: mine.filter((c) => isOverdue(c)).length };
    })
    .filter((w) => w.open > 0 || (d?.members ?? []).some((m) => m.user_id === w.p.id))
    .sort((a, b) => b.open - a.open);
  const rows = buckets[tab];

  return (
    <div>
      <PageHeader title="Supervision" subtitle="Assignments, workload, deadlines and escalations. Final decisions stay with investigators." />
      <div className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-5">
        {TABS.map(([k, t]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-lg border bg-card p-4 text-left transition-colors ${tab === k ? "border-primary ring-1 ring-primary" : "hover:bg-accent"}`}
          >
            <div className="text-xs text-muted-foreground">{t}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{buckets[k].length}</div>
          </button>
        ))}
      </div>
      <div className="grid gap-4 px-6 pb-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle className="text-base">{TABS.find((t) => t[0] === tab)?.[1]}</CardTitle></CardHeader>
          <CardContent className="p-0">
            {!rows.length ? (
              <p className="p-6 text-sm text-muted-foreground">Nothing here right now.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reference</TableHead>
                    <TableHead>Borrower</TableHead>
                    <TableHead>Priority</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Assigned to</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-xs">
                        <Link to="/investigations/$id" params={{ id: c.id }} className="text-primary hover:underline">{c.reference}</Link>
                      </TableCell>
                      <TableCell>{c.borrowers?.full_name ?? "—"}</TableCell>
                      <TableCell>
                        <StatusBadge value={c.priority === "urgent" ? "critical" : c.priority} />
                        {c.escalation_level > 0 && <span className="ml-1 text-xs text-destructive">Esc. {c.escalation_level}</span>}
                      </TableCell>
                      <TableCell className={isOverdue(c) ? "font-medium text-destructive" : ""}>{fmtDate(c.due_at)}</TableCell>
                      <TableCell><StatusBadge value={c.status} /></TableCell>
                      <TableCell>
                        <select
                          aria-label={`Assign ${c.reference}`}
                          className="h-8 max-w-44 rounded-md border bg-background px-2 text-sm"
                          value={c.assigned_to ?? ""}
                          onChange={(e) => assign(c.id, e.target.value)}
                        >
                          <option value="">Unassigned</option>
                          {(d?.profiles ?? []).map((p) => (
                            <option key={p.id} value={p.id}>{p.full_name ?? p.email}</option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Team workload</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {!workload.length && <p className="text-muted-foreground">No assigned open cases.</p>}
              {workload.map((w) => (
                <div key={w.p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <span className="truncate">{name(w.p.id)}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {w.open} open{w.overdue ? <span className="text-destructive"> · {w.overdue} overdue</span> : null}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Teams</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex gap-2">
                <Input placeholder="New team name" value={teamName} onChange={(e) => setTeamName(e.target.value)} />
                <Button onClick={addTeam}>Add</Button>
              </div>
              {(d?.teams ?? []).map((t) => (
                <div key={t.id} className="rounded border p-2">
                  <div className="font-medium">{t.name}</div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {(d?.profiles ?? []).map((p) => {
                      const on = (d?.members ?? []).some((m) => m.team_id === t.id && m.user_id === p.id);
                      return (
                        <button
                          key={p.id}
                          onClick={() => toggleMember(t.id, p.id, !on)}
                          className={`rounded border px-1.5 py-0.5 text-xs ${on ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground"}`}
                        >
                          {p.full_name ?? p.email}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
