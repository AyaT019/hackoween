import { supabase } from "@/integrations/supabase/client";

export async function listInvestigations() {
  const { data, error } = await supabase
    .from("investigations")
    .select(
      "id,reference,status,analysis_status,is_demo,created_at,updated_at,assigned_to,borrowers(full_name),loans(loan_reference,amount,currency),insurance_applications(policy_number)",
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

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
    one(
      supabase.from("insurance_applications").select("*").eq("investigation_id", id).maybeSingle(),
    ),
    one(supabase.from("health_declarations").select("*").eq("investigation_id", id).maybeSingle()),
    many(supabase.from("documents").select("*").eq("investigation_id", id).order("created_at")),
    many(
      supabase.from("extracted_fields").select("*").eq("investigation_id", id).eq("superseded", false).order("field_key"),
    ),
    many(
      supabase
        .from("verification_checks")
        .select("*")
        .eq("investigation_id", id)
        .eq("superseded", false)
        .order("created_at"),
    ),
    many(
      supabase
        .from("verification_findings")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at"),
    ),
    many(
      supabase
        .from("agent_runs")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at", { ascending: false }),
    ),
    many(
      supabase
        .from("agent_explanations")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at"),
    ),
    many(
      supabase
        .from("investigation_notes")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at", { ascending: false }),
    ),
    many(
      supabase
        .from("finding_resolutions")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at", { ascending: false }),
    ),
    many(
      supabase
        .from("audit_events")
        .select("*")
        .eq("investigation_id", id)
        .order("created_at", { ascending: false })
        .limit(200),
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
export const caseKey = (id: string) => ["investigation", id] as const;

export async function signedUrl(path: string) {
  const { data, error } = await supabase.storage.from("case-documents").createSignedUrl(path, 600);
  if (error) throw error;
  return data.signedUrl;
}
