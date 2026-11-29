import { PolicyCitations } from "@/components/verity/policy-citations";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { CaseData } from "@/lib/queries";
import type { SessionInfo } from "@/lib/session";
import { resolveFinding, type ResolutionAction } from "./actions";
import { ReasonDialog } from "./reason-dialog";
import { StatusBadge, fmtDateTime } from "./status";

type Finding = CaseData["findings"][number];
type Check = CaseData["checks"][number];
type Ev = {
  source?: string;
  file_name?: string;
  document_id?: string | null;
  field?: string;
  value?: string | null;
  page?: number | null;
  detail?: string;
};

export function EvidenceList({
  evidence,
  documents,
  onEvidence,
}: {
  evidence: unknown;
  documents: CaseData["documents"];
  onEvidence: (id: string, page?: number | null) => void;
}) {
  const list = (Array.isArray(evidence) ? evidence : []) as Ev[];
  if (!list.length) return null;
  return (
    <ul className="space-y-0.5 text-xs">
      {list.map((e, i) => {
        const docId =
          e.document_id ?? documents.find((d) => d.file_name === (e.file_name ?? e.source))?.id;
        const label = e.file_name ?? e.source ?? "source";
        return (
          <li key={i} className="flex gap-1">
            <span className="text-muted-foreground">•</span>
            {docId ? (
              <button
                className="text-primary hover:underline"
                onClick={() => onEvidence(docId, e.page)}
              >
                {label}
                {e.page ? ` p.${e.page}` : ""}
              </button>
            ) : (
              <span className="font-medium">{label}</span>
            )}
            <span className="text-muted-foreground">
              {e.field ? `${e.field.replace(/_/g, " ")}: ` : ""}
              <span className="font-mono text-foreground">{e.value ?? ""}</span>
              {e.detail ? ` ${e.detail}` : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const ACTIONS: { action: ResolutionAction; label: string }[] = [
  { action: "explained", label: "Mark explained" },
  { action: "escalated", label: "Escalate" },
  { action: "resolved", label: "Resolve" },
  { action: "confirmed", label: "Confirm concern" },
];

function FindingCard({
  f,
  data,
  session,
  onChanged,
  onEvidence,
  locked,
}: {
  f: Finding;
  data: CaseData;
  session: SessionInfo;
  onChanged: () => void;
  onEvidence: (id: string, page?: number | null) => void;
  locked: boolean;
}) {
  const res = data.resolutions.filter((r) => r.finding_id === f.id);
  const expl = data.explanations.filter((e) => e.finding_id === f.id);
  const name = (id: string) => data.profiles.find((p) => p.id === id)?.full_name ?? "reviewer";
  const conflicts = (Array.isArray(f.conflicting_values) ? f.conflicting_values : []) as {
    source: string;
    value: string;
  }[];
  const act = async (a: ResolutionAction, reason: string) => {
    try {
      await resolveFinding(f, a, reason, session.userId);
      onChanged();
      toast.success("Recorded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed");
    }
  };
  return (
    <div id={`finding-${f.id}`} className="space-y-2 rounded-md border bg-card p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium leading-snug">{f.title}</span>
        <span className="flex shrink-0 gap-1">
          {f.compliance_result && <StatusBadge value={f.compliance_result} />}
          <StatusBadge value={f.severity} />
          <StatusBadge value={f.status} />
        </span>
      </div>
      {f.description && (
        <p className="whitespace-pre-line text-xs text-muted-foreground">{f.description}</p>
      )}
      {conflicts.length > 0 && (
        <div className="text-xs">
          <span className="font-medium">Conflicting values: </span>
          {conflicts.map((c, i) => (
            <span key={i} className="mr-2">
              <span className="text-muted-foreground">{c.source}</span>{" "}
              <span className="font-mono">{c.value}</span>
            </span>
          ))}
        </div>
      )}
      <EvidenceList evidence={f.evidence} documents={data.documents} onEvidence={onEvidence} />
      {f.requirement && (
        <p className="text-xs">
          <span className="font-medium">Requirement: </span>
          {f.requirement}
        </p>
      )}
      {f.recommended_action && (
        <p className="text-xs">
          <span className="font-medium">Recommended action: </span>
          {f.recommended_action}
        </p>
      )}
      {f.uncertainty && (
        <p className="text-xs italic text-muted-foreground">Uncertainty: {f.uncertainty}</p>
      )}
      <PolicyCitations citations={f.policy_citations} />
      {expl.length > 0 && (
        <p className="text-xs">
          <a href={`#expl-${expl[0]!.id}`} className="text-primary hover:underline">
            See Agent 3 explanation
          </a>
        </p>
      )}
      {res.length > 0 && (
        <div className="rounded bg-muted p-2 text-xs">
          {res.map((r) => (
            <div key={r.id}>
              <StatusBadge value={r.action} /> {name(r.user_id)} · {fmtDateTime(r.created_at)} —{" "}
              {r.reason}
            </div>
          ))}
        </div>
      )}
      {!locked && (
        <div className="flex flex-wrap gap-1">
          {(f.status === "open" ? ACTIONS : [{ action: "reopened" as const, label: "Reopen" }]).map(
            (a) => (
              <ReasonDialog
                key={a.action}
                title={`${a.label}: ${f.title}`}
                confirmLabel={a.label}
                trigger={
                  <Button
                    size="sm"
                    variant={a.action === "escalated" ? "destructive" : "outline"}
                    className="h-7 text-xs"
                  >
                    {a.label}
                  </Button>
                }
                onSubmit={(reason) => act(a.action, reason)}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}

function ChecksList({
  checks,
  findings,
  ...p
}: {
  checks: Check[];
  findings: Finding[];
  data: CaseData;
  session: SessionInfo;
  onChanged: () => void;
  onEvidence: (id: string, page?: number | null) => void;
  locked: boolean;
}) {
  if (!checks.length) return <p className="text-xs text-muted-foreground">Not run yet.</p>;
  const order = { fail: 0, warning: 1, insufficient: 2, pass: 3, not_applicable: 4 } as Record<
    string,
    number
  >;
  const sorted = [...checks].sort((a, b) => (order[a.result] ?? 9) - (order[b.result] ?? 9));
  const passed = sorted.filter((c) => c.result === "pass").length;
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {passed}/{checks.length} checks passed
      </p>
      {sorted.map((c) => {
        const f = findings.find((x) => x.check_id === c.id);
        if (f) return <FindingCard key={c.id} f={f} {...p} />;
        return (
          <Collapsible key={c.id} className="rounded-md border bg-card">
            <CollapsibleTrigger className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs">
              <StatusBadge value={c.result} />
              <span className="flex-1">{c.title}</span>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-1 border-t px-3 py-2 text-xs">
              <p>{c.explanation}</p>
              <p className="text-muted-foreground">Expected: {c.expected}</p>
              {c.requirement && (
                <p className="text-muted-foreground">Requirement: {c.requirement}</p>
              )}
              <EvidenceList
                evidence={c.evidence}
                documents={p.data.documents}
                onEvidence={p.onEvidence}
              />
            </CollapsibleContent>
          </Collapsible>
        );
      })}
    </div>
  );
}

function AgentStatus({
  data,
  agent,
}: {
  data: CaseData;
  agent: "fraud" | "compliance" | "explanation";
}) {
  const run = data.runs.find((r) => r.agent === agent);
  if (!run) return <p className="text-xs text-muted-foreground">Agent has not run yet.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <StatusBadge value={run.status} />
      <span>{fmtDateTime(run.finished_at ?? run.started_at)}</span>
      <span>· {run.model}</span>
      {run.error && (
        <span className="w-full rounded bg-danger-soft p-1.5 text-destructive">
          Failed: {run.error}. This task is not complete.
        </span>
      )}
      {run.status === "completed" &&
        typeof (run.output as { summary?: string; overall_summary?: string })?.summary ===
          "string" && (
          <span className="w-full text-foreground">
            {(run.output as { summary: string }).summary}
          </span>
        )}
      {run.status === "completed" &&
        typeof (run.output as { overall_summary?: string })?.overall_summary === "string" && (
          <span className="w-full text-foreground">
            {(run.output as { overall_summary: string }).overall_summary}
          </span>
        )}
    </div>
  );
}

export function FindingsPanel(p: {
  data: CaseData;
  session: SessionInfo;
  onChanged: () => void;
  onEvidence: (id: string, page?: number | null) => void;
  locked: boolean;
}) {
  const { data } = p;
  const current = data.findings.filter((f) => !f.superseded);
  const curRun = data.runs[0]?.run_id;
  const expl = data.explanations.filter((e) =>
    data.runs.some((r) => r.id === e.agent_run_id && r.run_id === curRun),
  );
  const fraud = current.filter((f) => f.source === "fraud_agent");
  const comp = current.filter((f) => f.source === "compliance_agent");
  const manual = current.filter((f) => f.source === "manual");
  const count = (l: Finding[]) => l.filter((f) => f.status === "open").length;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b p-3">
        <h2 className="text-sm font-semibold">Investigation findings</h2>
        <p className="text-xs text-muted-foreground">
          Rule checks and AI agent output. Indicators are not proof of fraud.
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <Accordion type="multiple" defaultValue={["bank", "insurance", "fraud", "explain"]}>
          <AccordionItem value="bank">
            <AccordionTrigger className="text-sm">
              1. Bank verification{" "}
              <span className="ml-auto mr-2 text-xs font-normal text-muted-foreground">
                {count(current.filter((f) => f.source === "bank" || f.source === "cross"))} open
              </span>
            </AccordionTrigger>
            <AccordionContent className="space-y-3">
              <ChecksList
                checks={data.checks.filter((c) => c.service === "bank")}
                findings={current}
                {...p}
              />
              <h4 className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Cross-party reconciliation
              </h4>
              <ChecksList
                checks={data.checks.filter((c) => c.service === "cross")}
                findings={current}
                {...p}
              />
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="insurance">
            <AccordionTrigger className="text-sm">
              2. Insurance compliance{" "}
              <span className="ml-auto mr-2 text-xs font-normal text-muted-foreground">
                {count(
                  current.filter(
                    (f) => f.source === "insurance" || f.source === "compliance_agent",
                  ),
                )}{" "}
                open
              </span>
            </AccordionTrigger>
            <AccordionContent className="space-y-3">
              <ChecksList
                checks={data.checks.filter((c) => c.service === "insurance")}
                findings={current}
                {...p}
              />
              <h4 className="pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Compliance Agent (Agent 2)
              </h4>
              <AgentStatus data={data} agent="compliance" />
              {comp.map((f) => (
                <FindingCard key={f.id} f={f} {...p} />
              ))}
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="fraud">
            <AccordionTrigger className="text-sm">
              3. Fraud detection — Agent 1{" "}
              <span className="ml-auto mr-2 text-xs font-normal text-muted-foreground">
                {count(fraud)} open
              </span>
            </AccordionTrigger>
            <AccordionContent className="space-y-3">
              <AgentStatus data={data} agent="fraud" />
              {fraud.map((f) => (
                <FindingCard key={f.id} f={f} {...p} />
              ))}
              {data.runs.some(
                (r) => r.agent === "fraud" && r.status === "completed" && r.run_id === curRun,
              ) &&
                !fraud.length && (
                  <p className="text-xs text-muted-foreground">
                    No suspicious indicators reported.
                  </p>
                )}
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="explain">
            <AccordionTrigger className="text-sm">
              4. Evidence & explanations — Agent 3
            </AccordionTrigger>
            <AccordionContent className="space-y-3">
              <AgentStatus data={data} agent="explanation" />
              {expl.map((e) => {
                const f = data.findings.find((x) => x.id === e.finding_id);
                const docs = (Array.isArray(e.documents) ? e.documents : []) as {
                  file_name: string;
                  page: number | null;
                }[];
                return (
                  <div
                    key={e.id}
                    id={`expl-${e.id}`}
                    className="space-y-1.5 rounded-md border bg-card p-3 text-xs"
                  >
                    <a
                      href={`#finding-${e.finding_id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      {f?.title ?? "Finding"}
                    </a>
                    <p>
                      <span className="font-medium">What was detected: </span>
                      {e.what_detected}
                    </p>
                    <p>{e.explanation}</p>
                    <PolicyCitations citations={e.policy_citations} />
                    {e.conflicting_values && (
                      <p>
                        <span className="font-medium">Conflicting values: </span>
                        {e.conflicting_values}
                      </p>
                    )}
                    {e.rule && (
                      <p>
                        <span className="font-medium">Rule applied: </span>
                        {e.rule}
                      </p>
                    )}
                    {docs.length > 0 && (
                      <p>
                        <span className="font-medium">Documents: </span>
                        {docs.map((d, i) => {
                          const id = data.documents.find((x) => x.file_name === d.file_name)?.id;
                          return id ? (
                            <button
                              key={i}
                              className="mr-2 text-primary hover:underline"
                              onClick={() => p.onEvidence(id, d.page)}
                            >
                              {d.file_name}
                              {d.page ? ` p.${d.page}` : ""}
                            </button>
                          ) : (
                            <span key={i} className="mr-2">
                              {d.file_name}
                            </span>
                          );
                        })}
                      </p>
                    )}
                    <p>
                      <span className="font-medium">Reasoning: </span>
                      {e.reasoning}
                    </p>
                    <p className="italic text-muted-foreground">Limitations: {e.limitations}</p>
                    <p>
                      <span className="font-medium">Next action: </span>
                      {e.next_action}
                    </p>
                  </div>
                );
              })}
            </AccordionContent>
          </AccordionItem>
          {manual.length > 0 && (
            <AccordionItem value="manual">
              <AccordionTrigger className="text-sm">Reviewer-added findings</AccordionTrigger>
              <AccordionContent className="space-y-3">
                {manual.map((f) => (
                  <FindingCard key={f.id} f={f} {...p} />
                ))}
              </AccordionContent>
            </AccordionItem>
          )}
        </Accordion>
      </div>
    </div>
  );
}
