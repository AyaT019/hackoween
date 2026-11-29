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

const POLICIES = [
  {
    orgId: BANK_ORG_ID,
    title: "Bank Retail Credit Underwriting Policy",
    seriesKey: "bank-credit-policy",
    product: "borrower_loan",
    collection: "bank_eligibility",
    documentType: "policy",
    fileName: "bank-credit-policy.md",
    content: `# Bank Retail Credit Underwriting Policy
## Section 1: Borrower Identity and Documentation
All loan applicants must provide a valid national identity document, proof of monthly income (recent salary slip), an employment certificate, a signed loan agreement, and a repayment schedule. Missing documentation prevents final underwriting approval.

## Section 2: Income Verification and Debt-to-Income Ratio
Declared monthly income must match verified proof of income within 5% tolerance and align with annual salary divided by 12. The borrower's monthly installment must not exceed 35% of verified net monthly income.`,
  },
  {
    orgId: INSURER_ORG_ID,
    title: "Borrower Credit Life Insurance Policy",
    seriesKey: "insurance-eligibility-policy",
    product: "borrower_insurance",
    collection: "insurance_eligibility",
    documentType: "policy",
    fileName: "insurance-eligibility-policy.md",
    content: `# Borrower Credit Life Insurance Policy
## Article 1: Entry and Exit Age Limits
The insured borrower must be between 18 and 65 years of age at the coverage start date, and must not exceed 75 years of age at the coverage end date. Missing date of birth or coverage dates requires underwriting review.

## Article 2: Sum Insured, Premium, and Health Declaration
The insured amount must cover at least 100% of the loan principal (within 1% tolerance). Required insurance documents include the insurance application, insurance certificate/policy, and premium schedule, plus a completed health declaration.`,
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
      .eq("version", 1)
      .maybeSingle();

    if (existing?.processing_status === "indexed" && existing?.approval_status === "approved") {
      console.log(`Already indexed & approved: ${p.title} (${existing.chunk_count} chunks)`);
      continue;
    }

    const storagePath = `${p.orgId}/${p.seriesKey}/v1-${p.fileName}`;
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
          version: 1,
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
