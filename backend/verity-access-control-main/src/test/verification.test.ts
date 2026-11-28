import { describe, expect, it } from "vitest";
import { ageAt, monthsBetween, runVerification, type CaseInput } from "@/lib/verification/engine";

const rules = {
  min_entry_age: { value: 18 },
  max_entry_age: { value: 65 },
  max_age_at_coverage_end: { value: 75 },
  min_insured_to_loan_ratio: { value: 1 },
  amount_tolerance_pct: { value: 1 },
  income_tolerance_pct: { value: 5 },
  coverage_duration_tolerance_months: { value: 1 },
  max_debt_ratio: { value: 0.35 },
  excluded_occupations: { value: ["offshore diver"] },
  required_bank_documents: { value: ["identity", "loan_agreement"] },
  required_insurance_documents: { value: ["insurance_application", "insurance_policy"] },
  premium_rate_range: { min_pct: 0.005, max_pct: 0.05 },
};
const docs = [
  { id: "d1", file_name: "id.png", classified_type: "identity", status: "processed" },
  { id: "d2", file_name: "loan.pdf", classified_type: "loan_agreement", status: "processed" },
  { id: "d3", file_name: "app.pdf", classified_type: "insurance_application", status: "processed" },
  { id: "d4", file_name: "cert.pdf", classified_type: "insurance_policy", status: "processed" },
];
const f = (document_id: string, field_key: string, value: string) => ({
  document_id,
  field_key,
  value,
  page: 1,
});
const base = (): CaseInput => ({
  borrower: { full_name: "Claire Martin", id_number: "FR-ID-1", date_of_birth: "1985-04-12" },
  loan: {
    loan_reference: "L1",
    amount: 250000,
    duration_months: 240,
    start_date: "2026-03-01",
    end_date: "2046-02-28",
    declared_income: 5200,
    employer_name: "Lumen",
  },
  insurance: {
    policy_number: "P1",
    insured_amount: 250000,
    coverage_start: "2026-03-01",
    coverage_end: "2046-02-28",
    premium_amount: 41.67,
    occupation: "Architect",
  },
  documents: docs,
  fields: [
    f("d1", "full_name", "CLAIRE MARTIN"),
    f("d1", "id_number", "FR-ID-1"),
    f("d1", "date_of_birth", "1985-04-12"),
    f("d2", "loan_amount", "250000"),
    f("d2", "loan_reference", "L1"),
    f("d3", "full_name", "Claire Martin"),
    f("d3", "id_number", "FRID1"),
    f("d3", "date_of_birth", "1985-04-12"),
    f("d3", "loan_reference", "L1"),
    f("d4", "insured_amount", "250000"),
  ],
  rules,
  healthDeclarationPresent: true,
});
const get = (r: ReturnType<typeof runVerification>, k: string) => r.find((c) => c.check_key === k)!;

describe("verification engine", () => {
  it("computes ages and inclusive coverage months", () => {
    expect(ageAt("1964-02-14", "2026-06-01")).toBe(62);
    expect(monthsBetween("2026-03-01", "2046-02-28")).toBe(240);
  });
  it("passes a consistent case with normalized name and id comparisons", () => {
    const r = runVerification(base());
    expect(r.filter((c) => c.result === "fail")).toEqual([]);
    expect(get(r, "cross.name").result).toBe("pass");
  });
  it("flags an identity discrepancy between bank and insurance", () => {
    const i = base();
    i.fields[0] = f("d1", "full_name", "Claire Martins");
    expect(get(runVerification(i), "cross.name").result).toBe("fail");
  });
  it("fails when insured amount is below the loan amount ratio", () => {
    const i = base();
    i.fields[9] = f("d4", "insured_amount", "240000");
    expect(get(runVerification(i), "cross.insured_vs_loan").result).toBe("fail");
  });
  it("accepts amounts within the configured tolerance", () => {
    const i = base();
    i.fields[9] = f("d4", "insured_amount", "248000");
    expect(get(runVerification(i), "cross.insured_vs_loan").result).toBe("pass");
  });
  it("fails age at coverage end above the limit and excluded occupations", () => {
    const i = base();
    i.borrower!.date_of_birth = "1964-02-14";
    i.insurance!.coverage_end = "2051-05-31";
    i.insurance!.occupation = "Offshore Diver";
    const r = runVerification(i);
    expect(get(r, "ins.end_age").result).toBe("fail");
    expect(get(r, "ins.occupation").result).toBe("fail");
  });
  it("reports missing required documents and health declaration", () => {
    const i = base();
    i.documents = docs.filter((d) => d.classified_type !== "insurance_policy");
    i.healthDeclarationPresent = false;
    const r = runVerification(i);
    expect(get(r, "ins.required_docs").result).toBe("fail");
    expect(get(r, "ins.health_declaration").result).toBe("fail");
  });
  it("marks a comparison insufficient when only one source exists", () => {
    const i = base();
    i.fields = [];
    expect(get(runVerification(i), "bank.identity_id").result).toBe("insufficient");
  });
});
