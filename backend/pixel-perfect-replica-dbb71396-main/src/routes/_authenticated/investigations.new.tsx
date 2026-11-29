import { createFileRoute, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Check, FileUp, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader, fmtMoney } from "@/components/verity/status";
import { DOC_TYPE_LABEL, UPLOAD_CATEGORIES } from "@/lib/fields";
import { can, logAudit } from "@/lib/session";
import { cn } from "@/lib/utils";

const auth = getRouteApi("/_authenticated");
export const Route = createFileRoute("/_authenticated/investigations/new")({
  head: () => ({
    meta: [
      { title: "New investigation — Verity" },
      { name: "description", content: "Create an investigation." },
      { property: "og:title", content: "New investigation — Verity" },
      { property: "og:description", content: "Create an investigation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewInvestigation,
});

const STEPS = ["Borrower", "Bank & loan", "Insurance", "Documents", "Review"];
const ACCEPT = ["application/pdf", "image/png", "image/jpeg"];
type F = Record<string, string>;
interface Upload {
  file: File;
  category: string;
}

function Field({
  id,
  label,
  value,
  onChange,
  type = "text",
  required,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        step={type === "number" ? "any" : undefined}
      />
    </div>
  );
}

function NewInvestigation() {
  const { session } = auth.useRouteContext();
  const perms = can(session);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [step, setStep] = useState(0);
  const [f, setF] = useState<F>({ currency: "EUR", premium_frequency: "monthly" });
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [category, setCategory] = useState("identity");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const orgs = useQuery({
    queryKey: ["orgs"],
    queryFn: async () =>
      (await supabase.from("organizations").select("*").order("name")).data ?? [],
  });
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const banks = (orgs.data ?? []).filter((o) => o.kind === "bank"),
    insurers = (orgs.data ?? []).filter((o) => o.kind === "insurer");
  const bankOrg = f["bank_org_id"] ?? banks[0]?.id,
    insOrg = f["insurer_org_id"] ?? insurers[0]?.id;

  const required: Record<number, string[]> = {
    0: ["full_name", "id_number", "date_of_birth"],
    1: ["loan_reference", "amount", "duration_months", "start_date"],
    2: ["policy_number", "insured_amount", "coverage_start", "coverage_end"],
  };
  const missing = (required[step] ?? []).filter((k) => !f[k]);

  function addFiles(list: FileList | null) {
    if (!list) return;
    const ok = [...list].filter((x) => ACCEPT.includes(x.type));
    if (ok.length < list.length) toast.error("Only PDF, PNG and JPG files are supported.");
    setUploads((u) => [...u, ...ok.map((file) => ({ file, category }))]);
  }

  async function submit() {
    if (!bankOrg || !insOrg) return void toast.error("Organizations are not configured.");
    const fullName = f["full_name"]?.trim();
    if (!fullName) return void toast.error("Borrower name is required.");
    setBusy(true);
    try {
      const num = (k: string) => (f[k] ? Number(f[k]) : null);
      const { data: inv, error } = await supabase
        .from("investigations")
        .insert({
          bank_org_id: bankOrg,
          insurer_org_id: insOrg,
          created_by: session.userId,
          status: "pending",
          jurisdiction: f["jurisdiction"] || null,
          policy_as_of: f["policy_as_of"] || null,
        })
        .select("id,reference")
        .single();
      if (error || !inv) throw error ?? new Error("Could not create investigation");
      const id = inv.id;
      const r = await Promise.all([
        supabase.from("borrowers").insert({
          investigation_id: id,
          full_name: fullName,
          id_number: f["id_number"] || null,
          date_of_birth: f["date_of_birth"] || null,
          borrower_reference: f["borrower_reference"] || null,
        }),
        supabase.from("loans").insert({
          investigation_id: id,
          bank_name: banks.find((b) => b.id === bankOrg)?.name ?? null,
          loan_reference: f["loan_reference"] || null,
          product: f["loan_product"] || null,
          amount: num("amount"),
          currency: f["currency"] || "EUR",
          duration_months: num("duration_months"),
          start_date: f["start_date"] || null,
          end_date: f["end_date"] || null,
          declared_income: num("declared_income"),
          employer_name: f["employer_name"] || null,
          employer_details: f["employer_details"] || null,
        }),
        supabase.from("insurance_applications").insert({
          investigation_id: id,
          provider: insurers.find((b) => b.id === insOrg)?.name ?? null,
          product: f["product"] || null,
          policy_number: f["policy_number"] || null,
          insured_amount: num("insured_amount"),
          coverage_start: f["coverage_start"] || null,
          coverage_end: f["coverage_end"] || null,
          premium_amount: num("premium_amount"),
          premium_frequency: f["premium_frequency"] || "monthly",
          occupation: f["occupation"] || null,
        }),
      ]);
      const failed = r.find((x) => x.error);
      if (failed?.error) throw failed.error;
      if (perms.medical && f["health"])
        await supabase.from("health_declarations").insert({
          investigation_id: id,
          declaration: f["health"],
          conditions_declared: f["conditions"] === "yes",
        });
      await logAudit(id, session.userId, "investigation.created", { reference: inv.reference });
      for (const u of uploads) {
        const path = `${id}/${crypto.randomUUID()}-${u.file.name.replace(/[^\w.-]+/g, "_")}`;
        const up = await supabase.storage
          .from("case-documents")
          .upload(path, u.file, { contentType: u.file.type });
        if (up.error) {
          toast.error(`Upload failed: ${u.file.name}`);
          continue;
        }
        const side = UPLOAD_CATEGORIES.find((c) => c.value === u.category)?.side ?? "bank";
        const medical = u.category === "medical";
        const { data: doc } = await supabase
          .from("documents")
          .insert({
            investigation_id: id,
            side,
            declared_category: medical ? "other" : u.category,
            classified_type: medical ? "other" : u.category,
            storage_path: path,
            file_name: u.file.name,
            mime_type: u.file.type,
            size_bytes: u.file.size,
            is_medical: medical,
            uploaded_by: session.userId,
          })
          .select("id")
          .single();
        await logAudit(id, session.userId, "document.uploaded", {
          document_id: doc?.id,
          file_name: u.file.name,
          category: u.category,
        });
      }
      await qc.invalidateQueries({ queryKey: ["investigations"] });
      toast.success(`Investigation ${inv.reference} created`);
      navigate({
        to: "/investigations/$id",
        params: { id },
        search: uploads.length ? { autorun: 1 } : {},
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create investigation");
    } finally {
      setBusy(false);
    }
  }

  const cats = UPLOAD_CATEGORIES.filter((c) => c.value !== "medical" || perms.medical);
  return (
    <div>
      <PageHeader
        title="New investigation"
        subtitle="Enter case information, upload documents, then submit for processing"
      />
      <div className="mx-auto max-w-4xl space-y-6 p-6">
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((s, i) => (
            <li
              key={s}
              className={cn(
                "flex items-center gap-2 rounded-full border px-3 py-1 text-sm",
                i === step
                  ? "border-primary bg-info-soft text-primary"
                  : i < step
                    ? "border-success/40 text-success"
                    : "text-muted-foreground",
              )}
            >
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-card text-xs font-semibold">
                {i < step ? <Check className="h-3 w-3" /> : i + 1}
              </span>
              {s}
            </li>
          ))}
        </ol>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Step {step + 1} — {STEPS[step]}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {step === 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  id="full_name"
                  label="Full name"
                  value={f["full_name"] ?? ""}
                  onChange={set("full_name")}
                  required
                />
                <Field
                  id="id_number"
                  label="Identification number"
                  value={f["id_number"] ?? ""}
                  onChange={set("id_number")}
                  required
                />
                <Field
                  id="date_of_birth"
                  label="Date of birth"
                  type="date"
                  value={f["date_of_birth"] ?? ""}
                  onChange={set("date_of_birth")}
                  required
                />
                <Field id="jurisdiction" label="Jurisdiction" value={f["jurisdiction"] ?? ""} onChange={set("jurisdiction")} />
                <Field id="policy_as_of" label="Policy applicable date" type="date" value={f["policy_as_of"] ?? ""} onChange={set("policy_as_of")} />
                <Field
                  id="borrower_reference"
                  label="Borrower reference"
                  value={f["borrower_reference"] ?? ""}
                  onChange={set("borrower_reference")}
                />
              </div>
            )}
            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Bank</Label>
                  <Select value={bankOrg ?? ""} onValueChange={set("bank_org_id")}>
                    <SelectTrigger>
                      <SelectValue placeholder="Bank" />
                    </SelectTrigger>
                    <SelectContent>
                      {banks.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Field id="loan_product" label="Bank loan product" value={f["loan_product"] ?? ""} onChange={set("loan_product")} />
                <Field
                  id="loan_reference"
                  label="Loan reference"
                  value={f["loan_reference"] ?? ""}
                  onChange={set("loan_reference")}
                  required
                />
                <Field
                  id="amount"
                  label="Loan amount"
                  type="number"
                  value={f["amount"] ?? ""}
                  onChange={set("amount")}
                  required
                />
                <Field
                  id="currency"
                  label="Currency"
                  value={f["currency"] ?? ""}
                  onChange={set("currency")}
                />
                <Field
                  id="duration_months"
                  label="Loan duration (months)"
                  type="number"
                  value={f["duration_months"] ?? ""}
                  onChange={set("duration_months")}
                  required
                />
                <Field
                  id="start_date"
                  label="Loan start date"
                  type="date"
                  value={f["start_date"] ?? ""}
                  onChange={set("start_date")}
                  required
                />
                <Field
                  id="end_date"
                  label="Expected end date"
                  type="date"
                  value={f["end_date"] ?? ""}
                  onChange={set("end_date")}
                />
                <Field
                  id="declared_income"
                  label="Declared monthly net income"
                  type="number"
                  value={f["declared_income"] ?? ""}
                  onChange={set("declared_income")}
                />
                <Field
                  id="employer_name"
                  label="Employer"
                  value={f["employer_name"] ?? ""}
                  onChange={set("employer_name")}
                />
                <Field
                  id="employer_details"
                  label="Employer details"
                  value={f["employer_details"] ?? ""}
                  onChange={set("employer_details")}
                />
              </div>
            )}
            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Insurance provider</Label>
                  <Select value={insOrg ?? ""} onValueChange={set("insurer_org_id")}>
                    <SelectTrigger>
                      <SelectValue placeholder="Insurer" />
                    </SelectTrigger>
                    <SelectContent>
                      {insurers.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Field
                  id="product"
                  label="Insurance product"
                  value={f["product"] ?? ""}
                  onChange={set("product")}
                />
                <Field
                  id="policy_number"
                  label="Policy / application number"
                  value={f["policy_number"] ?? ""}
                  onChange={set("policy_number")}
                  required
                />
                <Field
                  id="insured_amount"
                  label="Insured amount"
                  type="number"
                  value={f["insured_amount"] ?? ""}
                  onChange={set("insured_amount")}
                  required
                />
                <Field
                  id="coverage_start"
                  label="Coverage start"
                  type="date"
                  value={f["coverage_start"] ?? ""}
                  onChange={set("coverage_start")}
                  required
                />
                <Field
                  id="coverage_end"
                  label="Coverage expiration"
                  type="date"
                  value={f["coverage_end"] ?? ""}
                  onChange={set("coverage_end")}
                  required
                />
                <Field
                  id="premium_amount"
                  label="Monthly premium"
                  type="number"
                  value={f["premium_amount"] ?? ""}
                  onChange={set("premium_amount")}
                />
                <Field
                  id="occupation"
                  label="Insured person's occupation"
                  value={f["occupation"] ?? ""}
                  onChange={set("occupation")}
                />
                {perms.medical ? (
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="health">
                      Health declaration summary (restricted to insurance reviewers)
                    </Label>
                    <Textarea
                      id="health"
                      value={f["health"] ?? ""}
                      onChange={(e) => set("health")(e.target.value)}
                    />
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground sm:col-span-2">
                    Health declarations can only be entered by insurance reviewers.
                  </p>
                )}
              </div>
            )}
            {step === 3 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <Label>Category for next files</Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger className="w-72">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {cats.map((c) => (
                          <SelectItem key={c.value} value={c.value}>
                            {c.side === "bank" ? "Bank · " : "Insurance · "}
                            {DOC_TYPE_LABEL[c.value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    addFiles(e.dataTransfer.files);
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-10 text-center",
                    drag ? "border-primary bg-info-soft" : "border-border",
                  )}
                >
                  <FileUp className="h-6 w-6 text-muted-foreground" />
                  <span className="text-sm font-medium">
                    Drag & drop PDF, PNG or JPG files, or click to browse
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Files are stored privately. Classification is checked automatically during
                    processing.
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.png,.jpg,.jpeg"
                    className="sr-only"
                    aria-label="Upload documents"
                    onChange={(e) => {
                      addFiles(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
                {uploads.length > 0 && (
                  <ul className="divide-y rounded-md border">
                    {uploads.map((u, i) => (
                      <li key={i} className="flex items-center gap-3 px-3 py-2 text-sm">
                        <span className="min-w-0 flex-1 truncate">{u.file.name}</span>
                        <span className="text-xs text-muted-foreground">
                          {DOC_TYPE_LABEL[u.category]}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {(u.file.size / 1024).toFixed(0)} KB
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label="Remove file"
                          onClick={() => setUploads((x) => x.filter((_, j) => j !== i))}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="text-xs text-muted-foreground">
                  Initial requirements — bank: identity, proof of income, employment certificate,
                  loan agreement, repayment schedule; insurance: application, certificate/policy,
                  premium schedule. Requirements are configurable in Settings.
                </p>
              </div>
            )}
            {step === 4 && (
              <div className="grid gap-4 text-sm sm:grid-cols-3">
                <div>
                  <h3 className="mb-1 font-medium">Borrower</h3>
                  <p>{f["full_name"]}</p>
                  <p className="text-muted-foreground">
                    {f["id_number"]} · {f["date_of_birth"]}
                  </p>
                </div>
                <div>
                  <h3 className="mb-1 font-medium">Loan</h3>
                  <p className="font-mono text-xs">{f["loan_reference"]}</p>
                  <p>
                    {fmtMoney(Number(f["amount"] || 0), f["currency"])} · {f["duration_months"]}{" "}
                    months
                  </p>
                </div>
                <div>
                  <h3 className="mb-1 font-medium">Insurance</h3>
                  <p className="font-mono text-xs">{f["policy_number"]}</p>
                  <p>{fmtMoney(Number(f["insured_amount"] || 0), f["currency"])} insured</p>
                </div>
                <div className="sm:col-span-3">
                  <h3 className="mb-1 font-medium">{uploads.length} document(s)</h3>
                  <p className="text-muted-foreground">
                    {uploads.map((u) => u.file.name).join(", ") ||
                      "No documents — you can upload them later from the workspace."}
                  </p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
        <div className="flex justify-between">
          <Button
            variant="outline"
            disabled={step === 0 || busy}
            onClick={() => setStep((s) => s - 1)}
          >
            Back
          </Button>
          {step < 4 ? (
            <Button
              disabled={missing.length > 0}
              title={missing.length ? `Required: ${missing.join(", ")}` : undefined}
              onClick={() => setStep((s) => s + 1)}
            >
              Continue
            </Button>
          ) : (
            <Button onClick={submit} disabled={busy}>
              {busy && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}Submit investigation
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
