import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertInstitutionalText, PolicyScopeZ } from "@/lib/policy-rag";

export const ingestPolicyFn = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ documentId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("knowledge_documents").select("id,organization_id,storage_path,mime_type").eq("id", data.documentId).single();
    if (r.error || !r.data) throw new Error("Policy not found or access denied.");
    const permission = await context.supabase.rpc("is_org_admin", { _org: r.data.organization_id });
    if (permission.error || !permission.data) throw new Error("Only an organization administrator can index policies.");
    if (!r.data.storage_path.startsWith(r.data.organization_id + "/")) throw new Error("Invalid policy original reference.");
    const file = await context.supabase.storage.from("policy-library").download(r.data.storage_path);
    if (file.error || !file.data) throw new Error("Original policy is unavailable or access denied.");
    const { ingestPolicy } = await import("./server/policy-rag.server");
    return ingestPolicy(r.data.id, file.data, r.data.mime_type, context.userId);
  });
export const searchPolicyFn = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ scope: PolicyScopeZ, query: z.string().trim().min(3).max(500), keywordOnly: z.boolean().default(false) }).parse(d))
  .handler(async ({ data, context }) => {
    assertInstitutionalText(data.query);
    const permission = await context.supabase.rpc("can_read_policy_org", { _org: data.scope.organizationId });
    if (permission.error || !permission.data) throw new Error("Policy library access denied.");
    const { searchPolicies } = await import("./server/policy-rag.server");
    return searchPolicies(context.supabase, data.scope, data.query, data.keywordOnly);
  });
export const policySourceFn = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator(d => z.object({ documentId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const doc = await context.supabase.from("knowledge_documents").select("storage_path").eq("id", data.documentId).single();
    if (doc.error || !doc.data) throw new Error("Source policy not found or access denied.");
    const result = await context.supabase.storage.from("policy-library").createSignedUrl(doc.data.storage_path, 300);
    if (result.error || !result.data) throw new Error("Source policy could not be opened.");
    return result.data.signedUrl;
  });



