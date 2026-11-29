// Canonical extracted-field keys shared by extraction, verification and UI.
export const FIELD_KEYS = [
  "full_name",
  "id_number",
  "date_of_birth",
  "employer_name",
  "occupation",
  "monthly_income",
  "annual_salary",
  "loan_reference",
  "loan_amount",
  "loan_duration_months",
  "loan_start_date",
  "loan_end_date",
  "monthly_installment",
  "installment_count",
  "policy_number",
  "insured_amount",
  "coverage_start",
  "coverage_end",
  "premium_amount",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export const DOC_TYPES = [
  "identity",
  "income",
  "employment",
  "loan_agreement",
  "repayment_schedule",
  "insurance_application",
  "insurance_policy",
  "premium_schedule",
  "other",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const DOC_TYPE_LABEL: Record<string, string> = {
  identity: "Identity document",
  income: "Proof of income",
  employment: "Employment certificate",
  loan_agreement: "Loan agreement",
  repayment_schedule: "Repayment schedule",
  insurance_application: "Insurance application",
  insurance_policy: "Insurance certificate / policy",
  premium_schedule: "Premium schedule",
  other: "Other / supporting",
  medical: "Medical supporting document",
};

export const UPLOAD_CATEGORIES = [
  { value: "identity", side: "bank" },
  { value: "income", side: "bank" },
  { value: "employment", side: "bank" },
  { value: "loan_agreement", side: "bank" },
  { value: "repayment_schedule", side: "bank" },
  { value: "insurance_application", side: "insurance" },
  { value: "insurance_policy", side: "insurance" },
  { value: "premium_schedule", side: "insurance" },
  { value: "other", side: "insurance" },
  { value: "medical", side: "insurance" },
] as const;

export function fieldGroup(key: string): string {
  if (["full_name", "id_number", "date_of_birth", "occupation", "employer_name"].includes(key))
    return "borrower";
  if (["loan_reference", "installment_count"].includes(key)) return "bank";
  if (key === "policy_number") return "insurance";
  if (key.includes("date") || key.startsWith("coverage_")) return "dates";
  return "financial";
}
export const FIELD_LABEL = (k: string) =>
  k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
