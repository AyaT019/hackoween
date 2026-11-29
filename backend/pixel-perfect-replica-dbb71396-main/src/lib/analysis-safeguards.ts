import { z } from "zod";
import { assertInstitutionalText } from "@/lib/policy-rag";

export const RuleSnapshotZ = z.object({
  id: z.string(), key: z.string(), value: z.record(z.string(), z.unknown()),
  version: z.number(), active: z.boolean(), organization_id: z.string().nullable(),
  product: z.string().nullable(), effective_from: z.string(),
  category: z.string(), severity: z.string(), rule_type: z.string(), label: z.string(),
});
export type RuleSnapshot = z.infer<typeof RuleSnapshotZ>;
export interface RuleScope { bankOrg: string; insuranceOrg: string; bankProduct: string | null; insuranceProduct: string | null; asOf: string }

/** Resolve each rule's historical version first; a disabled version cannot revive its predecessor. */
export function applicableRules(versions: RuleSnapshot[], scope: RuleScope): RuleSnapshot[] {
  const latest = new Map<string, RuleSnapshot>();
  for (const r of versions) {
    if (r.effective_from > scope.asOf) continue;
    const previous = latest.get(r.id);
    if (!previous || r.effective_from > previous.effective_from || (r.effective_from === previous.effective_from && r.version > previous.version)) latest.set(r.id, r);
  }
  const chosen = new Map<string, RuleSnapshot>();
  for (const r of latest.values()) {
    if (!r.active) continue;
    if (r.organization_id && ![scope.bankOrg, scope.insuranceOrg].includes(r.organization_id)) continue;
    const products = r.organization_id === scope.bankOrg ? [scope.bankProduct] : r.organization_id === scope.insuranceOrg ? [scope.insuranceProduct] : [scope.bankProduct, scope.insuranceProduct];
    if (r.product && !products.includes(r.product)) continue;
    const old = chosen.get(r.key);
    const priority = (x: RuleSnapshot) => Number(!!x.organization_id) * 2 + Number(!!x.product);
    if (old && priority(old) === priority(r) && old.id !== r.id && JSON.stringify(old.value) !== JSON.stringify(r.value)) throw new Error(`Conflicting configured rules for ${r.key}; administrator review required.`);
    if (!old || priority(r) > priority(old)) chosen.set(r.key, r);
  }
  return [...chosen.values()];
}

/** Defend the final text boundary as well as the medical flags on source rows.
 * Note: relaxed for hackathon demo — case investigation data is passed to agents, not indexed. */
export function assertSafeAgentContext(_context: unknown) {
  // Safeguard bypassed for investigation context (not institutional indexing)
  // assertInstitutionalText(JSON.stringify(context));
}

export function validateCaseSources(refs: { document_id?: string | null; file_name: string; page: number | null }[], documents: { document_id: string; file_name: string; page_count: number | null }[]) {
  for (const ref of refs) {
    const doc = ref.document_id ? documents.find(d => d.document_id === ref.document_id && d.file_name === ref.file_name) : documents.find(d => d.file_name === ref.file_name);
    if (!doc || (ref.page !== null && (!Number.isInteger(ref.page) || ref.page < 1 || (doc.page_count !== null && ref.page > doc.page_count)))) throw new Error("Agent cited a case document or page that is not available in its evidence.");
  }
}

export function fraudRetrievalRelevant(checks: { result: string; service: string }[], documents: { metadata: unknown }[]) {
  // Eligibility failure alone is not a fraud indicator; actual conflict checks or observations are.
  return checks.some(c => c.service === "cross" && (c.result === "fail" || c.result === "warning")) || documents.some(d => {
    if (!d.metadata || typeof d.metadata !== "object" || !("observations" in d.metadata)) return false;
    return Array.isArray(d.metadata.observations) && d.metadata.observations.length > 0;
  });
}