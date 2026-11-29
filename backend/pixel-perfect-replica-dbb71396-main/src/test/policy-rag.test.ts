import { describe, expect, it } from "vitest";
import { chunkPolicy, policyQuestion, recallAtK, validateCitationIds, requirePreservedCitations, type PolicyPassage } from "@/lib/policy-rag";
const passage: PolicyPassage = { chunk_id: "c1", document_id: "d1", title: "Fictional policy", version: 2, section: "Clause 4", page: 3, content: "Coverage", similarity: 0.8, vector_rank: 1, keyword_rank: null, score: 0.01 };
describe("policy RAG safeguards", () => {
  it("keeps a clause with its exceptions and table across pages", () => {
    const chunks = chunkPolicy([{ page: 1, text: "# Clause 4 Coverage\nCoverage equals principal.\n| loan | cover |\n| 100 | 100 |" }, { page: 2, text: "Exception: co-borrowers may split coverage.\n# Clause 5 Age\nEntry age must not exceed 65 years." }]);
    expect(chunks).toHaveLength(2); expect(chunks[0]?.content).toContain("Exception: co-borrowers"); expect(chunks[0]?.page_end).toBe(2);
  });
  it("rejects empty/scanned text instead of fake ingestion", () => expect(() => chunkPolicy([{ page: 1, text: "" }])).toThrow());
  it("rejects an oversized clause instead of arbitrary splitting", () => expect(() => chunkPolicy([{ page: 1, text: "# Clause 1\n" + "x".repeat(18001) }])).toThrow());
  it("rejects citations not actually retrieved", () => expect(() => validateCitationIds(["invented"], [passage])).toThrow());
  it("constructs citations from authoritative metadata", () => expect(validateCitationIds(["c1"], [passage])[0]).toMatchObject({ document_id: "d1", version: 2, page: 3, source_type: "policy" }));
  it("requires explanation to preserve policy citations", () => expect(() => requirePreservedCitations([], validateCitationIds(["c1"], [passage]))).toThrow());
  it("constructs only safe fixed-topic embedding queries", () => expect(() => policyQuestion("borrower name and health")).toThrow());
  it("calculates concrete recall at K", () => expect(recallAtK(["c1", "c2", "c3"], ["c1", "c3"], 2)).toBe(0.5));
});import { bindRequirementCitations } from "@/lib/policy-rag";
describe("compliance citation binding", () => {
  const p: PolicyPassage = { chunk_id: "c1", document_id: "d1", title: "Fictional policy", version: 2, section: "Clause 4", page: 3, content: "Coverage", similarity: 0.8, vector_rank: 1, keyword_rank: null, score: 0.01 };
  it("rejects a regulatory requirement with no retrieved passage", () => expect(() => bindRequirementCitations([{ rule_type: "regulatory" as const, policy_citation_ids: [] }], [p])).toThrow());
  it("rejects a citation id that was not retrieved", () => expect(() => bindRequirementCitations([{ rule_type: "business" as const, policy_citation_ids: ["x"] }], [p])).toThrow());
  it("attaches authoritative citation metadata", () => expect(bindRequirementCitations([{ rule_type: "regulatory" as const, policy_citation_ids: ["c1"] }], [p])[0]?.policy_citations[0]).toMatchObject({ document_id: "d1", version: 2, section: "Clause 4" }));
});
