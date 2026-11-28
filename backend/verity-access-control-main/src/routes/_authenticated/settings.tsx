import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/verity/status";
import { ROLE_LABEL, can, logAudit, type AppRole } from "@/lib/session";

const auth = getRouteApi("/_authenticated");
export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Verity" },
      { name: "description", content: "Users, organizations and rules." },
      { property: "og:title", content: "Settings — Verity" },
      { property: "og:description", content: "Platform settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Settings,
});
const ROLES = Object.keys(ROLE_LABEL) as AppRole[];

function Settings() {
  const { session } = auth.useRouteContext();
  const admin = can(session).admin;
  const qc = useQueryClient();
  const users = useQuery({
    queryKey: ["admin-users"],
    enabled: admin,
    queryFn: async () => {
      const [p, r, m, o] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at"),
        supabase.from("user_roles").select("*"),
        supabase.from("organization_memberships").select("*"),
        supabase.from("organizations").select("*").order("name"),
      ]);
      return {
        profiles: p.data ?? [],
        roles: r.data ?? [],
        mems: m.data ?? [],
        orgs: o.data ?? [],
      };
    },
  });
  const rules = useQuery({
    queryKey: ["rules"],
    queryFn: async () =>
      (await supabase.from("verification_rules").select("*").order("key")).data ?? [],
  });
  const reload = () => {
    qc.invalidateQueries({ queryKey: ["admin-users"] });
    qc.invalidateQueries({ queryKey: ["rules"] });
  };

  async function toggleRole(userId: string, role: AppRole, on: boolean) {
    const r = on
      ? await supabase.from("user_roles").insert({ user_id: userId, role })
      : await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role);
    if (r.error) return void toast.error(r.error.message);
    await logAudit(null, session.userId, on ? "user.role_added" : "user.role_removed", {
      user_id: userId,
      role,
    });
    reload();
  }
  async function toggleOrg(userId: string, orgId: string, on: boolean) {
    const r = on
      ? await supabase
          .from("organization_memberships")
          .insert({ user_id: userId, organization_id: orgId })
      : await supabase
          .from("organization_memberships")
          .delete()
          .eq("user_id", userId)
          .eq("organization_id", orgId);
    if (r.error) return void toast.error(r.error.message);
    await logAudit(null, session.userId, on ? "user.org_added" : "user.org_removed", {
      user_id: userId,
      organization_id: orgId,
    });
    reload();
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle={
          admin
            ? "Users, organizations and verification rules"
            : "Your account and the verification rules in use"
        }
      />
      <div className="space-y-6 p-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Your account</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            <p>
              {session.name} · {session.email}
            </p>
            <p className="text-muted-foreground">
              Roles: {session.roles.map((r) => ROLE_LABEL[r]).join(", ") || "none"} · Organizations:{" "}
              {session.orgs.map((o) => o.name).join(", ") || "none"}
            </p>
          </CardContent>
        </Card>
        {admin && users.data && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Users, roles and organizations</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted text-xs">
                  <tr>
                    <th className="p-2 text-left">User</th>
                    {ROLES.map((r) => (
                      <th key={r} className="p-2 text-left">
                        {ROLE_LABEL[r]}
                      </th>
                    ))}
                    {users.data.orgs.map((o) => (
                      <th key={o.id} className="p-2 text-left">
                        {o.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {users.data.profiles.map((p) => (
                    <tr key={p.id} className="border-b">
                      <td className="p-2">
                        <div className="font-medium">{p.full_name}</div>
                        <div className="text-xs text-muted-foreground">{p.email}</div>
                      </td>
                      {ROLES.map((r) => {
                        const on = users.data.roles.some((x) => x.user_id === p.id && x.role === r);
                        return (
                          <td key={r} className="p-2">
                            <Checkbox
                              aria-label={`${ROLE_LABEL[r]} for ${p.email}`}
                              checked={on}
                              disabled={p.id === session.userId && r === "platform_admin"}
                              onCheckedChange={(v) => toggleRole(p.id, r, !!v)}
                            />
                          </td>
                        );
                      })}
                      {users.data.orgs.map((o) => {
                        const on = users.data.mems.some(
                          (x) => x.user_id === p.id && x.organization_id === o.id,
                        );
                        return (
                          <td key={o.id} className="p-2">
                            <Checkbox
                              aria-label={`${o.name} membership for ${p.email}`}
                              checked={on}
                              onCheckedChange={(v) => toggleOrg(p.id, o.id, !!v)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Verification rules</CardTitle>
            <p className="text-sm text-muted-foreground">
              Fictional, configurable business rules for this demonstration. They are not regulatory
              requirements.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            {(rules.data ?? []).map((r) => (
              <RuleRow
                key={r.id}
                rule={r}
                editable={admin}
                onSaved={reload}
                userId={session.userId}
              />
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function RuleRow({
  rule,
  editable,
  onSaved,
  userId,
}: {
  rule: {
    id: string;
    key: string;
    label: string;
    value: unknown;
    rule_type: string;
    description: string | null;
  };
  editable: boolean;
  onSaved: () => void;
  userId: string;
}) {
  const [v, setV] = useState(JSON.stringify(rule.value));
  async function save() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(v);
    } catch {
      return void toast.error("Value must be valid JSON");
    }
    const r = await supabase
      .from("verification_rules")
      .update({ value: parsed as never, updated_at: new Date().toISOString() })
      .eq("id", rule.id);
    if (r.error) return void toast.error(r.error.message);
    await logAudit(null, userId, "rule.updated", { key: rule.key, from: rule.value, to: parsed });
    toast.success("Rule saved");
    onSaved();
  }
  return (
    <div className="grid gap-2 border-b pb-3 md:grid-cols-[1fr_1.2fr_auto] md:items-start">
      <div>
        <div className="text-sm font-medium">{rule.label}</div>
        <div className="font-mono text-xs text-muted-foreground">
          {rule.key} · {rule.rule_type} rule · {rule.description}
        </div>
      </div>
      <Textarea
        className="min-h-9 font-mono text-xs"
        value={v}
        onChange={(e) => setV(e.target.value)}
        disabled={!editable}
        aria-label={`Value for ${rule.label}`}
      />
      {editable && (
        <Button
          size="sm"
          variant="outline"
          onClick={save}
          disabled={v === JSON.stringify(rule.value)}
        >
          Save
        </Button>
      )}
    </div>
  );
}
