import { supabase } from "./supabase";

// ─── List all investigations for dashboard / sidebar ──────────────────────────
export async function listInvestigations() {
  const { data, error } = await supabase
    .from("investigations")
    .select(
      "id,reference,status,analysis_status,is_demo,created_at,updated_at,assigned_to,borrowers(full_name),loans(loan_reference,amount,currency),insurance_applications(policy_number)"
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export type InvestigationRow = Awaited<ReturnType<typeof listInvestigations>>[number];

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
  const statusMap = {
    approved: "completed",
    rejected: "completed",
    awaiting_review: "awaiting_review",
  } as const;

  await supabase
    .from("investigations")
    .update({ status: statusMap[action] })
    .eq("id", investigationId);

  await supabase.from("audit_events").insert({
    investigation_id: investigationId,
    actor_id: "00000000-0000-0000-0000-000000000000",
    event_type: `investigation.${action}`,
    details: { reviewer_name: reviewerName, comment },
  });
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
