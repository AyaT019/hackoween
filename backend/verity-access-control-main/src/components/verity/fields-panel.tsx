import { useState } from "react";
import { AlertTriangle, Check, History, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { FIELD_KEYS, FIELD_LABEL, fieldGroup } from "@/lib/fields";
import { normalizeId, normalizeText, toDate, toNumber } from "@/lib/verification/engine";
import type { CaseData } from "@/lib/queries";
import { logAudit, type SessionInfo } from "@/lib/session";
import { confirmField, correctField } from "./actions";
import { ReasonDialog } from "./reason-dialog";
import { fmtDateTime } from "./status";
import { cn } from "@/lib/utils";

const GROUPS = [
  {
    id: "borrower",
    label: "Borrower",
    keys: ["full_name", "id_number", "date_of_birth", "occupation", "employer_name"],
  },
  { id: "bank", label: "Bank", keys: ["loan_reference", "installment_count"] },
  { id: "insurance", label: "Insurance", keys: ["policy_number"] },
  {
    id: "financial",
    label: "Financial",
    keys: [
      "monthly_income",
      "annual_salary",
      "loan_amount",
      "loan_duration_months",
      "monthly_installment",
      "insured_amount",
      "premium_amount",
    ],
  },
  {
    id: "dates",
    label: "Dates",
    keys: ["loan_start_date", "loan_end_date", "coverage_start", "coverage_end"],
  },
];

function declaredFor(d: CaseData, key: string): string | null {
  const m: Record<string, unknown> = {
    full_name: d.borrower?.full_name,
    id_number: d.borrower?.id_number,
    date_of_birth: d.borrower?.date_of_birth,
    occupation: d.insurance?.occupation,
    employer_name: d.loan?.employer_name,
    loan_reference: d.loan?.loan_reference,
    policy_number: d.insurance?.policy_number,
    monthly_income: d.loan?.declared_income,
    loan_amount: d.loan?.amount,
    loan_duration_months: d.loan?.duration_months,
    insured_amount: d.insurance?.insured_amount,
    premium_amount: d.insurance?.premium_amount,
    loan_start_date: d.loan?.start_date,
    loan_end_date: d.loan?.end_date,
    coverage_start: d.insurance?.coverage_start,
    coverage_end: d.insurance?.coverage_end,
  };
  const v = m[key];
  return v === null || v === undefined ? null : String(v);
}
const norm = (key: string, v: string) => {
  if (key.includes("date") || key.startsWith("coverage")) return String(toDate(v)?.getTime() ?? v);
  if (["id_number", "loan_reference", "policy_number"].includes(key)) return normalizeId(v);
  const n = toNumber(v);
  if (n !== null && /amount|income|salary|installment|duration|count/.test(key))
    return n.toFixed(2);
  return normalizeText(v);
};

export function FieldsPanel({
  data,
  session,
  onChanged,
  onEvidence,
  locked,
}: {
  data: CaseData;
  session: SessionInfo;
  onChanged: () => void;
  onEvidence: (docId: string, page?: number | null) => void;
  locked: boolean;
}) {
  const docName = new Map(data.documents.map((d) => [d.id, d.file_name]));
  const name = (id: string) => data.profiles.find((p) => p.id === id)?.full_name ?? "reviewer";
  const [adding, setAdding] = useState({ key: "full_name", doc: "", value: "" });

  async function addManual() {
    if (!adding.value || !adding.doc)
      return void toast.error("Choose a document and enter a value.");
    const doc = data.documents.find((d) => d.id === adding.doc);
    const r = await supabase.from("extracted_fields").insert({
      investigation_id: data.inv!.id,
      document_id: adding.doc,
      field_key: adding.key,
      field_group: fieldGroup(adding.key),
      value: adding.value,
      original_value: adding.value,
      source: "manual",
      verification_status: "confirmed",
      is_medical: doc?.is_medical ?? false,
      history: [
        {
          at: new Date().toISOString(),
          by: session.userId,
          action: "manual_entry",
          value: adding.value,
        },
      ] as never,
    });
    if (r.error) return void toast.error(r.error.message);
    await logAudit(data.inv!.id, session.userId, "field.manual_entry", {
      field: adding.key,
      document_id: adding.doc,
      value: adding.value,
    });
    setAdding((a) => ({ ...a, value: "" }));
    onChanged();
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b p-3">
        <h2 className="text-sm font-semibold">Extracted information</h2>
        <p className="text-xs text-muted-foreground">
          Centralized values from every document, compared with declared case data
        </p>
      </div>
      <Tabs defaultValue="borrower" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-3 mt-3 w-fit">
          {GROUPS.map((g) => (
            <TabsTrigger key={g.id} value={g.id}>
              {g.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {GROUPS.map((g) => (
          <TabsContent
            key={g.id}
            value={g.id}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3"
          >
            {g.keys.map((key) => {
              const declared = declaredFor(data, key);
              const vals = data.fields.filter((f) => f.field_key === key);
              const distinct = new Set([
                ...(declared ? [norm(key, declared)] : []),
                ...vals.filter((v) => v.value).map((v) => norm(key, v.value!)),
              ]);
              const conflict = distinct.size > 1;
              const missing = !declared && !vals.length;
              return (
                <div
                  key={key}
                  className={cn("rounded-md border bg-card", conflict && "border-destructive/50")}
                >
                  <div className="flex items-center justify-between border-b px-3 py-1.5">
                    <span className="text-sm font-medium">{FIELD_LABEL(key)}</span>
                    <span className="flex gap-1">
                      {conflict && (
                        <span className="inline-flex items-center gap-1 rounded bg-danger-soft px-1.5 py-0.5 text-[11px] font-medium text-destructive">
                          <AlertTriangle className="h-3 w-3" />
                          Conflicting values
                        </span>
                      )}
                      {missing && (
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          Missing
                        </span>
                      )}
                    </span>
                  </div>
                  <table className="w-full text-sm">
                    <tbody>
                      {declared && (
                        <tr className="border-b last:border-0">
                          <td className="w-2/5 px-3 py-1.5 text-xs text-muted-foreground">
                            Declared in case
                          </td>
                          <td className="px-3 py-1.5 font-mono text-xs">{declared}</td>
                          <td />
                        </tr>
                      )}
                      {vals.map((v) => {
                        const low = v.confidence !== null && Number(v.confidence) < 0.75;
                        const hist = Array.isArray(v.history)
                          ? (v.history as {
                              at: string;
                              by: string;
                              from?: string;
                              to?: string;
                              reason?: string;
                              action?: string;
                            }[])
                          : [];
                        return (
                          <tr
                            key={v.id}
                            className={cn("border-b last:border-0", low && "bg-warning-soft")}
                          >
                            <td className="w-2/5 px-3 py-1.5 text-xs">
                              <button
                                className="truncate text-left text-primary hover:underline"
                                onClick={() => v.document_id && onEvidence(v.document_id, v.page)}
                              >
                                {v.document_id ? docName.get(v.document_id) : "—"}
                              </button>
                              <div className="text-muted-foreground">
                                p.{v.page ?? "?"} · {v.source}
                                {v.confidence !== null &&
                                  ` · ${Math.round(Number(v.confidence) * 100)}%`}
                                {low && " · low confidence"}
                              </div>
                            </td>
                            <td className="px-3 py-1.5 font-mono text-xs">
                              {v.value ?? "—"}
                              {v.verification_status === "corrected" && (
                                <div className="font-sans text-[11px] text-primary">
                                  Corrected · original: {v.original_value}
                                </div>
                              )}
                              {v.verification_status === "confirmed" && (
                                <div className="font-sans text-[11px] text-success">Confirmed</div>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-2 py-1 text-right">
                              {hist.length > 0 && (
                                <Popover>
                                  <PopoverTrigger asChild>
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      aria-label="Correction history"
                                    >
                                      <History className="h-3.5 w-3.5" />
                                    </Button>
                                  </PopoverTrigger>
                                  <PopoverContent className="w-72 text-xs">
                                    <div className="mb-1 font-medium">History</div>
                                    {hist.map((h, i) => (
                                      <div key={i} className="border-t py-1">
                                        {fmtDateTime(h.at)} · {name(h.by)}
                                        <br />
                                        {h.action ?? `"${h.from}" → "${h.to}"`}
                                        {h.reason && ` — ${h.reason}`}
                                      </div>
                                    ))}
                                  </PopoverContent>
                                </Popover>
                              )}
                              {!locked && v.verification_status === "unverified" && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  aria-label="Confirm value"
                                  onClick={async () => {
                                    await confirmField(v, session.userId);
                                    onChanged();
                                  }}
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {!locked && (
                                <ReasonDialog
                                  title={`Correct ${FIELD_LABEL(key)}`}
                                  withValue
                                  initialValue={v.value ?? ""}
                                  trigger={
                                    <Button
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7"
                                      aria-label="Correct value"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                  }
                                  onSubmit={async (reason, value) => {
                                    try {
                                      await correctField(v, value, reason, session.userId);
                                      onChanged();
                                    } catch (e) {
                                      toast.error(e instanceof Error ? e.message : "Failed");
                                    }
                                  }}
                                />
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </TabsContent>
        ))}
      </Tabs>
      {!locked && (
        <div className="flex flex-wrap items-center gap-2 border-t p-3">
          <span className="text-xs font-medium">Manual entry</span>
          <Select value={adding.key} onValueChange={(key) => setAdding((a) => ({ ...a, key }))}>
            <SelectTrigger className="h-8 w-40 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FIELD_KEYS.map((k) => (
                <SelectItem key={k} value={k}>
                  {FIELD_LABEL(k)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={adding.doc} onValueChange={(doc) => setAdding((a) => ({ ...a, doc }))}>
            <SelectTrigger className="h-8 w-44 text-xs">
              <SelectValue placeholder="Source document" />
            </SelectTrigger>
            <SelectContent>
              {data.documents.map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.file_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            className="h-8 w-36 text-xs"
            placeholder="Value"
            value={adding.value}
            onChange={(e) => setAdding((a) => ({ ...a, value: e.target.value }))}
          />
          <Button size="sm" variant="outline" className="h-8" onClick={addManual}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add
          </Button>
        </div>
      )}
    </div>
  );
}
