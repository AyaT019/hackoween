import { describe, expect, it } from "vitest";
import { toDate, toNumber, runVerification, type CaseInput } from "@/lib/verification/engine";

function caseInput(): CaseInput {
  const categories = ["identity", "income", "employment", "loan_agreement", "repayment_schedule", "insurance_application", "insurance_policy", "premium_schedule"];
  const documents = categories.map(category => ({ id: category, file_name: `${category}.pdf`, classified_type: category, status: "processed" }));
  const f = (document_id: string, field_key: string, value: string) => ({ document_id, field_key, value, page: 1 });
  return {
    borrower: { full_name: "Alex Audit", id_number: "AUDIT-001", date_of_birth: "1990-01-01" },
    loan: { loan_reference: "L1", amount: 150000, duration_months: 120, start_date: "2026-01-01", end_date: "2035-12-31", declared_income: 4000, employer_name: "Audit Company" },
    insurance: { policy_number: "P1", insured_amount: 150000, coverage_start: "2026-01-01", coverage_end: "2035-12-31", premium_amount: 25, occupation: "Accountant" },
    documents, fields: [
      ...["identity", "insurance_application"].flatMap(d => [f(d, "full_name", "Alex Audit"), f(d, "id_number", "AUDIT-001"), f(d, "date_of_birth", "1990-01-01")]),
      f("income", "monthly_income", "4000"), f("employment", "annual_salary", "48000"),
      ...["income", "employment"].map(d => f(d, "employer_name", "Audit Company")),
      ...["loan_agreement", "repayment_schedule", "insurance_application"].map(d => f(d, "loan_reference", "L1")),
      ...["loan_agreement", "repayment_schedule"].map(d => f(d, "loan_amount", "150000")),
      f("loan_agreement", "loan_duration_months", "120"), f("repayment_schedule", "installment_count", "120"), f("repayment_schedule", "monthly_installment", "1000"),
      ...["insurance_application", "insurance_policy", "premium_schedule"].map(d => f(d, "insured_amount", "150000")),
      ...["insurance_policy", "premium_schedule"].map(d => f(d, "policy_number", "P1")),
      ...["insurance_application", "insurance_policy"].flatMap(d => [f(d, "coverage_start", "2026-01-01"), f(d, "coverage_end", "2035-12-31")]),
      ...["insurance_policy", "premium_schedule"].map(d => f(d, "premium_amount", "25")),
    ],
    healthDeclarationPresent: true,
    rules: { max_debt_ratio: { value: 0.35 }, max_entry_age: { value: 65 }, required_bank_documents: { value: categories.slice(0,5) }, required_insurance_documents: { value: categories.slice(5) } },
  };
}
const outcome = (input: CaseInput, key: string) => runVerification(input).find(r => r.check_key === key)?.result;
describe("fictional deterministic audit scenarios", () => {
  it("passes all checks for a fully documented consistent 150000 TND case", () => expect(runVerification(caseInput()).filter(c => c.result !== "pass")).toEqual([]));
  it("detects an administrative name discrepancy without declaring fraud", () => { const c = caseInput(); c.fields = c.fields.map(f => f.document_id === "insurance_application" && f.field_key === "full_name" ? { ...f, value: "Alex Auditt" } : f); expect(outcome(c,"cross.name")).toBe("fail"); });
  it("flags altered income of 9000 against declared income 4000", () => { const c = caseInput(); c.fields = c.fields.map(f => f.field_key === "monthly_income" ? { ...f, value: "9000" } : f); expect(outcome(c,"bank.income")).toBe("fail"); });
  it("fails the bank affordability check at 1000 / 1000 instead of the 35% limit", () => { const c = caseInput(); if(c.loan) c.loan.declared_income=1000; expect(outcome(c,"bank.debt_ratio")).toBe("warning"); });
  it("fails insurance entry age for birth date 1958-01-01 at 2026-01-01", () => { const c = caseInput(); if(c.borrower) c.borrower.date_of_birth="1958-01-01"; expect(outcome(c,"ins.entry_age")).toBe("fail"); });
  it("detects 150000 TND loan versus 120000 TND insurance", () => { const c = caseInput(); c.fields = c.fields.map(f => f.field_key === "insured_amount" ? { ...f, value: "120000" } : f); expect(outcome(c,"cross.insured_vs_loan")).toBe("fail"); });
  it("permits 80% partial coverage when the configured relationship allows it", () => { const c = caseInput(); c.fields = c.fields.map(f => f.field_key === "insured_amount" ? { ...f, value: "120000" } : f); c.rules["min_insured_to_loan_ratio"]={value:0.8}; expect(outcome(c,"cross.insured_vs_loan")).toBe("pass"); });
  it("reports missing identity evidence instead of assuming consistency", () => { const c = caseInput(); c.fields=[]; expect(outcome(c,"bank.identity_id")).toBe("insufficient"); });
  it("detects changed contents in two income document versions", () => { const c = caseInput(); c.documents.push({id:"income2",file_name:"income-revised.pdf",classified_type:"income",status:"processed"});c.fields.push({document_id:"income2",field_key:"monthly_income",value:"9000",page:1});expect(outcome(c,"bank.income")).toBe("fail"); });
  it("does not parse unavailable financial evidence as zero", () => expect(toNumber("not stated")).toBeNull());
  it("rejects an impossible February date instead of rolling into March", () => expect(toDate("2026-02-30")).toBeNull());
});