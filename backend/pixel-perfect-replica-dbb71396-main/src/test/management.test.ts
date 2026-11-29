import { describe, expect, it } from "vitest";
import { agentState, isOverdue, sortQueue, supervisorBuckets } from "@/lib/management";

const now = new Date("2026-06-10T12:00:00Z");
const base = {
  status: "pending",
  priority: "normal",
  due_at: "2026-06-15T00:00:00Z",
  assigned_to: "u1",
  awaiting_external_docs: false,
  escalation_level: 0,
};

describe("SLA", () => {
  it("is overdue once the deadline passes", () => {
    expect(isOverdue({ status: "pending", due_at: "2026-06-09T00:00:00Z" }, now)).toBe(true);
  });
  it("completed cases are never overdue", () => {
    expect(isOverdue({ status: "completed", due_at: "2026-06-01T00:00:00Z" }, now)).toBe(false);
  });
  it("orders overdue first, then by priority", () => {
    const list = sortQueue(
      [
        { ...base, id: "low", priority: "low" },
        { ...base, id: "urgent", priority: "urgent" },
        { ...base, id: "late", due_at: "2026-06-01T00:00:00Z" },
      ],
      now,
    );
    expect(list.map((c) => c.id)).toEqual(["late", "urgent", "low"]);
  });
  it("buckets unassigned, escalated, awaiting docs and decision cases", () => {
    const b = supervisorBuckets(
      [
        { ...base, id: "a", assigned_to: null },
        { ...base, id: "b", escalation_level: 1 },
        { ...base, id: "c", awaiting_external_docs: true },
        { ...base, id: "d", status: "awaiting_review" },
        { ...base, id: "e", status: "completed", assigned_to: null },
      ],
      now,
    );
    expect(b.unassigned.map((c) => c.id)).toEqual(["a"]);
    expect(b.highPriority.map((c) => c.id)).toEqual(["b"]);
    expect(b.awaitingDocs.map((c) => c.id)).toEqual(["c"]);
    expect(b.needsDecision.map((c) => c.id)).toEqual(["d"]);
  });
});

describe("agent state", () => {
  const r = (investigation_id: string, status: string, created_at: string) => ({
    agent: "fraud",
    investigation_id,
    status,
    created_at,
  });
  it("is idle with no runs", () => expect(agentState([], "fraud")).toBe("idle"));
  it("needs retry when a case's latest run failed", () => {
    expect(agentState([r("x", "completed", "2026-01-01"), r("y", "failed", "2026-01-02")], "fraud")).toBe(
      "needs_retry",
    );
  });
  it("a newer success clears the failure", () => {
    expect(agentState([r("x", "failed", "2026-01-01"), r("x", "completed", "2026-01-02")], "fraud")).toBe(
      "completed",
    );
  });
  it("running wins", () => {
    expect(agentState([r("x", "running", "2026-01-01")], "fraud")).toBe("running");
  });
});
