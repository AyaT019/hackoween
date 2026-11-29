import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader, StatusBadge, fmtDate, fmtDateTime, label } from "@/components/verity/status";
import { can, logAudit } from "@/lib/session";
import type { Database } from "@/integrations/supabase/types";

type Rule = Database["public"]["Tables"]["verification_rules"]["Row"];
const auth = getRouteApi("/_authenticated");
export const Route = createFileRoute("/_authenticated/rules")({
  head: () => ({
    meta: [
      { title: "Verification rules — Verity" },
      { name: "description", content: "Create, version and manage verification rules." },
      { property: "og:title", content: "Verification rules — Verity" },
      { property: "og:description", content: "Verification rule administration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: RulesPage,
});

const CATEGORIES = [
  "identity",
  "financial",
  "employment",
  "loan",
  "insurance_coverage",
  "document_completeness",
  "timeline",
  "cross_party",
] as const;
const METHODS = ["exact", "tolerance", "threshold", "range", "list_membership", "presence", "date_window"] as const;
const SEVERITIES = ["low", "medium", "high", "critical"] as const;

type Draft = {
  id?: string;
  key: string;
  label: string;
  description: string;
  organization_id: string;
  category: string;
  severity: string;
  comparison_method: string;
  product: string;
  expected_behavior: string;
  value: string;
  conditions: string;
  effective_from: string;
  rule_type: string;
  active: boolean;
};
const empty = (): Draft => ({
  key: "",
  label: "",
  description: "",
  organization_id: "",
  category: "financial",
  severity: "medium",
  comparison_method: "threshold",
  product: "",
  expected_behavior: "",
  value: '{"value": 0}',
  conditions: "{}",
  effective_from: new Date().toISOString().slice(0, 10),
  rule_type: "business",
  active: true,
});

function RulesPage() {
  const { session } = auth.useRouteContext();
  const c = can(session);
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [historyFor, setHistoryFor] = useState<Rule | null>(null);
  const [cat, setCat] = useState("all");
  const data = useQuery({
    queryKey: ["rules-admin"],
    queryFn: async () => {
      const [r, o] = await Promise.all([
        supabase.from("verification_rules").select("*").order("category").order("key"),
        supabase.from("organizations").select("id,name,kind").order("name"),
      ]);
      if (r.error) throw r.error;
      return { rules: r.data ?? [], orgs: o.data ?? [] };
    },
  });
  const history = useQuery({
    queryKey: ["rule-history", historyFor?.id],
    enabled: !!historyFor,
    queryFn: async () =>
      (
        await supabase
          .from("rule_versions")
          .select("*")
          .eq("rule_id", historyFor!.id)
          .order("version", { ascending: false })
      ).data ?? [],
  });
  const orgs = data.data?.orgs ?? [];
  const myAdminOrgs = c.admin
    ? orgs
    : orgs.filter(
        (o) =>
          session.orgs.some((m) => m.id === o.id) &&
          ((o.kind === "bank" && session.roles.includes("bank_admin")) ||
            (o.kind === "insurer" && session.roles.includes("insurance_admin"))),
      );
  const canEdit = (r: Rule) =>
    c.admin || (!!r.organization_id && myAdminOrgs.some((o) => o.id === r.organization_id));
  const rules = (data.data?.rules ?? []).filter((r) => cat === "all" || r.category === cat);

  async function save() {
    if (!draft) return;
    let value: unknown, conditions: unknown;
    try {
      value = JSON.parse(draft.value);
      conditions = JSON.parse(draft.conditions || "{}");
    } catch {
      return void toast.error("Value and conditions must be valid JSON.");
    }
    if (!draft.label.trim()) return void toast.error("Give the rule a name.");
    if (!c.admin && !draft.organization_id)
      return void toast.error("Choose the organization this rule belongs to.");
    const row = {
      label: draft.label.trim(),
      description: draft.description || null,
      organization_id: draft.organization_id || null,
      category: draft.category,
      severity: draft.severity,
      comparison_method: draft.comparison_method,
      product: draft.product || null,
      expected_behavior: draft.expected_behavior || null,
      value: value as never,
      conditions: conditions as never,
      effective_from: draft.effective_from,
      rule_type: draft.rule_type,
      active: draft.active,
    };
    const res = draft.id
      ? await supabase.from("verification_rules").update(row).eq("id", draft.id).select("id").single()
      : await supabase
          .from("verification_rules")
          .insert({
            ...row,
            key: draft.key.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_") || `rule_${Date.now()}`,
            created_by: session.userId,
          })
          .select("id")
          .single();
    if (res.error) return void toast.error(res.error.message);
    await logAudit(null, session.userId, draft.id ? "rule.updated" : "rule.created", {
      rule_id: res.data.id,
      label: row.label,
    });
    toast.success(draft.id ? "Rule updated — previous version kept in history." : "Rule created.");
    setDraft(null);
    qc.invalidateQueries({ queryKey: ["rules-admin"] });
    qc.invalidateQueries({ queryKey: ["rules"] });
  }
  async function toggle(r: Rule, active: boolean) {
    const res = await supabase.from("verification_rules").update({ active }).eq("id", r.id);
    if (res.error) return void toast.error(res.error.message);
    await logAudit(null, session.userId, active ? "rule.enabled" : "rule.disabled", { rule_id: r.id });
    qc.invalidateQueries({ queryKey: ["rules-admin"] });
  }
  const orgName = (id: string | null) => orgs.find((o) => o.id === id)?.name ?? "All organizations";

  return (
    <div>
      <PageHeader
        title="Verification rules"
        subtitle="Rule changes create a new version. Completed investigations keep the results they were decided on."
        actions={
          (c.admin || myAdminOrgs.length > 0) && (
            <Button onClick={() => setDraft(empty())}>
              <Plus className="h-4 w-4" /> New rule
            </Button>
          )
        }
      />
      <div className="space-y-4 p-6">
        <div className="flex flex-wrap gap-2">
          {["all", ...CATEGORIES].map((k) => (
            <Button key={k} size="sm" variant={cat === k ? "default" : "outline"} onClick={() => setCat(k)}>
              {k === "all" ? "All" : label(k)}
            </Button>
          ))}
        </div>
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Rule</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Organization</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Effective</TableHead>
                  <TableHead>Version</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">{r.label}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {r.key} · {label(r.comparison_method)} · {JSON.stringify(r.value)}
                      </div>
                    </TableCell>
                    <TableCell>{label(r.category)}</TableCell>
                    <TableCell className="text-sm">{orgName(r.organization_id)}</TableCell>
                    <TableCell><StatusBadge value={r.severity} /></TableCell>
                    <TableCell className="text-sm">{fmtDate(r.effective_from)}</TableCell>
                    <TableCell className="tabular-nums">v{r.version}</TableCell>
                    <TableCell>
                      <Switch
                        checked={r.active}
                        disabled={!canEdit(r)}
                        onCheckedChange={(v) => toggle(r, v)}
                        aria-label={`Active: ${r.label}`}
                      />
                    </TableCell>
                    <TableCell className="space-x-2 whitespace-nowrap text-right">
                      <button className="text-sm text-primary hover:underline" onClick={() => setHistoryFor(r)}>
                        History
                      </button>
                      {canEdit(r) && (
                        <button
                          className="text-sm text-primary hover:underline"
                          onClick={() =>
                            setDraft({
                              id: r.id,
                              key: r.key,
                              label: r.label,
                              description: r.description ?? "",
                              organization_id: r.organization_id ?? "",
                              category: r.category,
                              severity: r.severity,
                              comparison_method: r.comparison_method,
                              product: r.product ?? "",
                              expected_behavior: r.expected_behavior ?? "",
                              value: JSON.stringify(r.value),
                              conditions: JSON.stringify(r.conditions),
                              effective_from: r.effective_from,
                              rule_type: r.rule_type,
                              active: r.active,
                            })
                          }
                        >
                          Edit
                        </button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit rule (creates a new version)" : "New verification rule"}</DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Rule name" className="sm:col-span-2">
                <Input value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
              </Field>
              {!draft.id && (
                <Field label="Key (used by the verification engine)">
                  <Input value={draft.key} onChange={(e) => setDraft({ ...draft, key: e.target.value })} placeholder="e.g. max_loan_amount" />
                </Field>
              )}
              <Field label="Organization">
                <Sel value={draft.organization_id} onChange={(v) => setDraft({ ...draft, organization_id: v })}
                  options={[...(c.admin ? [["", "All organizations"] as const] : []), ...myAdminOrgs.map((o) => [o.id, o.name] as const)]} />
              </Field>
              <Field label="Category">
                <Sel value={draft.category} onChange={(v) => setDraft({ ...draft, category: v })} options={CATEGORIES.map((k) => [k, label(k)] as const)} />
              </Field>
              <Field label="Severity">
                <Sel value={draft.severity} onChange={(v) => setDraft({ ...draft, severity: v })} options={SEVERITIES.map((k) => [k, label(k)] as const)} />
              </Field>
              <Field label="Comparison method">
                <Sel value={draft.comparison_method} onChange={(v) => setDraft({ ...draft, comparison_method: v })} options={METHODS.map((k) => [k, label(k)] as const)} />
              </Field>
              <Field label="Rule type">
                <Sel value={draft.rule_type} onChange={(v) => setDraft({ ...draft, rule_type: v })} options={[["business", "Internal business policy"], ["regulatory", "Regulation"]]} />
              </Field>
              <Field label="Product (optional)">
                <Input value={draft.product} onChange={(e) => setDraft({ ...draft, product: e.target.value })} />
              </Field>
              <Field label="Effective date">
                <Input type="date" value={draft.effective_from} onChange={(e) => setDraft({ ...draft, effective_from: e.target.value })} />
              </Field>
              <Field label="Value (JSON)">
                <Input className="font-mono" value={draft.value} onChange={(e) => setDraft({ ...draft, value: e.target.value })} />
              </Field>
              <Field label="Applicability conditions (JSON)">
                <Input className="font-mono" value={draft.conditions} onChange={(e) => setDraft({ ...draft, conditions: e.target.value })} />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <Textarea rows={2} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </Field>
              <Field label="Expected behavior" className="sm:col-span-2">
                <Textarea rows={2} value={draft.expected_behavior} onChange={(e) => setDraft({ ...draft, expected_behavior: e.target.value })} />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={draft.active} onCheckedChange={(v) => setDraft({ ...draft, active: v })} /> Active
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDraft(null)}>Cancel</Button>
            <Button onClick={save}>Save rule</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!historyFor} onOpenChange={(o) => !o && setHistoryFor(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>History — {historyFor?.label}</DialogTitle>
          </DialogHeader>
          <ul className="space-y-3">
            {(history.data ?? []).map((v) => {
              const s = v.snapshot as Record<string, unknown>;
              return (
                <li key={v.id} className="rounded border p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Version {v.version}</span>
                    <span className="text-xs text-muted-foreground">{fmtDateTime(v.created_at)}</span>
                  </div>
                  <div className="mt-1 font-mono text-xs text-muted-foreground">
                    value {JSON.stringify(s["value"])} · {String(s["active"]) === "false" ? "disabled" : "active"} · effective {String(s["effective_from"] ?? "—")} · severity {String(s["severity"] ?? "—")}
                  </div>
                </li>
              );
            })}
          </ul>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label: l, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block ${className ?? ""}`}>
      <span className="mb-1 block text-xs font-medium">{l}</span>
      {children}
    </label>
  );
}
function Sel({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: readonly (readonly [string, string])[] }) {
  return (
    <select className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map(([v, t]) => (
        <option key={v} value={v}>{t}</option>
      ))}
    </select>
  );
}
