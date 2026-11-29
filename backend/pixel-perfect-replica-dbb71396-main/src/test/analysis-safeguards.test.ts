import { describe, expect, it } from "vitest";
import { applicableRules, assertSafeAgentContext, fraudRetrievalRelevant, validateCaseSources, type RuleSnapshot } from "@/lib/analysis-safeguards";
const scope = { bankOrg: "bank", insuranceOrg: "insurance", bankProduct: "Loan", insuranceProduct: "Cover", asOf: "2026-03-01" };
const rule: RuleSnapshot = { id: "r", key: "max_entry_age", value: { value: 65 }, version: 1, active: true, organization_id: "insurance", product: "Cover", effective_from: "2026-01-01", category: "identity", severity: "high", rule_type: "business", label: "Entry age" };
describe("audit regression safeguards", () => {
  it("uses age 65 before the effective date of the age 70 version", () => expect(applicableRules([rule, { ...rule, version: 2, effective_from: "2026-06-01", value: { value: 70 } }], scope)[0]?.value).toEqual({ value: 65 }));
  it("uses age 70 after the new version becomes effective", () => expect(applicableRules([rule, { ...rule, version: 2, effective_from: "2026-06-01", value: { value: 70 } }], { ...scope, asOf: "2026-07-01" })[0]?.version).toBe(2));
  it("does not apply another organization's rules", () => expect(applicableRules([{ ...rule, organization_id: "other" }], scope)).toEqual([]));
  it("does not apply another insurance product's rules", () => expect(applicableRules([{ ...rule, product: "Other" }], scope)).toEqual([]));
  it("prefers a scoped rule over a global default", () => expect(applicableRules([{ ...rule, id: "global", organization_id: null, product: null, value: { value: 60 } }, rule], scope)[0]?.value).toEqual({ value: 65 }));
  it("does not silently choose conflicting equal-priority configured rules", () => expect(() => applicableRules([rule, { ...rule, id: "other", value: { value: 70 } }], scope)).toThrow("Conflicting"));
  it("does not revive a deactivated historical rule", () => expect(applicableRules([rule, { ...rule, version: 2, active: false }], scope)).toEqual([]));
  it("rejects medical content at the agent payload boundary", () => expect(() => assertSafeAgentContext({ occupation: "Patient name: Test. Diagnosis: asthma" })).toThrow("Sensitive"));
  it("rejects fabricated case document IDs", () => expect(() => validateCaseSources([{ document_id: "fake", file_name: "loan.pdf", page: 1 }], [{ document_id: "d1", file_name: "loan.pdf", page_count: 1 }])).toThrow());
  it("rejects a nonexistent case page", () => expect(() => validateCaseSources([{ file_name: "loan.pdf", page: 2 }], [{ document_id: "d1", file_name: "loan.pdf", page_count: 1 }])).toThrow());
  it("accepts page 1 of the actual loan document", () => expect(() => validateCaseSources([{ document_id: "d1", file_name: "loan.pdf", page: 1 }], [{ document_id: "d1", file_name: "loan.pdf", page_count: 1 }])).not.toThrow());
  it("does not retrieve fraud procedures for an eligibility-only failure", () => expect(fraudRetrievalRelevant([{ service: "insurance", result: "fail" }], [{ metadata: {} }])).toBe(false));
  it("retrieves anti-fraud procedures for conflicting cross-party evidence", () => expect(fraudRetrievalRelevant([{ service: "cross", result: "fail" }], [])).toBe(true));
});