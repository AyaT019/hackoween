import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { runVerification, type CaseInput } from "@/lib/verification/engine";
import { fieldGroup } from "@/lib/fields";
import {
  INSTRUCTION_VERSION,
  describeAiError,
  extractDocument,
  MODEL,
  runComplianceAgent,
  runExplanationAgent,
  runFraudAgent,
} from "./ai.server";

const db = () => supabaseAdmin;

async function audit(
  investigation_id: string,
  actor_id: string | null,
  event_type: string,
  details: Record<string, unknown>,
) {
  await db()
    .from("audit_events")
    .insert({ investigation_id, actor_id, event_type, details: details as never });
}

async function sha256Hex(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Upload → Classify → Extract → Normalize → Store. Skips unchanged files unless forced. */
export async function processDocument(documentId: string, userId: string, force = false) {
  const { data: doc, error } = await db()
    .from("documents")
    .select("*")
    .eq("id", documentId)
    .single();
  if (error || !doc) throw new Error("Document not found");
  if (!doc.storage_path)
    return {
      status: doc.status,
      skipped: true,
      message: "No stored file (demo or manual document).",
    };

  const { data: blob, error: dlErr } = await db()
    .storage.from("case-documents")
    .download(doc.storage_path);
  if (dlErr || !blob) {
    await db()
      .from("documents")
      .update({ status: "failed", error: "File could not be read from storage." })
      .eq("id", doc.id);
    return { status: "failed", skipped: false, message: "File could not be read from storage." };
  }
  const buf = await blob.arrayBuffer();
  const hash = await sha256Hex(buf);
  if (!force && doc.processed_sha256 === hash && doc.status === "processed") {
    return { status: doc.status, skipped: true, message: "Unchanged document — not reprocessed." };
  }
  await db()
    .from("documents")
    .update({ status: "processing", sha256: hash, attempts: doc.attempts + 1, error: null })
    .eq("id", doc.id);
  await audit(doc.investigation_id, userId, "document.processing_started", {
    document_id: doc.id,
    file_name: doc.file_name,
  });

  try {
    const ex = await extractDocument(
      { base64: toBase64(buf), mime: doc.mime_type ?? "application/pdf", name: doc.file_name },
      doc.declared_category,
    );
    // Keep human-corrected values; replace previous AI values for this document.
    await db()
      .from("extracted_fields")
      .delete()
      .eq("document_id", doc.id)
      .eq("source", "ai")
      .eq("verification_status", "unverified");
    const rows = ex.fields
      .filter((f) => f.value)
      .map((f) => ({
        investigation_id: doc.investigation_id,
        document_id: doc.id,
        field_key: f.key,
        field_group: fieldGroup(f.key),
        value: f.value,
        original_value: f.value,
        page: f.page,
        confidence: f.confidence,
        source: "ai",
        is_medical: doc.is_medical,
      }));
    if (rows.length) await db().from("extracted_fields").insert(rows);
    const lowConf = ex.classification_confidence < 0.6 || ex.fields.some((f) => f.confidence < 0.6);
    const status = !ex.readable ? "needs_review" : lowConf ? "needs_review" : "processed";
    const keepType = doc.classification_corrected_by ? doc.classified_type : ex.document_type;
    await db()
      .from("documents")
      .update({
        status,
        classified_type: keepType,
        classification_confidence: ex.classification_confidence,
        page_count: ex.page_count,
        processing_mode: doc.mime_type === "application/pdf" ? "ai_pdf" : "ai_vision",
        processed_sha256: hash,
        processed_at: new Date().toISOString(),
        analysis: { observations: ex.observations, model: MODEL } as never,
      })
      .eq("id", doc.id);
    await audit(doc.investigation_id, userId, "document.processed", {
      document_id: doc.id,
      status,
      type: keepType,
      fields: rows.length,
    });
    return { status, skipped: false, message: `Extracted ${rows.length} field(s).` };
  } catch (e) {
    const msg = describeAiError(e);
    console.error("extraction failed", e);
    await db().from("documents").update({ status: "failed", error: msg }).eq("id", doc.id);
    await audit(doc.investigation_id, userId, "document.failed", {
      document_id: doc.id,
      error: msg,
    });
    return { status: "failed", skipped: false, message: msg };
  }
}

async function loadCase(investigationId: string) {
  const [b, l, i, d, f, r, h] = await Promise.all([
    db().from("borrowers").select("*").eq("investigation_id", investigationId).maybeSingle(),
    db().from("loans").select("*").eq("investigation_id", investigationId).maybeSingle(),
    db()
      .from("insurance_applications")
      .select("*")
      .eq("investigation_id", investigationId)
      .maybeSingle(),
    db()
      .from("documents")
      .select("id,file_name,classified_type,status,analysis,is_medical,page_count,processing_mode")
      .eq("investigation_id", investigationId)
      .is("replaced_by", null),
    db()
      .from("extracted_fields")
      .select(
        "id,document_id,field_key,value,page,confidence,source,verification_status,is_medical",
      )
      .eq("investigation_id", investigationId),
    db()
      .from("verification_rules")
      .select("id,key,value,rule_type,label,version,category,severity,effective_from")
      .eq("active", true)
      .lte("effective_from", new Date().toISOString().slice(0, 10)),
    db()
      .from("health_declarations")
      .select("id")
      .eq("investigation_id", investigationId)
      .maybeSingle(),
  ]);
  const rules: CaseInput["rules"] = {};
  // Only active rules already in effect apply; the versions used are recorded with each run.
  for (const x of r.data ?? []) rules[x.key] = x.value as Record<string, unknown>;
  return {
    borrower: b.data,
    loan: l.data,
    insurance: i.data,
    documents: d.data ?? [],
    fields: f.data ?? [],
    rulesRows: r.data ?? [],
    rules,
    health: !!h.data,
  };
}

/** Orchestration: checks → (fraud ∥ compliance) → explanation. */
export async function runAnalysis(investigationId: string, userId: string) {
  const runId = crypto.randomUUID();
  const now = () => new Date().toISOString();
  await db()
    .from("investigations")
    .update({ status: "processing", analysis_status: "running", updated_at: now() })
    .eq("id", investigationId);
  await audit(investigationId, userId, "analysis.started", { run_id: runId });

  const c = await loadCase(investigationId);
  const nonMedicalFields = c.fields.filter((f) => !f.is_medical);
  const input: CaseInput = {
    borrower: c.borrower,
    loan: c.loan,
    insurance: c.insurance,
    documents: c.documents.map((d) => ({
      id: d.id,
      file_name: d.file_name,
      classified_type: d.classified_type,
      status: d.status,
    })),
    fields: nonMedicalFields,
    rules: c.rules,
    healthDeclarationPresent: c.health,
  };

  // Supersede previous automated results (kept for history, never deleted).
  await db()
    .from("verification_checks")
    .update({ superseded: true })
    .eq("investigation_id", investigationId)
    .eq("superseded", false);
  await db()
    .from("verification_findings")
    .update({ superseded: true })
    .eq("investigation_id", investigationId)
    .eq("superseded", false)
    .neq("source", "manual");

  // 3–5. Deterministic services
  const checks = runVerification(input);
  const { data: checkRows, error: cErr } = await db()
    .from("verification_checks")
    .insert(
      checks.map((x) => ({
        ...x,
        investigation_id: investigationId,
        run_id: runId,
        evidence: x.evidence as never,
      })),
    )
    .select(
      "id,check_key,service,result,severity,title,explanation,evidence,requirement,recommended_action,expected",
    );
  if (cErr) throw new Error(cErr.message);
  const flagged = (checkRows ?? []).filter((x) => x.result === "fail" || x.result === "warning");
  if (flagged.length) {
    await db()
      .from("verification_findings")
      .insert(
        flagged.map((x) => ({
          investigation_id: investigationId,
          run_id: runId,
          source: x.service,
          category: x.check_key,
          title: x.title,
          description: x.explanation,
          severity: x.severity as "low" | "medium" | "high" | "critical",
          evidence: x.evidence,
          requirement: x.requirement,
          recommended_action: x.recommended_action,
          check_id: x.id,
          conflicting_values: [] as never,
        })),
      );
  }
  await audit(investigationId, userId, "verification.executed", {
    run_id: runId,
    checks: checks.length,
    flagged: flagged.length,
  });

  const docsForAi = c.documents
    .filter((d) => !d.is_medical)
    .map((d) => ({
      document_id: d.id,
      file_name: d.file_name,
      type: d.classified_type,
      status: d.status,
      processing_mode: d.processing_mode,
      metadata: d.analysis,
    }));
  const fieldsForAi = nonMedicalFields.map((f) => ({
    document_id: f.document_id,
    field: f.field_key,
    value: f.value,
    page: f.page,
    confidence: f.confidence,
    source: f.source,
    status: f.verification_status,
  }));
  const declared = { borrower: c.borrower, loan: c.loan, insurance: c.insurance };
  const checkSummary = (checkRows ?? []).map((x) => ({
    check_id: x.id,
    check_key: x.check_key,
    service: x.service,
    result: x.result,
    title: x.title,
    explanation: x.explanation,
  }));

  const startRun = async (
    agent: "fraud" | "compliance" | "explanation",
    input_refs: Record<string, unknown>,
  ) => {
    const { data } = await db()
      .from("agent_runs")
      .insert({
        investigation_id: investigationId,
        run_id: runId,
        agent,
        status: "running",
        model: MODEL,
        instruction_version: INSTRUCTION_VERSION,
        input_refs: input_refs as never,
        started_at: now(),
      })
      .select("id")
      .single();
    return data!.id;
  };
  const finish = async (id: string, ok: boolean, output: unknown, error?: string) => {
    await db()
      .from("agent_runs")
      .update({
        status: ok ? "completed" : "failed",
        output: (output ?? null) as never,
        error: error ?? null,
        finished_at: now(),
      })
      .eq("id", id);
  };
  const refs = {
    run_id: runId,
    document_ids: docsForAi.map((d) => d.document_id),
    field_count: fieldsForAi.length,
    check_ids: checkSummary.map((x) => x.check_id),
    rule_versions: Object.fromEntries(c.rulesRows.map((x) => [x.key, x.version])),
  };

  // 6–7. Agents 1 and 2 in parallel
  const fraud = (async () => {
    const id = await startRun("fraud", refs);
    try {
      const out = await runFraudAgent({
        declared,
        documents: docsForAi,
        extracted_fields: fieldsForAi,
        checks: checkSummary,
      });
      if (out.findings.length)
        await db()
          .from("verification_findings")
          .insert(
            out.findings.map((f) => ({
              investigation_id: investigationId,
              run_id: runId,
              source: "fraud_agent" as const,
              category: f.category,
              title: f.title,
              description: `${f.description}\n\nReason: ${f.reason}`,
              severity: f.severity,
              evidence: f.evidence as never,
              conflicting_values: f.conflicting_values as never,
              uncertainty: f.uncertainty,
              recommended_action: f.recommended_action,
              agent_run_id: id,
            })),
          );
      await finish(id, true, out);
      await audit(investigationId, userId, "agent.fraud.completed", {
        run_id: runId,
        findings: out.findings.length,
      });
      return true;
    } catch (e) {
      const m = describeAiError(e);
      console.error(e);
      await finish(id, false, null, m);
      await audit(investigationId, userId, "agent.fraud.failed", { error: m });
      return false;
    }
  })();
  const compliance = (async () => {
    const id = await startRun("compliance", refs);
    try {
      const out = await runComplianceAgent({
        declared,
        rules: c.rulesRows,
        health_declaration_present: c.health,
        documents: docsForAi,
        extracted_fields: fieldsForAi,
        checks: checkSummary.filter((x) => x.service !== "bank"),
      });
      const sevFor = (r: string) =>
        (r === "non_compliant" ? "high" : r === "compliant" ? "low" : "medium") as
          "low" | "medium" | "high";
      if (out.requirements.length)
        await db()
          .from("verification_findings")
          .insert(
            out.requirements.map((r) => ({
              investigation_id: investigationId,
              run_id: runId,
              source: "compliance_agent" as const,
              category: r.rule_reference,
              title: r.requirement,
              description: r.explanation,
              severity: sevFor(r.result),
              compliance_result: r.result,
              status: r.result === "compliant" ? ("resolved" as const) : ("open" as const),
              requirement: `${r.rule_reference} (${r.rule_type === "business" ? "configured business rule, not a regulation" : "regulatory"})`,
              evidence: (r.source_document
                ? [{ file_name: r.source_document, page: r.page, detail: r.missing_information }]
                : []) as never,
              uncertainty: r.uncertainty,
              recommended_action: r.corrective_action,
              agent_run_id: id,
            })),
          );
      await finish(id, true, out);
      await audit(investigationId, userId, "agent.compliance.completed", {
        run_id: runId,
        requirements: out.requirements.length,
      });
      return true;
    } catch (e) {
      const m = describeAiError(e);
      console.error(e);
      await finish(id, false, null, m);
      await audit(investigationId, userId, "agent.compliance.failed", { error: m });
      return false;
    }
  })();
  const [fraudOk, compOk] = await Promise.all([fraud, compliance]);

  // 8. Agent 3 explains findings from all sources
  const { data: findings } = await db()
    .from("verification_findings")
    .select(
      "id,source,title,description,severity,evidence,conflicting_values,requirement,compliance_result,status",
    )
    .eq("investigation_id", investigationId)
    .eq("run_id", runId)
    .neq("status", "resolved");
  let explOk = false;
  if (!fraudOk && !compOk && !flagged.length) {
    await db().from("agent_runs").insert({
      investigation_id: investigationId,
      run_id: runId,
      agent: "explanation",
      status: "skipped",
      model: MODEL,
      error: "No findings available to explain.",
    });
  } else {
    const id = await startRun("explanation", {
      ...refs,
      finding_ids: (findings ?? []).map((f) => f.id),
    });
    try {
      const important = (findings ?? []).slice(0, 25);
      const out = important.length
        ? await runExplanationAgent({
            findings: important,
            documents: docsForAi,
            extracted_fields: fieldsForAi,
          })
        : { explanations: [], overall_summary: "No open findings to explain." };
      const valid = new Set(important.map((f) => f.id));
      const rows = out.explanations
        .filter((x) => valid.has(x.finding_id))
        .map((x) => ({
          investigation_id: investigationId,
          agent_run_id: id,
          finding_id: x.finding_id,
          explanation: x.explanation,
          what_detected: x.what_detected,
          documents: x.documents as never,
          conflicting_values: x.conflicting_values,
          rule: x.rule,
          reasoning: x.reasoning,
          limitations: x.limitations,
          next_action: x.next_action,
        }));
      if (rows.length) await db().from("agent_explanations").insert(rows);
      await finish(id, true, out);
      await audit(investigationId, userId, "agent.explanation.completed", {
        run_id: runId,
        explanations: rows.length,
      });
      explOk = true;
    } catch (e) {
      const m = describeAiError(e);
      console.error(e);
      await finish(id, false, null, m);
      await audit(investigationId, userId, "agent.explanation.failed", { error: m });
    }
  }

  const allOk = fraudOk && compOk && explOk;
  await db()
    .from("investigations")
    .update({
      status: "awaiting_review",
      analysis_status: allOk ? "completed" : "partial",
      last_analysis_at: now(),
      updated_at: now(),
    })
    .eq("id", investigationId);
  await audit(investigationId, userId, "analysis.finished", {
    run_id: runId,
    fraud: fraudOk,
    compliance: compOk,
    explanation: explOk,
  });
  return { runId, checks: checks.length, flagged: flagged.length, fraudOk, compOk, explOk };
}
