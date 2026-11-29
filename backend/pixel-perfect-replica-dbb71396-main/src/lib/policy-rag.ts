import { z } from "zod";

export const EMBEDDING_MODEL = "google/gemini-embedding-2" as const;
export const EMBEDDING_DIMENSIONS = 768;
export const KNOWLEDGE_COLLECTIONS = ["anti_fraud", "bank_eligibility", "insurance_eligibility", "regulatory", "contractual"] as const;
export type KnowledgeCollection = typeof KNOWLEDGE_COLLECTIONS[number];
export const COLLECTION_LABELS: Record<KnowledgeCollection, string> = {
  anti_fraud: "Anti-fraud", bank_eligibility: "Bank eligibility", insurance_eligibility: "Insurance eligibility", regulatory: "Regulatory", contractual: "Contractual",
};
export const PolicyScopeZ = z.object({
  organizationId: z.string().regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i), product: z.string().trim().min(1),
  jurisdiction: z.string().trim().min(1), asOf: z.iso.date(),
  collections: z.array(z.enum(KNOWLEDGE_COLLECTIONS)).optional(),
});
export type PolicyScope = z.infer<typeof PolicyScopeZ>;
export interface PolicyPassage {
  chunk_id: string; document_id: string; title: string; version: number;
  section: string; page: number | null; content: string; similarity: number;
  vector_rank: number | null; keyword_rank: number | null; score: number;
  organization_id?: string; collection?: string; product?: string; jurisdiction?: string; document_type?: string;
}
export interface PolicyCitation {
  source_type: "policy"; chunk_id: string; document_id: string; title: string;
  version: number; section: string; page: number | null; excerpt?: string;
}
export type PolicyPage = { page: number | null; text: string };
export type PolicyChunk = { section: string; page: number | null; page_end: number | null; content: string };

/** Keep an entire headed clause, its exceptions and tables together, including across page boundaries.
 * Very large indivisible clauses fail visibly rather than silently truncating contractual context. */
