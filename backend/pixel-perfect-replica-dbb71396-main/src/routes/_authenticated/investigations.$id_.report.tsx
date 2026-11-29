import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge, fmtDate, fmtDateTime, fmtMoney } from "@/components/verity/status";
import { caseKey, loadInvestigation, type CaseData } from "@/lib/queries";
import { DOC_TYPE_LABEL, FIELD_LABEL } from "@/lib/fields";
import { logAudit } from "@/lib/session";
import { PolicyCitations } from "@/components/verity/policy-citations";

const auth = getRouteApi("/_authenticated");
export const Route = createFileRoute("/_authenticated/investigations/$id_/report")({
  head: () => ({
    meta: [
      { title: "Investigation report — Verity" },
      { name: "description", content: "Printable investigation report." },
      { property: "og:title", content: "Investigation report — Verity" },
      { property: "og:description", content: "Printable investigation report." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Report,
});

type Ev = {
  source?: string;
  file_name?: string;
  field?: string;
  value?: string | null;
  page?: number | null;
  detail?: string;
};
const evText = (e: unknown) =>
  ((Array.isArray(e) ? e : []) as Ev[])
    .map(
      (x) =>
        `${x.file_name ?? x.source ?? ""}${x.page ? ` p.${x.page}` : ""}${x.field ? ` ${x.field}=` : ""}${x.value ?? ""}${x.detail ? ` ${x.detail}` : ""}`,
    )
    .join("; ");

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid-page space-y-2">
      <h2 className="border-b pb-1 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}
function FindingTable({ rows, data }: { rows: CaseData["findings"]; data: CaseData }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">None.</p>;
  return (
    <table className="w-full border text-xs">
      <thead className="bg-muted">
        <tr>
          <th className="p-1.5 text-left">Finding</th>
          <th className="p-1.5 text-left">Severity</th>
          <th className="p-1.5 text-left">Status</th>
          <th className="p-1.5 text-left">Evidence</th>
          <th className="p-1.5 text-left">Requirement / action</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((f) => {
          const res = data.resolutions.filter((r) => r.finding_id === f.id);
          return (
            <tr key={f.id} className="border-t align-top">
              <td className="p-1.5">
                <div className="font-medium">{f.title}</div>
                <div className="whitespace-pre-line text-muted-foreground">{f.description}</div>
                {f.uncertainty && (
                  <div className="italic text-muted-foreground">Uncertainty: {f.uncertainty}</div>
                )}
                <PolicyCitations citations={f.policy_citations} />
                {res.map((r) => (
                  <div key={r.id} className="mt-1">
                    ↳ {r.action} by{" "}
                    {data.profiles.find((p) => p.id === r.user_id)?.full_name ?? "reviewer"} on{" "}
                    {fmtDateTime(r.created_at)}: {r.reason}
                  </div>
                ))}
              </td>
              <td className="p-1.5">
                {f.severity}
                {f.compliance_result ? ` / ${f.compliance_result}` : ""}
              </td>
              <td className="p-1.5">{f.status}</td>
              <td className="p-1.5">{evText(f.evidence)}</td>
              <td className="p-1.5">
                {f.requirement}
                {f.recommended_action && (
                  <div className="text-muted-foreground">{f.recommended_action}</div>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Report() {
  const { id } = Route.useParams();
  const { session } = auth.useRouteContext();
  const q = useQuery({ queryKey: caseKey(id), queryFn: () => loadInvestigation(id) });
  const logged = useRef(false);
  useEffect(() => {
    if (q.data?.inv && !logged.current) {
      logged.current = true;
      logAudit(id, session.userId, "report.generated", {});
    }
  }, [q.data, id, session.userId]);
  const d = q.data;
  if (!d?.inv)
    return (
      <p className="p-6 text-sm text-muted-foreground">{q.isLoading ? "Loading…" : "Not found."}</p>
    );
  const cur = d.findings.filter((f) => !f.superseded);
  const by = (s: string[]) => cur.filter((f) => s.includes(f.source));
  const docName = new Map(d.documents.map((x) => [x.id, x.file_name]));
  const curRun = d.checks[0]?.run_id ?? cur.find(f => f.run_id)?.run_id;
  const expl = d.explanations.filter((e) =>
    d.runs.some((r) => r.id === e.agent_run_id && r.run_id === curRun),
  );
  const outstanding = cur.filter(
    (f) => f.status === "open" || f.status === "escalated" || f.status === "confirmed",
  );
  return (
    <div className="mx-auto max-w-5xl space-y-6 bg-card p-8 print:p-0">
      <div className="no-print flex justify-between">
        <Button variant="outline" asChild>
          <Link to="/investigations/$id" params={{ id }}>
            <ArrowLeft className="mr-1 h-4 w-4" />
            Workspace
          </Link>
        </Button>
        <Button onClick={() => window.print()}>
          <Printer className="mr-1 h-4 w-4" />
          Print / Save as PDF
        </Button>
      </div>
      <header className="space-y-1 border-b pb-4">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          Verity investigation report{d.inv.is_demo && " · fictional demonstration case"}
        </p>
        <h1 className="font-mono text-2xl font-semibold">{d.inv.reference}</h1>
        <p className="text-sm">
          Final status: <StatusBadge value={d.inv.status} />{" "}
          {d.inv.final_resolution && `— ${d.inv.final_resolution}`}
        </p>
        <p className="text-xs text-muted-foreground">
          Generated {fmtDateTime(new Date().toISOString())} by {session.name} · last analysis{" "}
          {fmtDateTime(d.inv.last_analysis_at)}. Findings are indicators for human review, not
          determinations of fraud.
        </p>
      </header>
      <Section title="Case information">
        <div className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <h3 className="font-medium">Borrower</h3>
            <p>{d.borrower?.full_name}</p>
            <p className="text-muted-foreground">
              ID {d.borrower?.id_number} · born {fmtDate(d.borrower?.date_of_birth)} · ref{" "}
              {d.borrower?.borrower_reference ?? "—"}
            </p>
          </div>
          <div>
            <h3 className="font-medium">Bank / loan</h3>
            <p>
              {d.loan?.bank_name} · {d.loan?.loan_reference}
            </p>
            <p className="text-muted-foreground">
              {fmtMoney(d.loan?.amount, d.loan?.currency ?? "EUR")} over {d.loan?.duration_months}{" "}
              months ({fmtDate(d.loan?.start_date)} → {fmtDate(d.loan?.end_date)}); income{" "}
              {fmtMoney(d.loan?.declared_income)}; employer {d.loan?.employer_name}
            </p>
          </div>
          <div>
            <h3 className="font-medium">Insurance</h3>
            <p>
              {d.insurance?.provider} · {d.insurance?.policy_number}
            </p>
            <p className="text-muted-foreground">
              {d.insurance?.product}; insured {fmtMoney(d.insurance?.insured_amount)}; premium{" "}
              {fmtMoney(d.insurance?.premium_amount)}; {fmtDate(d.insurance?.coverage_start)} →{" "}
              {fmtDate(d.insurance?.coverage_end)}; {d.insurance?.occupation}
            </p>
          </div>
        </div>
      </Section>
      <Section title="Document inventory">
        <table className="w-full border text-xs">
          <thead className="bg-muted">
            <tr>
              <th className="p-1.5 text-left">File</th>
              <th className="p-1.5 text-left">Side</th>
              <th className="p-1.5 text-left">Classification</th>
              <th className="p-1.5 text-left">Status</th>
              <th className="p-1.5 text-left">Mode</th>
            </tr>
          </thead>
          <tbody>
            {d.documents.map((x) => (
              <tr key={x.id} className="border-t">
                <td className="p-1.5">
                  {x.file_name}
                  {x.replaced_by && " (replaced)"}
                </td>
                <td className="p-1.5">{x.side}</td>
                <td className="p-1.5">{DOC_TYPE_LABEL[x.classified_type ?? "other"]}</td>
                <td className="p-1.5">{x.status}</td>
                <td className="p-1.5">{x.processing_mode}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Extracted information">
        <table className="w-full border text-xs">
          <thead className="bg-muted">
            <tr>
              <th className="p-1.5 text-left">Field</th>
              <th className="p-1.5 text-left">Value</th>
              <th className="p-1.5 text-left">Source</th>
              <th className="p-1.5 text-left">Status</th>
            </tr>
          </thead>
          <tbody>
            {d.fields.map((f) => (
              <tr key={f.id} className="border-t">
                <td className="p-1.5">{FIELD_LABEL(f.field_key)}</td>
                <td className="p-1.5 font-mono">
                  {f.value}
                  {f.verification_status === "corrected" && ` (original: ${f.original_value})`}
                </td>
                <td className="p-1.5">
                  {f.document_id ? docName.get(f.document_id) : "—"} p.{f.page ?? "?"} · {f.source}
                </td>
                <td className="p-1.5">{f.verification_status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
      <Section title="Bank verification results">
        <ul className="text-xs">
          {d.checks
            .filter((c) => c.service === "bank")
            .map((c) => (
              <li key={c.id} className="border-b py-1">
                <StatusBadge value={c.result} /> <span className="font-medium">{c.title}</span> —{" "}
                {c.explanation}
              </li>
            ))}
        </ul>
      </Section>
      <Section title="Insurance compliance results">
        <ul className="text-xs">
          {d.checks
            .filter((c) => c.service === "insurance")
            .map((c) => (
              <li key={c.id} className="border-b py-1">
                <StatusBadge value={c.result} /> <span className="font-medium">{c.title}</span> —{" "}
                {c.explanation} <span className="text-muted-foreground">({c.requirement})</span>
              </li>
            ))}
        </ul>
      </Section>
      <Section title="Cross-party discrepancies">
        <FindingTable rows={by(["cross"])} data={d} />
      </Section>
      <Section title="Bank and insurance rule findings">
        <FindingTable rows={by(["bank", "insurance"])} data={d} />
      </Section>
      <Section title="Fraud Detection Agent findings">
        <FindingTable rows={by(["fraud_agent"])} data={d} />
      </Section>
      <Section title="Compliance Agent findings">
        <FindingTable rows={by(["compliance_agent"])} data={d} />
      </Section>
      <Section title="Evidence & Explanation Agent summaries">
        {expl.length ? (
          expl.map((e) => (
            <div key={e.id} className="border-b py-2 text-xs">
              <p className="font-medium">{d.findings.find((f) => f.id === e.finding_id)?.title}</p>
              <p>{e.explanation}</p>
              <PolicyCitations citations={e.policy_citations} />
              <p className="text-muted-foreground">Reasoning: {e.reasoning}</p>
              <p className="italic text-muted-foreground">Limitations: {e.limitations}</p>
              <p>Next: {e.next_action}</p>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">None.</p>
        )}
        <p className="text-xs text-muted-foreground">
          Agent runs:{" "}
          {d.runs
            .filter((r) => r.run_id === curRun)
            .map((r) => `${r.agent} ${r.status}${r.error ? ` (${r.error})` : ""}`)
            .join(" · ") || "none"}
        </p>
      </Section>
      <Section title="Human review notes">
        {d.notes.length ? (
          <ul className="text-xs">
            {d.notes.map((n) => (
              <li key={n.id} className="border-b py-1">
                [{n.kind}] {fmtDateTime(n.created_at)} — {n.body}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">None.</p>
        )}
      </Section>
      <Section title="Resolutions">
        {d.resolutions.length ? (
          <ul className="text-xs">
            {d.resolutions.map((r) => (
              <li key={r.id} className="border-b py-1">
                {fmtDateTime(r.created_at)} · {r.action} ·{" "}
                {d.findings.find((f) => f.id === r.finding_id)?.title}: {r.reason} (
                {d.profiles.find((p) => p.id === r.user_id)?.full_name})
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">None.</p>
        )}
      </Section>
      <Section title="Outstanding concerns">
        <FindingTable rows={outstanding} data={d} />
      </Section>
    </div>
  );
}
