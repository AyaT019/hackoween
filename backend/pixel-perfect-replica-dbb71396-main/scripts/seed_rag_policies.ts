import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { ingestPolicy } from "../src/lib/server/policy-rag.server";

for (const line of readFileSync(".env", "utf8").split("\n")) {
  const t = line.trim();
  if (!t || t.startsWith("#")) continue;
  const i = t.indexOf("=");
  if (i > 0) process.env[t.slice(0, i).trim()] = t.slice(i + 1).trim().replace(/^["']|["']$/g, "");
}

const admin = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
const SYSTEM_ACTOR = "00000000-0000-0000-0000-000000000000";
const BANK_ORG_ID = "11111111-1111-1111-1111-111111111111";
const INSURER_ORG_ID = "22222222-2222-2222-2222-222222222222";

const POLICY_VERSION = 2;

const POLICIES = [
  {
    orgId: BANK_ORG_ID,
    title: "Generic Bank — PersonalLoan Standard Policy",
    seriesKey: "bank-credit-policy",
    product: "borrower_loan",
    collection: "bank_eligibility",
    documentType: "policy",
    fileName: "bank-credit-policy.md",
    content: `# Bank-Only Underwriting Policy — Generic Bank (PersonalLoan Standard)

## Section 1: Loan & Debt-to-Income Rules
- Product: PersonalLoan Standard (annual fixed interest rate 4.5% for demo).
- DEBT_RATIO_HIGH (warning/orange): Total monthly debt (monthly installment + existing monthly debts) divided by net monthly income must not exceed 35% (0.35). Between 35% and 45% requires review.
- DEBT_RATIO_CRITICAL (fail/red): Total monthly debt above 45% (0.45) of net monthly income exceeds the hard limit and is ineligible.
- LOAN_TO_INCOME_HIGH (warning/orange): Loan amount must not exceed 6x annual net income (net_monthly_income * 12).
- INCOME_TOO_LOW (fail/red): Net monthly income below 1,000 is ineligible.

## Section 2: Income & Cross-Document Consistency
- INCOME_MISMATCH_MINOR (warning/orange): Gap between declared monthly income and verified payslip net monthly income between 5% and 15% requires review.
- INCOME_MISMATCH_MAJOR (fail/red): Gap between declared monthly income and payslip net monthly income above 15% is a major discrepancy / potential fraud indicator.
- EMPLOYER_MISMATCH (warning/orange): Employer on the payslip differs from the employer declared on the loan application.
- CONTRACT_TYPE_MISMATCH (warning/orange): Contract type differs between the payslip and the loan application.
- PAYSLIP_NET_GROSS_ODD (warning/orange): Net-to-gross income ratio below 0.60 or above 0.95 is unusual and requires payslip verification.

## Section 3: Employment, KYC & Document Completeness
- CONTRACT_NOT_ACCEPTED (fail/red): Accepted contract types are permanent, fixed_term, civil_servant, and self_employed.
- SENIORITY_TOO_SHORT (warning/orange): Minimum seniority is 6 months (permanent), 12 months (fixed_term), 0 months (civil_servant), and 24 months (self_employed).
- BANK_DOC_MISSING (fail/red): Required bank documents include national ID, payslip (max age 90 days), employment certificate, loan agreement, and repayment schedule.
- PAYSLIP_TOO_OLD (warning/orange): Payslip older than 90 days is stale.
- ID_EXPIRING_SOON (warning/orange): Identity document must have at least 30 remaining days after loan start date.
- ID_TYPE_NOT_ACCEPTED (warning/orange): Accepted ID types are national_id, passport, and residence_permit.`,
  },
  {
    orgId: INSURER_ORG_ID,
    title: "Generic Insurance Co. — LoanShield Basic Policy",
    seriesKey: "insurance-eligibility-policy",
    product: "borrower_insurance",
    collection: "insurance_eligibility",
    documentType: "policy",
    fileName: "insurance-eligibility-policy.md",
    content: `# Insurer-Only Eligibility Policy — Generic Insurance Co. (LoanShield Basic)

## Article 1: Coverage, Age & Document Completeness
- Product: LoanShield Basic (covers death and total permanent disability; insured capital equals outstanding loan within 1% tolerance).
- AGE_ABOVE_MAX_AT_SUBSCRIPTION (fail/red): Maximum age at subscription is 65 years; maximum age at loan/coverage end is 75 years.
- INSURER_DOC_MISSING (fail/red): Required insurer documents include insurance application, insurance policy, premium schedule, and a completed health questionnaire / health declaration.
- SIGNATURE_MISSING_HEALTH (fail/red): The health questionnaire must be signed; missing signature is invalid.

## Article 2: Medical Underwriting & BMI Rules
- Questionnaire-only eligibility (no medical exam): loan amount <= 150,000, age <= 50, and all health answers "no".
- MEDICAL_EXAM_REQUIRED (warning/orange): Loan amount above 150,000 or age at subscription above 50 exceeds the questionnaire-only limit and requires a medical exam.
- BMI_REVIEW (warning/orange): Automatic BMI acceptance is 17 to 30. BMI between 30 and 40 requires underwriter review.
- BMI_REFER (fail/red): BMI below 17 or above 40 requires referral to the medical officer.
- MEDICAL_DECLARATION (warning/orange): Any declared chronic condition, hospitalization in the last 5 years, or dangerous activity requires full medical review. Smoker surcharge is +50% on premium.
- QUESTIONNAIRE_DATE_INCONSISTENT (warning/orange): Health questionnaire signed date cannot be in the future or more than 180 days (6 months) before the loan start date.`,
  },
  {
    orgId: BANK_ORG_ID,
    title: "Institutional Anti-Fraud Investigation Procedure",
    seriesKey: "anti-fraud-procedure",
    product: "borrower_loan",
    collection: "anti_fraud",
    documentType: "procedure",
    fileName: "anti-fraud-procedure.md",
    content: `# Institutional Anti-Fraud Investigation Procedure
## Clause 1: Cross-Party Data Contradictions
Any contradiction between bank loan records and insurance application records—including mismatched legal names, identification numbers, dates of birth, or loan amounts—must be flagged as a potential fraud indicator requiring human verification.

## Clause 2: Duplicate Identifiers and Financial Anomalies
Duplicate identification numbers across different applicants, conflicting salary figures between payslips and employment certificates, or unexplained document anomalies must be escalated for manual review without presuming guilt.`,
  },
];

async function main() {
  const { data: buckets } = await admin.storage.listBuckets();
  if (!buckets?.some((b) => b.name === "policy-library")) {
    await admin.storage.createBucket("policy-library", { public: false });
    console.log("Created policy-library bucket");
  }

  for (const p of POLICIES) {
    const { data: existing } = await admin
      .from("knowledge_documents")
      .select("id,approval_status,processing_status,chunk_count")
      .eq("organization_id", p.orgId)
      .eq("series_key", p.seriesKey)
      .eq("product", p.product)
      .eq("jurisdiction", "DEFAULT")
      .eq("version", POLICY_VERSION)
      .maybeSingle();

    if (existing?.processing_status === "indexed" && existing?.approval_status === "approved") {
      console.log(`Already indexed & approved: ${p.title} (${existing.chunk_count} chunks)`);
      continue;
    }

    const storagePath = `${p.orgId}/${p.seriesKey}/v${POLICY_VERSION}-${p.fileName}`;
    const buf = Buffer.from(p.content, "utf-8");
    await admin.storage.from("policy-library").upload(storagePath, buf, {
      contentType: "text/markdown",
      upsert: true,
    });

    let docId = existing?.id;
    if (!docId) {
      const { data: inserted, error: insErr } = await admin
        .from("knowledge_documents")
        .insert({
          organization_id: p.orgId,
          title: p.title,
          series_key: p.seriesKey,
          jurisdiction: "DEFAULT",
          product: p.product,
          document_type: p.documentType,
          collection: p.collection,
          version: POLICY_VERSION,
          effective_from: "2026-01-01",
          approval_status: "draft",
          storage_path: storagePath,
          file_name: p.fileName,
          mime_type: "text/markdown",
          processing_status: "uploaded",
          created_by: SYSTEM_ACTOR,
        })
        .select("id")
        .single();
      if (insErr || !inserted) throw new Error(insErr?.message ?? "Insert failed");
      docId = inserted.id;
    }

    const res = await ingestPolicy(docId, new Blob([buf], { type: "text/markdown" }), "text/markdown", SYSTEM_ACTOR);
    await admin
      .from("knowledge_documents")
      .update({ approval_status: "approved", approved_by: SYSTEM_ACTOR, approved_at: new Date().toISOString() })
      .eq("id", docId);
    console.log(`Indexed & approved: ${p.title} ->`, res);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