export function chunkPolicy(pages: PolicyPage[]): PolicyChunk[] {
  const chunks: PolicyChunk[] = [];
  let current: PolicyChunk | null = null;
  for (const page of pages) {
    for (const line of page.text.replace(/\r\n/g, "\n").split("\n")) {
      const heading = line.match(/^(#{1,6})\s+(.+)$/) ?? line.match(/^((?:Section|Article|Clause)\s+[\w.()-]+[\s:–—-]+)(.+)$/i);
      if (heading) {
        if (current?.content.trim()) chunks.push(current);
        current = { section: line.replace(/^#+\s*/, "").trim(), page: page.page, page_end: page.page, content: line + "\n" };
      } else {
        current ??= { section: "Document introduction", page: page.page, page_end: page.page, content: "" };
        current.content += line + "\n";
        current.page_end = page.page;
      }
    }
  }
  if (current?.content.trim()) chunks.push(current);
  for (const chunk of chunks) {
    chunk.content = chunk.content.trim();
    if (chunk.content.length > 18000) throw new Error("A policy section exceeds 18,000 characters. Supply a sectioned original or split at a contractual subheading.");
  }
  if (!chunks.length || chunks.every(c => c.content.length < 30)) throw new Error("No readable policy text. Scanned policies require a reviewed text transcription.");
  return chunks;
}

export function citationFor(p: PolicyPassage): PolicyCitation {
  return { source_type: "policy", chunk_id: p.chunk_id, document_id: p.document_id, title: p.title, version: p.version, section: p.section, page: p.page, excerpt: p.content.replace(/\s+/g, " ").slice(0, 280) };
}
export function validateCitationIds(ids: string[], passages: PolicyPassage[]): PolicyCitation[] {
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate policy citations.");
  return ids.map(id => {
    const p = passages.find(p => p.chunk_id === id);
    if (!p) throw new Error("AI cited a policy passage that was not retrieved.");
    return citationFor(p);
  });
}
export function requirePreservedCitations(ids: string[], citations: PolicyCitation[]) {
  const expected = citations.map(c => c.chunk_id).sort();
  if (JSON.stringify([...ids].sort()) !== JSON.stringify(expected)) throw new Error("Explanation changed or omitted policy citations.");
}
/** Never send names, identifiers, income, health content or raw borrower documents to embeddings. */
export function policyQuestion(topic: string): string {
  const questions: Record<string, string> = {
    coverage: "insured amount loan principal minimum insurance coverage contractual requirement",
    age: "maximum entry age age at coverage expiration eligibility insurance conditions",
    documents: "required identity payslip loan agreement insurance application supporting documents",
    premium: "premium calculation frequency occupation exclusions insurance eligibility",
    fraud: "fraud indicators anti fraud procedures investigation rules document integrity verification",
    bank: "bank loan eligibility credit lending requirements financial capacity contractual provisions",
    regulation: "applicable regulatory requirements contractual provisions eligibility",
  };
  const question = questions[topic];
  if (!question) throw new Error("Unsupported policy question.");
  return question;
}

export function recallAtK(retrieved: string[], expected: string[], k: number): number {
  if (!expected.length) return retrieved.length ? 0 : 1;
  return expected.filter(id => retrieved.slice(0, k).includes(id)).length / expected.length;
}
/** Binds AI-chosen citation ids to retrieved passages. A requirement labelled regulatory must cite
 * at least one retrieved approved passage, otherwise the output is rejected rather than trusted. */
export function bindRequirementCitations<T extends { rule_type: "business" | "regulatory"; policy_citation_ids: string[] }>(
  requirements: T[], passages: PolicyPassage[],
): (T & { policy_citations: PolicyCitation[] })[] {
  return requirements.map(r => {
    const policy_citations = validateCitationIds(r.policy_citation_ids, passages);
    if (r.rule_type === "regulatory" && !policy_citations.length) throw new Error("A regulatory requirement was not supported by a retrieved policy passage.");
    return { ...r, policy_citations };
  });
}

/** Queries are composed from institutional topics, never borrower fields or medical information. */
export function agentRetrievalPlan(agent: "fraud" | "compliance", relevant = true) {
  if (agent === "fraud") return relevant ? [{ topic: "fraud", collections: ["anti_fraud", "regulatory"] as KnowledgeCollection[] }] : [];
  return [
    { topic: "bank", collections: ["bank_eligibility", "contractual", "regulatory"] as KnowledgeCollection[] },
    ...["coverage", "age", "documents", "premium"].map(topic => ({ topic, collections: ["insurance_eligibility", "contractual", "regulatory"] as KnowledgeCollection[] })),
  ];
}

export function sourceIsApplicable(source: { organization_id: string; product: string; jurisdiction: string; approval_status: string; processing_status: string; effective_from: string; expires_on: string | null }, scope: PolicyScope) {
  return source.organization_id === scope.organizationId && source.product === scope.product && source.jurisdiction === scope.jurisdiction && source.approval_status === "approved" && source.processing_status === "indexed" && source.effective_from <= scope.asOf && (!source.expires_on || source.expires_on >= scope.asOf);
}

export function executionSourceRefs(passages: PolicyPassage[]) {
  return passages.map(p => ({ chunk_id: p.chunk_id, document_id: p.document_id, version: p.version, section: p.section }));
}

/** Institutional indexing never accepts identifiable clinical/borrower health records. */
export function assertInstitutionalText(text: string) {
  if (/(?:patient\s*(?:name|id|record)|medical\s*(?:record|report)|diagnosis\s*:|health\s*declaration\s*:|borrower\s*(?:medical|health)|date\s+of\s+birth\s*:)/i.test(text)) throw new Error("Sensitive borrower or medical records cannot be indexed in institutional knowledge.");
}

export function safeguardInstitutionalAssessment<T extends { rule_origin: "deterministic" | "institutional"; rule_type: "business" | "regulatory"; rule_reference: string; result: string; explanation: string; uncertainty: string; policy_citation_ids: string[] }>(requirements: T[], passages: PolicyPassage[], deterministicReferences: string[] = []) {
  return requirements.map(r => {
    const citations = validateCitationIds(r.policy_citation_ids, passages);
    if (((r.rule_origin === "institutional" || r.rule_type === "regulatory") && !citations.length) || (r.rule_origin === "deterministic" && !deterministicReferences.includes(r.rule_reference))) return { ...r, result: "insufficient_evidence", explanation: "No applicable approved institutional source was retrieved for this requirement.", uncertainty: "Institutional evidence is unavailable.", policy_citations: citations };
    return { ...r, policy_citations: citations };
  });
}
