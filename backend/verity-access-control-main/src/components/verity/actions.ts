import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "@/lib/session";

export type ResolutionAction = "explained" | "escalated" | "resolved" | "confirmed" | "reopened";

export async function resolveFinding(
  f: { id: string; investigation_id: string; status: string; title: string },
  action: ResolutionAction,
  reason: string,
  userId: string,
) {
  const r = await supabase.from("finding_resolutions").insert({
    finding_id: f.id,
    investigation_id: f.investigation_id,
    action,
    reason,
    user_id: userId,
  });
  if (r.error) throw r.error;
  const status = action === "reopened" ? "open" : action;
  const u = await supabase.from("verification_findings").update({ status }).eq("id", f.id);
  if (u.error) throw u.error;
  await logAudit(f.investigation_id, userId, "finding.resolution", {
    finding_id: f.id,
    title: f.title,
    from: f.status,
    action,
    reason,
  });
}

export async function correctField(
  field: {
    id: string;
    investigation_id: string;
    value: string | null;
    history: unknown;
    field_key: string;
  },
  value: string,
  reason: string,
  userId: string,
) {
  const history = Array.isArray(field.history) ? field.history : [];
  const entry = { at: new Date().toISOString(), by: userId, from: field.value, to: value, reason };
  const r = await supabase
    .from("extracted_fields")
    .update({
      value,
      verification_status: "corrected",
      history: [...history, entry] as never,
      updated_at: entry.at,
    })
    .eq("id", field.id);
  if (r.error) throw r.error;
  await logAudit(field.investigation_id, userId, "field.corrected", {
    field_id: field.id,
    field: field.field_key,
    from: field.value,
    to: value,
    reason,
  });
}

export async function confirmField(
  field: {
    id: string;
    investigation_id: string;
    history: unknown;
    field_key: string;
    value: string | null;
  },
  userId: string,
) {
  const history = Array.isArray(field.history) ? field.history : [];
  const at = new Date().toISOString();
  const r = await supabase
    .from("extracted_fields")
    .update({
      verification_status: "confirmed",
      history: [...history, { at, by: userId, action: "confirmed", value: field.value }] as never,
      updated_at: at,
    })
    .eq("id", field.id);
  if (r.error) throw r.error;
  await logAudit(field.investigation_id, userId, "field.confirmed", {
    field_id: field.id,
    field: field.field_key,
    value: field.value,
  });
}
