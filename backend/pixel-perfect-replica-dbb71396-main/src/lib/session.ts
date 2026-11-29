import { supabase } from "@/integrations/supabase/client";

export type AppRole =
  | "platform_admin"
  | "bank_admin"
  | "bank_reviewer"
  | "insurance_admin"
  | "insurance_reviewer"
  | "supervisor";
export const ROLE_LABEL: Record<AppRole, string> = {
  platform_admin: "Platform Administrator",
  bank_admin: "Bank Administrator",
  insurance_admin: "Insurance Administrator",
  bank_reviewer: "Bank Reviewer",
  insurance_reviewer: "Insurance Reviewer",
  supervisor: "Investigation Supervisor",
};

export interface SessionInfo {
  userId: string;
  email: string;
  name: string;
  roles: AppRole[];
  orgs: { id: string; name: string; kind: string }[];
}

export async function loadSession(): Promise<SessionInfo | null> {
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return null;
  const [roles, mem, prof] = await Promise.all([
    supabase.from("user_roles").select("role").eq("user_id", user.id),
    supabase
      .from("organization_memberships")
      .select("organization_id, organizations(id,name,kind)")
      .eq("user_id", user.id),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  return {
    userId: user.id,
    email: user.email ?? "",
    name: prof.data?.full_name ?? user.email ?? "User",
    roles: (roles.data ?? []).map((r) => r.role as AppRole),
    orgs: (mem.data ?? []).flatMap((m) => (m.organizations ? [m.organizations] : [])),
  };
}

export const can = (s: SessionInfo) => ({
  admin: s.roles.includes("platform_admin"),
  supervisor: s.roles.includes("supervisor") || s.roles.includes("platform_admin"),
  medical:
    s.roles.includes("insurance_reviewer") ||
    s.roles.includes("insurance_admin") ||
    s.roles.includes("platform_admin"),
  orgAdmin:
    s.roles.includes("platform_admin") ||
    s.roles.includes("bank_admin") ||
    s.roles.includes("insurance_admin"),
});

export async function logAudit(
  investigation_id: string | null,
  actor_id: string,
  event_type: string,
  details: Record<string, unknown> = {},
) {
  await supabase
    .from("audit_events")
    .insert({ investigation_id, actor_id, event_type, details: details as never });
}
