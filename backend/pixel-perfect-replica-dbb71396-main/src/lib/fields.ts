// Canonical extracted-field keys shared by extraction, verification and UI.
// Aligned with Bank-Only Policy (PersonalLoan Standard) & Insurer-Only Policy (LoanShield Basic).
export const FIELD_KEYS = [
  // Shared / Common
  "full_name",
  "id_number",
  "date_of_birth",
  "occupation",
  // Bank-Only (Generic Bank — PersonalLoan Standard)
  "id_type",
  "nationality",
  "employer_name",
  "monthly_income",
  "net_monthly_income",
  "gross_monthly_income",
  "declared_monthly_income",
  "annual_salary",
  "pay_period_end",
  "contract_type",
  "employment_start_date",
  "bank_iban",
  "loan_reference",
  "loan_amount",
  "loan_duration_months",
  "loan_start_date",
  "loan_end_date",
  "loan_purpose",
  "existing_monthly_debts",
  "monthly_installment",
  "installment_count",
  // Insurer-Only (Generic Insurance Co. — LoanShield Basic)
  "policy_number",
  "insured_amount",
  "coverage_start",
  "coverage_end",
  "premium_amount",
  "height_cm",
  "weight_kg",
  "bmi",
  "smoker",
  "has_chronic_condition",
  "has_hospitalization_5y",
  "has_dangerous_activity",
  "signature_present",
  "date_signed",
] as const;
export type FieldKey = (typeof FIELD_KEYS)[number];

export const DOC_TYPES = [
  "identity",
  "payslip",
  "income",
  "employment",
  "loan_application",
  "loan_agreement",
  "repayment_schedule",
  "bank_statement",
  "health_questionnaire",
  "health_declaration",
  "insurance_application",
  "insurance_policy",
  "premium_schedule",
  "other",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const DOC_TYPE_LABEL: Record<string, string> = {
  identity: "Identity document",
  payslip: "Payslip / Salary slip",
  income: "Proof of income",
  employment: "Employment certificate",
  loan_application: "Loan application",
  loan_agreement: "Loan agreement",
  repayment_schedule: "Repayment schedule",
  bank_statement: "Bank statement",
  health_questionnaire: "Health questionnaire",
  health_declaration: "Health declaration",
  insurance_application: "Insurance application",
  insurance_policy: "Insurance certificate / policy",
  premium_schedule: "Premium schedule",
  other: "Other / supporting",
  medical: "Medical supporting document",
};

export const UPLOAD_CATEGORIES = [
  { value: "identity", side: "shared" },
  { value: "payslip", side: "bank" },
  { value: "income", side: "bank" },
  { value: "employment", side: "bank" },
  { value: "loan_application", side: "bank" },
  { value: "loan_agreement", side: "bank" },
  { value: "repayment_schedule", side: "bank" },
  { value: "bank_statement", side: "bank" },
  { value: "health_questionnaire", side: "insurance" },
  { value: "health_declaration", side: "insurance" },
  { value: "insurance_application", side: "insurance" },
  { value: "insurance_policy", side: "insurance" },
  { value: "premium_schedule", side: "insurance" },
  { value: "other", side: "shared" },
  { value: "medical", side: "insurance" },
] as const;

export const BANK_ONLY_FIELDS = new Set<string>([
  "id_type",
  "nationality",
  "employer_name",
  "monthly_income",
  "net_monthly_income",
  "gross_monthly_income",
  "declared_monthly_income",
  "annual_salary",
  "pay_period_end",
  "contract_type",
  "employment_start_date",
  "bank_iban",
  "loan_reference",
  "loan_amount",
  "loan_duration_months",
  "loan_start_date",
  "loan_end_date",
  "loan_purpose",
  "existing_monthly_debts",
  "monthly_installment",
  "installment_count",
]);

export const INSURER_ONLY_FIELDS = new Set<string>([
  "policy_number",
  "insured_amount",
  "coverage_start",
  "coverage_end",
  "premium_amount",
  "height_cm",
  "weight_kg",
  "bmi",
  "smoker",
  "has_chronic_condition",
  "has_hospitalization_5y",
  "has_dangerous_activity",
  "signature_present",
  "date_signed",
]);

export function fieldGroup(key: string): string {
  if (["full_name", "id_number", "date_of_birth", "occupation"].includes(key))
    return "borrower";
  if (BANK_ONLY_FIELDS.has(key)) return "bank";
  if (INSURER_ONLY_FIELDS.has(key)) return "insurance";
  return "financial";
}
export const FIELD_LABEL = (k: string) =>
  k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
