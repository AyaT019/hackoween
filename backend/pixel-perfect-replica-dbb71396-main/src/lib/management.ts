// Pure helpers for Phase 2 investigation management and agent observability.

export type Priority = "low" | "normal" | "high" | "urgent";
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export interface QueueCase {
  id: string;
  status: string;
  priority: string;
  due_at: string | null;
  assigned_to: string | null;
  awaiting_external_docs: boolean;
  escalation_level: number;
}

/** Overdue = past its deadline and not completed. Derived at read time, never stored. */
export function isOverdue(c: Pick<QueueCase, "status" | "due_at">, now = new Date()) {
  return c.status !== "completed" && !!c.due_at && new Date(c.due_at).getTime() < now.getTime();
}

export function sortQueue<T extends QueueCase>(cases: T[], now = new Date()): T[] {
  return [...cases].sort((a, b) => {
    const o = Number(isOverdue(b, now)) - Number(isOverdue(a, now));
    if (o) return o;
    const p =
      (PRIORITY_RANK[a.priority as Priority] ?? 9) - (PRIORITY_RANK[b.priority as Priority] ?? 9);
    if (p) return p;
    return (a.due_at ?? "9999").localeCompare(b.due_at ?? "9999");
  });
}

/** Supervisor buckets. A case can appear in several. */
export function supervisorBuckets<T extends QueueCase>(cases: T[], now = new Date()) {
  const open = cases.filter((c) => c.status !== "completed");
  return {
    unassigned: sortQueue(
      open.filter((c) => !c.assigned_to),
      now,
    ),
    overdue: sortQueue(
      open.filter((c) => isOverdue(c, now)),
      now,
    ),
    highPriority: sortQueue(
      open.filter((c) => c.priority === "high" || c.priority === "urgent" || c.escalation_level > 0),
      now,
    ),
    awaitingDocs: sortQueue(
      open.filter((c) => c.awaiting_external_docs),
      now,
    ),
    needsDecision: sortQueue(
      open.filter((c) => c.status === "awaiting_review"),
      now,
    ),
  };
}

export type AgentState = "idle" | "queued" | "running" | "completed" | "failed" | "needs_retry";

export interface RunLite {
  agent: string;
  investigation_id: string;
  status: string;
  created_at: string;
}

/**
 * Operational state for one agent. "Needs retry" means the latest run for at least one
 * investigation failed and nothing newer replaced it.
 */
export function agentState(runs: RunLite[], agent: string): AgentState {
  const mine = runs.filter((r) => r.agent === agent);
  if (!mine.length) return "idle";
  if (mine.some((r) => r.status === "running")) return "running";
  if (mine.some((r) => r.status === "queued")) return "queued";
  const latestPerCase = new Map<string, RunLite>();
  for (const r of mine) {
    const prev = latestPerCase.get(r.investigation_id);
    if (!prev || prev.created_at < r.created_at) latestPerCase.set(r.investigation_id, r);
  }
  const latest = [...latestPerCase.values()];
  if (latest.some((r) => r.status === "failed" || r.status === "needs_retry")) return "needs_retry";
  const newest = mine.reduce((a, b) => (a.created_at > b.created_at ? a : b));
  return newest.status === "failed" ? "failed" : "completed";
}
