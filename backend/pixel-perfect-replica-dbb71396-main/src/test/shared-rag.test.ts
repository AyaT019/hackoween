import { describe, expect, it } from "vitest";
import { PolicyScopeZ, agentRetrievalPlan, assertInstitutionalText, executionSourceRefs, policyQuestion, safeguardInstitutionalAssessment, sourceIsApplicable, validateCitationIds, requirePreservedCitations, type PolicyPassage } from "@/lib/policy-rag";

const passage: PolicyPassage = { chunk_id: "approved-clause-7", document_id: "bank-policy-2", title: "Bank lending policy", version: 3, section: "Clause 7", page: 2, content: "Approved lending requirement", similarity: 0.9, vector_rank: 1, keyword_rank: 1, score: 0.03 };
const scope = { organizationId: "org-bank", product: "Home loan", jurisdiction: "FR", asOf: "2026-11-29" };
const source = { organization_id: "org-bank", product: "Home loan", jurisdiction: "FR", approval_status: "approved", processing_status: "indexed", effective_from: "2026-01-01", expires_on: null };
const requirement = { rule_origin: "institutional" as const, rule_type: "business" as const, rule_reference: "Clause 7", result: "non_compliant", explanation: "An institutional requirement applies", uncertainty: "", policy_citation_ids: [] as string[] };

describe("shared specialized agent retrieval", () => {
  it("accepts preserved original organization UUIDs", () => expect(PolicyScopeZ.safeParse({ ...scope, organizationId: "00000000-0000-0000-0000-0000000000b1" }).success).toBe(true));
  it("rejects malformed organization IDs", () => expect(PolicyScopeZ.safeParse({ ...scope, organizationId: "not-an-id" }).success).toBe(false));
  it("fraud retrieves anti-fraud and regulatory sources when relevant", () => {
    expect(agentRetrievalPlan("fraud")).toEqual([{ topic: "fraud", collections: ["anti_fraud", "regulatory"] }]);
  });
  it("does not retrieve unnecessary fraud policies for deterministic-only cases", () => {
    expect(agentRetrievalPlan("fraud", false)).toEqual([]);
  });
  it("bank and insurance assessments use separate eligibility collections", () => {
    const plan = agentRetrievalPlan("compliance");
    expect(plan.find(p => p.topic === "bank")?.collections).toEqual(["bank_eligibility", "contractual", "regulatory"]);
    expect(plan.find(p => p.topic === "premium")?.collections).toEqual(["insurance_eligibility", "contractual", "regulatory"]);
  });
  it("never composes embedding queries from borrower medical information", () => {
    expect(() => policyQuestion("borrower Alice medical diagnosis")).toThrow("Unsupported policy question");
    expect(policyQuestion("bank")).toBe("bank loan eligibility credit lending requirements financial capacity contractual provisions");
  });
});

describe("authoritative source applicability", () => {
  it("allows approved in-force sources for the exact organization scope", () => expect(sourceIsApplicable(source, scope)).toBe(true));
  it("rejects another organization", () => expect(sourceIsApplicable({ ...source, organization_id: "org-other" }, scope)).toBe(false));
  it("rejects another jurisdiction", () => expect(sourceIsApplicable({ ...source, jurisdiction: "GB" }, scope)).toBe(false));
  it("rejects another product", () => expect(sourceIsApplicable({ ...source, product: "Car loan" }, scope)).toBe(false));
  it.each(["draft", "pending_approval", "rejected", "superseded", "revoked"])("rejects %s as an authoritative source", status => expect(sourceIsApplicable({ ...source, approval_status: status }, scope)).toBe(false));
  it("rejects future versions", () => expect(sourceIsApplicable({ ...source, effective_from: "2026-11-30" }, scope)).toBe(false));
  it("rejects expired sources", () => expect(sourceIsApplicable({ ...source, expires_on: "2026-11-28" }, scope)).toBe(false));
  it("rejects unindexed sources", () => expect(sourceIsApplicable({ ...source, processing_status: "uploaded" }, scope)).toBe(false));
});

describe("evidence and responsibility safeguards", () => {
  it("returns insufficient evidence instead of inventing an institutional requirement", () => {
    const result = safeguardInstitutionalAssessment([requirement], []);
    expect(result[0]?.result).toBe("insufficient_evidence");
    expect(result[0]?.policy_citations).toEqual([]);
  });
  it("does not let an invented policy masquerade as a deterministic rule", () => {
    expect(safeguardInstitutionalAssessment([{ ...requirement, rule_origin: "deterministic" }], [], ["known_check"])[0]?.result).toBe("insufficient_evidence");
  });
  it("keeps a real deterministic result without unnecessary retrieval", () => {
    expect(safeguardInstitutionalAssessment([{ ...requirement, rule_origin: "deterministic", rule_reference: "known_check" }], [], ["known_check"])[0]?.result).toBe("non_compliant");
  });
  it("binds authoritative conclusions to actual retrieved chunks", () => {
    expect(safeguardInstitutionalAssessment([{ ...requirement, policy_citation_ids: [passage.chunk_id] }], [passage])[0]?.policy_citations[0]).toMatchObject({ document_id: "bank-policy-2", version: 3, section: "Clause 7" });
  });
  it("rejects hallucinated citations", () => expect(() => validateCitationIds(["invented"], [passage])).toThrow());
  it("prevents explanation from adding an independent source to an upstream finding", () => expect(() => requirePreservedCitations(["another-chunk"], validateCitationIds([passage.chunk_id], [passage]))).toThrow());
  it("records chunk IDs and source versions in execution references", () => expect(executionSourceRefs([passage])).toEqual([{ chunk_id: "approved-clause-7", document_id: "bank-policy-2", version: 3, section: "Clause 7" }]));
  it("rejects sensitive medical records before indexing or retrieving", () => expect(() => assertInstitutionalText("Patient name: Alice. Diagnosis: asthma.")).toThrow("Sensitive borrower or medical records"));
  it("allows general institutional coverage conditions", () => expect(() => assertInstitutionalText("Clause 7: Coverage requirements and approved insurance eligibility conditions.")).not.toThrow());
});