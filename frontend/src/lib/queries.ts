import { supabase } from "./supabase";

// ─── List all investigations for dashboard / sidebar ──────────────────────────
export async function listInvestigations() {
  const { data, error } = await supabase
    .from("investigations")
    .select(
      "id,reference,status,final_resolution,analysis_status,is_demo,created_at,updated_at,assigned_to,borrowers(full_name),loans(loan_reference,amount,currency),insurance_applications(policy_number),documents(id,classified_type,replaced_by)"
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export type InvestigationRow = Awaited<ReturnType<typeof listInvestigations>>[number];

export type CaseParty = "bank" | "insurer" | "both" | "unknown";

const BANK_DOC_TYPES = new Set([
  "payslip",
  "loan_application",
  "bank_statement",
  "income",
  "employment",
  "loan_agreement",
  "repayment_schedule",
]);

const INSURER_DOC_TYPES = new Set([
  "health_declaration",
  "health_questionnaire",
  "insurance_application",
  "insurance_policy",
  "premium_schedule",
]);

export function documentParty(classifiedType: string | null | undefined): "bank" | "insurer" | "shared" {
  if (!classifiedType) return "shared";
  if (BANK_DOC_TYPES.has(classifiedType)) return "bank";
  if (INSURER_DOC_TYPES.has(classifiedType)) return "insurer";
  return "shared";
}

export function detectCaseParty(
  docs: Array<{ classified_type?: string | null; replaced_by?: string | null }> | null | undefined,
  hasLoan?: boolean,
  hasInsurance?: boolean
): CaseParty {
  const active = (docs ?? []).filter((d) => !d.replaced_by);
  let hasBankDoc = false;
  let hasInsurerDoc = false;
  for (const d of active) {
    const side = documentParty(d.classified_type);
    if (side === "bank") hasBankDoc = true;
    if (side === "insurer") hasInsurerDoc = true;
  }
  if (hasBankDoc && hasInsurerDoc) return "both";
  if (hasBankDoc) return "bank";
  if (hasInsurerDoc) return "insurer";
  if (hasLoan && hasInsurance) return "both";
  if (hasLoan) return "bank";
  if (hasInsurance) return "insurer";
  return "unknown";
}

export const CASE_PARTY_BADGE: Record<CaseParty, { label: string; className: string }> = {
  bank: { label: "Bank", className: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200" },
  insurer: { label: "Insurer", className: "bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200" },
  both: { label: "Bank & Insurer", className: "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200" },
  unknown: { label: "Pending Input", className: "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200" },
};

// ─── Load full investigation detail ───────────────────────────────────────────
export async function loadInvestigation(id: string) {
  const one = <T>(p: PromiseLike<{ data: T; error: unknown }>) =>
    p.then((r) => {
      if (r.error) throw r.error;
      return r.data;
    });
  const many = <T>(p: PromiseLike<{ data: T[] | null; error: unknown }>) =>
    p.then((r) => {
      if (r.error) throw r.error;
      return r.data ?? [];
    });

  const [
    inv,
    borrower,
    loan,
    insurance,
    health,
    documents,
    fields,
    checks,
    findings,
    runs,
    explanations,
    notes,
    resolutions,
    audit,
    profiles,
  ] = await Promise.all([
    one(supabase.from("investigations").select("*").eq("id", id).maybeSingle()),
    one(supabase.from("borrowers").select("*").eq("investigation_id", id).maybeSingle()),
    one(supabase.from("loans").select("*").eq("investigation_id", id).maybeSingle()),
    one(supabase.from("insurance_applications").select("*").eq("investigation_id", id).maybeSingle()),
    one(supabase.from("health_declarations").select("*").eq("investigation_id", id).maybeSingle()),
    many(supabase.from("documents").select("*").eq("investigation_id", id).order("created_at")),
    many(
      supabase
        .from("extracted_fields")
        .select("*")
        .eq("investigation_id", id)
        .eq("superseded", false)
        .order("field_key")
    ),
    many(
      supabase
        .from("verification_checks")
        .select("*")
        .eq("investigation_id", id)
        .eq("superseded", false)
        .order("created_at")
    ),
    many(
      supabase
        .from("verification_findings")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at")
    ),
    many(
      supabase
        .from("agent_runs")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at", { ascending: false })
    ),
    many(
      supabase
        .from("agent_explanations")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at")
    ),
    many(
      supabase
        .from("investigation_notes")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at", { ascending: false })
    ),
    many(
      supabase
        .from("finding_resolutions")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at", { ascending: false })
    ),
    many(
      supabase
        .from("audit_events")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at", { ascending: false })
        .limit(200)
    ),
    many(supabase.from("profiles").select("id,full_name,email")),
  ]);

  return {
    inv,
    borrower,
    loan,
    insurance,
    health,
    documents,
    fields,
    checks,
    findings,
    runs,
    explanations,
    notes,
    resolutions,
    audit,
    profiles,
  };
}

export type CaseData = Awaited<ReturnType<typeof loadInvestigation>>;

// ─── Signed URL for a document stored in Supabase Storage ─────────────────────
export async function signedUrl(path: string) {
  const { data, error } = await supabase.storage
    .from("case-documents")
    .createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}

// ─── Create a new investigation (upload flow) ─────────────────────────────────
export async function createInvestigation(payload: {
  borrowerName: string;
  reference?: string;
}) {
  const { data, error } = await supabase
    .from("investigations")
    .insert({
      reference: payload.reference ?? `REF-${Date.now()}`,
      status: "pending",
      bank_org_id: "11111111-1111-1111-1111-111111111111",
      insurer_org_id: "22222222-2222-2222-2222-222222222222",
    })
    .select("id")
    .single();
  if (error) throw error;

  // Insert a stub borrower row
  await supabase.from("borrowers").insert({
    investigation_id: data.id,
    full_name: payload.borrowerName,
  });

  return data.id as string;
}

// ─── Upload a document file and register it in the DB ─────────────────────────
export async function uploadDocument(
  investigationId: string,
  file: File,
  declaredCategory: string
) {
  const path = `${investigationId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
  const { error: upErr } = await supabase.storage
    .from("case-documents")
    .upload(path, file, { contentType: file.type });
  if (upErr) throw upErr;

  const { data, error } = await supabase
    .from("documents")
    .insert({
      investigation_id: investigationId,
      side: "bank",
      declared_category: declaredCategory,
      classified_type: declaredCategory,
      storage_path: path,
      file_name: file.name,
      mime_type: file.type,
      size_bytes: file.size,
    })
    .select("id")
    .single();
  if (error) throw error;

  // Log to audit trail
  await supabase.from("audit_events").insert({
    investigation_id: investigationId,
    actor_id: "00000000-0000-0000-0000-000000000000",
    event_type: "document.uploaded",
    details: { document_id: data.id, file_name: file.name, category: declaredCategory },
  });

  return data.id as string;
}

// ─── Record a human decision (approve / reject / request docs) ────────────────
export async function recordDecision(
  investigationId: string,
  action: "approved" | "rejected" | "awaiting_review",
  reviewerName: string,
  comment: string
) {
  const nextStatus = action === "awaiting_review" ? "awaiting_review" : "completed";
  const nextResolution = action === "awaiting_review" ? null : action;
  const nowIso = new Date().toISOString();

  if (action === "approved" || action === "rejected") {
    // Resolve open high/critical findings first so DB completion trigger allows closing
    const { data: openHigh } = await supabase
      .from("verification_findings")
      .select("id")
      .eq("investigation_id", investigationId)
      .eq("superseded", false)
      .eq("status", "open")
      .in("severity", ["high", "critical"]);

    if (openHigh && openHigh.length > 0) {
      const resAction = action === "approved" ? "resolved" : "confirmed";
      const reasonText =
        comment.trim().length >= 3
          ? comment.trim()
          : `Human reviewer marked investigation ${action}`;

      const { error: resErr } = await supabase.from("finding_resolutions").insert(
        openHigh.map((f) => ({
          finding_id: f.id,
          investigation_id: investigationId,
          action: resAction,
          reason: reasonText,
          user_id: "00000000-0000-0000-0000-000000000000",
        }))
      );
      if (resErr) throw resErr;

      const { error: fUpdErr } = await supabase
        .from("verification_findings")
        .update({ status: resAction })
        .in(
          "id",
          openHigh.map((f) => f.id)
        );
      if (fUpdErr) throw fUpdErr;
    }
  }

  const { data: currentInv } = await supabase
    .from("investigations")
    .select("last_analysis_at")
    .eq("id", investigationId)
    .maybeSingle();

  const { error: updErr } = await supabase
    .from("investigations")
    .update({
      status: nextStatus,
      final_resolution: nextResolution,
      completed_at: nextStatus === "completed" ? nowIso : null,
      ...(nextStatus === "completed" && !currentInv?.last_analysis_at
        ? { last_analysis_at: nowIso }
        : {}),
    })
    .eq("id", investigationId);
  if (updErr) throw updErr;

  const { error: auditErr } = await supabase.from("audit_events").insert({
    investigation_id: investigationId,
    actor_id: "00000000-0000-0000-0000-000000000000",
    event_type: `investigation.${action}`,
    details: { reviewer_name: reviewerName, comment },
  });
  if (auditErr) throw auditErr;
}

// ─── Dashboard stats ───────────────────────────────────────────────────────────
export async function loadDashboardStats() {
  const base = () =>
    supabase
      .from("verification_findings")
      .select("id", { count: "exact", head: true })
      .eq("superseded", false)
      .neq("status", "resolved");

  const [disc, susp] = await Promise.all([
    base().in("source", ["bank", "insurance", "cross"]),
    base().eq("source", "fraud_agent"),
  ]);

  return {
    discrepancies: disc.count ?? 0,
    suspicious: susp.count ?? 0,
  };
}

// ─── Delete a document (DB + Storage + Audit) ─────────────────────────────────
export async function deleteDocument(
  investigationId: string,
  documentId: string,
  fileName?: string,
  storagePath?: string
) {
  if (storagePath) {
    await supabase.storage.from("case-documents").remove([storagePath]);
  }
  const { error } = await supabase.from("documents").delete().eq("id", documentId);
  if (error) throw error;

  await supabase.from("audit_events").insert({
    investigation_id: investigationId,
    actor_id: "00000000-0000-0000-0000-000000000000",
    event_type: "document.removed",
    details: { document_id: documentId, file_name: fileName },
  });
}

// ─── Delete an entire investigation (cascades to child tables + cleans storage) ─
export async function deleteInvestigation(investigationId: string) {
  const { data: docs } = await supabase
    .from("documents")
    .select("storage_path")
    .eq("investigation_id", investigationId);

  const paths = (docs ?? [])
    .map((d) => d.storage_path)
    .filter((p): p is string => Boolean(p));

  if (paths.length > 0) {
    await supabase.storage.from("case-documents").remove(paths);
  }

  const { error } = await supabase
    .from("investigations")
    .delete()
    .eq("id", investigationId);
  if (error) throw error;
}
