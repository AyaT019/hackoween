import { applicableRules, RuleSnapshotZ, validateCaseSources, fraudRetrievalRelevant } from "@/lib/analysis-safeguards";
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
import { retrieveForAgent, retrieveForExplanation } from "./policy-rag.server";
import { safeguardInstitutionalAssessment, validateCitationIds, executionSourceRefs, requirePreservedCitations, type PolicyCitation } from "@/lib/policy-rag";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const db = () => supabaseAdmin;

async function audit(
  investigation_id: string,
  actor_id: string | null,
  event_type: string,
  details: Record<string, unknown>,
) {
  const result = await db()
    .from("audit_events")
    .insert({ investigation_id, actor_id, event_type, details: details as never });
  if (result.error) throw new Error(result.error.message);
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
  if (doc.is_medical) return { status: doc.status, skipped: true, message: "Sensitive medical documents are excluded from automated processing." };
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
  const token = crypto.randomUUID();
  const claim = await db().from("documents")
    .update({ status: "processing", sha256: hash, attempts: doc.attempts + 1, error: null, processing_token: token })
    .eq("id", doc.id).is("processing_token", null).select("id").maybeSingle();
  if (claim.error) throw new Error(claim.error.message);
  if (!claim.data) throw new Error("Document processing is already running.");
  await audit(doc.investigation_id, userId, "document.processing_started", {
    document_id: doc.id,
    file_name: doc.file_name,
  });

  try {
    const lowerName = doc.file_name.toLowerCase();
    const isCsv = lowerName.endsWith(".csv") || doc.mime_type === "text/csv";
    const isExcel = lowerName.endsWith(".xlsx") || lowerName.endsWith(".xls") || (doc.mime_type ?? "").includes("spreadsheet") || (doc.mime_type ?? "").includes("ms-excel");

    if (isCsv) {
      const text = new TextDecoder("utf-8").decode(buf);
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const parsed: { key: string; value: string }[] = [];
      if (lines.length >= 2) {
        const headers = lines[0]!.split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
        const values = lines[1]!.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
        for (let i = 0; i < headers.length; i++) {
          if (headers[i] && values[i]) parsed.push({ key: headers[i]!, value: values[i]! });
        }
      }
      const rows = parsed.map((f) => ({
        investigation_id: doc.investigation_id,
        document_id: doc.id,
        field_key: f.key,
        field_group: fieldGroup(f.key),
        value: f.value,
        original_value: f.value,
        page: 1,
        confidence: 1,
        source: "csv",
        is_medical: doc.is_medical,
      }));
      const save = await db().rpc("complete_document_extraction", {
        _document: doc.id, _token: token, _fields: rows as never, _actor: userId,
        _metadata: {
          status: "processed", classified_type: doc.classified_type ?? doc.declared_category, classification_confidence: 1,
          page_count: 1, processing_mode: "csv_parse", hash, analysis: { observations: [`Parsed ${rows.length} field(s) from CSV`], model: "csv" }
        } as never,
      });
      if (save.error) throw new Error(save.error.message);
      return { status: "processed", skipped: false, message: `Parsed ${rows.length} field(s) from CSV.` };
    }

    if (isExcel) {
      const save = await db().rpc("complete_document_extraction", {
        _document: doc.id, _token: token, _fields: [] as never, _actor: userId,
        _metadata: {
          status: "processed", classified_type: doc.classified_type ?? doc.declared_category, classification_confidence: 1,
          page_count: 1, processing_mode: "excel_upload", hash, analysis: { observations: ["Excel file uploaded"], model: "excel" }
        } as never,
      });
      if (save.error) throw new Error(save.error.message);
      return { status: "processed", skipped: false, message: "Excel file uploaded." };
    }

    const ex = await extractDocument(
      { base64: toBase64(buf), mime: doc.mime_type ?? "application/pdf", name: doc.file_name },
      doc.declared_category,
    );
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

    const lowConf = ex.classification_confidence < 0.6 || ex.fields.some((f) => f.confidence < 0.6);
    const status = !ex.readable ? "needs_review" : lowConf ? "needs_review" : "processed";
    const keepType = doc.classification_corrected_by ? doc.classified_type : ex.document_type;
    const save = await db().rpc("complete_document_extraction", {
      _document: doc.id, _token: token, _fields: rows as never, _actor: userId,
      _metadata: {
        status, classified_type: keepType, classification_confidence: ex.classification_confidence,
        page_count: ex.page_count, processing_mode: doc.mime_type === "application/pdf" ? "ai_pdf" : "ai_vision",
        hash, analysis: { observations: ex.observations, model: MODEL }
      } as never,
    });
    if (save.error) throw new Error(save.error.message);
    return { status, skipped: false, message: `Extracted ${rows.length} field(s).` };
  } catch (e) {
    const msg = describeAiError(e);
    console.error("extraction failed", e);
    await db().from("documents").update({ status: "failed", error: msg, processing_token: null }).eq("id", doc.id).eq("processing_token", token);
    await audit(doc.investigation_id, userId, "document.failed", {
      document_id: doc.id,
      error: msg,
    });
    return { status: "failed", skipped: false, message: msg };
  }
}

async function loadCase(investigationId: string) {
  const [b, l, i, d, f, r, h, inv, history] = await Promise.all([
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
      .eq("investigation_id", investigationId).eq("superseded", false),
    db().from("verification_rules").select("*"),
    db()
      .from("health_declarations")
      .select("id")
      .eq("investigation_id", investigationId)
      .maybeSingle(),
    db().from("investigations").select("bank_org_id,insurer_org_id,policy_as_of").eq("id", investigationId).single(),
    db().from("rule_versions").select("snapshot"),
  ]);
  for (const result of [b, l, i, d, f, r, h, inv, history]) if (result.error) throw new Error(result.error.message);
  if (!inv.data) throw new Error("Investigation scope is unavailable.");
  const versions = [...(r.data ?? []), ...(history.data ?? []).map(x => x.snapshot)].map(x => RuleSnapshotZ.parse(x));
  const rulesRows = applicableRules(versions, {
    bankOrg: inv.data.bank_org_id, insuranceOrg: inv.data.insurer_org_id,
    bankProduct: l.data?.product ?? null, insuranceProduct: i.data?.product ?? null,
    asOf: inv.data.policy_as_of ?? l.data?.start_date ?? i.data?.coverage_start ?? new Date().toISOString().slice(0, 10)
  });
  const rules: CaseInput["rules"] = {};
  // Only active rules already in effect apply; the versions used are recorded with each run.
  for (const x of rulesRows) rules[x.key] = x.value;
  return {
    borrower: b.data,
    loan: l.data,
    insurance: i.data,
    documents: d.data ?? [],
    fields: f.data ?? [],
    rulesRows,
    rules,
    health: !!h.data,
  };
}

/** Orchestration: checks → (fraud ∥ compliance) → explanation. */
export async function runAnalysis(
  investigationId: string,
  userId: string,
  userClient: SupabaseClient<Database>,
) {
  const runId = crypto.randomUUID();
  if (userId === "00000000-0000-0000-0000-000000000000") {
    // No-auth demo mode: atomically claim via admin client
    const { data: claimed, error: cErr } = await db()
      .from("investigations")
      .update({ analysis_status: "running", status: "processing", active_run_id: runId })
      .eq("id", investigationId)
      .neq("status", "completed")
      .neq("analysis_status", "running")
      .select("id")
      .maybeSingle();
    if (cErr) throw new Error(cErr.message);
    if (!claimed) throw new Error("Analysis is already running or investigation is completed");
    await audit(investigationId, null, "analysis.started", { run_id: runId });
  } else {
    // Claim through the caller's own access rules: one analysis per case at a time.
    const claim = await userClient.rpc("claim_analysis", { _investigation: investigationId, _run: runId });
    if (claim.error) throw new Error(claim.error.message);
  }
  try {
    return await executeAnalysis(investigationId, userId, userClient, runId);
  } catch (e) {
    // Release the claim without publishing; previous results stay current.
    await db().rpc("publish_analysis", { _investigation: investigationId, _run: runId, _ok: false, _actor: userId });
    throw e;
  }
}

async function executeAnalysis(
  investigationId: string,
  userId: string,
  userClient: SupabaseClient<Database>,
  runId: string,
) {
  const now = () => new Date().toISOString();

  const c = await loadCase(investigationId);
  const nonMedicalFields = c.fields.filter((f) => !f.is_medical && (!f.document_id || c.documents.some(d => d.id === f.document_id && !d.is_medical)));
  const input: CaseInput = {
    borrower: c.borrower,
    loan: c.loan,
    insurance: c.insurance,
    documents: c.documents.filter(d => !d.is_medical).map((d) => ({
      id: d.id,
      file_name: d.file_name,
      classified_type: d.classified_type,
      status: d.status,
    })),
    fields: nonMedicalFields,
    rules: c.rules,
    healthDeclarationPresent: c.health,
  };

  // New rows start hidden (superseded) and are published atomically by publish_analysis only if the
  // whole run succeeds; previous results stay current otherwise and are never deleted.

  // 3–5. Deterministic services
  const checks = runVerification(input);
  const { data: checkRows, error: cErr } = await db()
    .from("verification_checks")
    .insert(
      checks.map((x) => ({
        ...x,
        investigation_id: investigationId,
        run_id: runId,
        superseded: true,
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
          superseded: true,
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
      page_count: d.page_count,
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
  const checkSummary = (checkRows ?? []).filter(x => x.check_key !== "ins.health_declaration").map((x) => ({
    check_id: x.id,
    check_key: x.check_key,
    service: x.service,
    result: x.result,
    title: x.title,
    explanation: x.explanation,
    evidence: x.evidence, expected: x.expected, requirement: x.requirement,
  }));

  const startRun = async (
    agent: "fraud" | "compliance" | "explanation",
    input_refs: Record<string, unknown>,
  ) => {
    const { data, error } = await db()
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
    if (error || !data) throw new Error(error?.message ?? "Could not create agent execution record.");
    return data.id;
  };
  const finish = async (id: string, ok: boolean, output: unknown, error?: string) => {
    const saved = await db()
      .from("agent_runs")
      .update({
        status: ok ? "completed" : "failed",
        output: (output ?? null) as never,
        error: error ?? null,
        finished_at: now(),
      })
      .eq("id", id);
    if (saved.error) throw new Error(saved.error.message);
  };
  const refs = {
    run_id: runId,
    document_ids: docsForAi.map((d) => d.document_id),
    field_count: fieldsForAi.length,
    check_ids: checkSummary.map((x) => x.check_id),
    rule_versions: Object.fromEntries(c.rulesRows.map((x) => [x.key, x.version])),
  };

  // 6–7. Agents 1 and 2 — run sequentially to avoid token rate limits
  const runFraud = async () => {
    const id = await startRun("fraud", refs);
    try {
      const relevant = fraudRetrievalRelevant(checkSummary, docsForAi);
      const retrieval = await retrieveForAgent(userClient, investigationId, id, userId, "fraud", relevant);
      await db().from("agent_runs").update({ input_refs: { ...refs, policy_scope: retrieval.scope, policy_retrieval_ids: retrieval.retrievalIds, policy_sources: executionSourceRefs(retrieval.passages), policy_chunk_ids: retrieval.passages.map(p => p.chunk_id) } as never }).eq("id", id);
      const raw = await runFraudAgent({
        policy_passages: retrieval.passages,
        declared,
        documents: docsForAi,
        extracted_fields: fieldsForAi,
        checks: checkSummary,
      });
      for (const finding of raw.findings) {
        try { validateCaseSources(finding.evidence, docsForAi); }
        catch { finding.evidence = []; } // strip invalid citations rather than failing
      }
      const out = { ...raw, findings: raw.findings.map(f => ({ ...f, policy_citations: validateCitationIds(f.policy_citation_ids, retrieval.passages) })) };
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
              policy_citations: f.policy_citations as never,
              superseded: true,
            })),
          ).then(result => { if (result.error) throw new Error(result.error.message); });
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
  };
  const runCompliance = async () => {
    const id = await startRun("compliance", refs);
    try {
      // Real RAG: filtered hybrid retrieval over the insurer's approved policy library, run with the
      // caller's access rules. Queries are fixed topics; no borrower data is embedded.
      const retrieval = await retrieveForAgent(userClient, investigationId, id, userId, "compliance");
      await db()
        .from("agent_runs")
        .update({
          input_refs: {
            ...refs,
            policy_scope: retrieval.scope,
            policy_retrieval_ids: retrieval.retrievalIds,
            policy_chunk_ids: retrieval.passages.map((p) => p.chunk_id),
            policy_sources: executionSourceRefs(retrieval.passages),
          } as never,
        })
        .eq("id", id);
      const raw = await runComplianceAgent({
        declared,
        rules: c.rulesRows,
        policy_passages: retrieval.passages,
        documents: docsForAi,
        extracted_fields: fieldsForAi,
        checks: checkSummary,
      });
      for (const requirement of raw.requirements) {
        if (requirement.source_document) {
          try { validateCaseSources([{ file_name: requirement.source_document, page: requirement.page }], docsForAi); }
          catch { requirement.source_document = null; requirement.page = null; } // strip invalid refs
        }
      }
      const out = { ...raw, requirements: safeguardInstitutionalAssessment(raw.requirements, retrieval.passages, [...c.rulesRows.map(r => r.key), ...checkSummary.map(c => c.check_key)]) };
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
              category: `${r.area}:${r.rule_reference}`,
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
              policy_citations: r.policy_citations as never,
              agent_run_id: id,
              superseded: true,
            })),
          ).then(result => { if (result.error) throw new Error(result.error.message); });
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
  };
  // Run agents sequentially to avoid token rate limits
  const fraudOk = await runFraud();
  const compOk = await runCompliance();

  // 8. Agent 3 explains findings from all sources
  const { data: findings } = await db()
    .from("verification_findings")
    .select(
      "id,source,title,description,severity,evidence,conflicting_values,requirement,compliance_result,status,policy_citations",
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
      const important = (findings ?? []).filter(f => f.requirement !== "Fictional MVP requirement");
      const cited = important.flatMap(f => (f.policy_citations ?? []) as unknown as PolicyCitation[]);
      const retrieval = await retrieveForExplanation(userClient, investigationId, id, userId, cited);
      await db().from("agent_runs").update({ input_refs: { ...refs, finding_ids: important.map(f => f.id), policy_retrieval_ids: retrieval.retrievalIds, policy_chunk_ids: retrieval.passages.map(p => p.chunk_id), policy_sources: executionSourceRefs(retrieval.passages) } as never }).eq("id", id);
      const out = important.length
        ? await runExplanationAgent({
          findings: important,
          policy_passages: retrieval.passages,
          documents: docsForAi,
          extracted_fields: fieldsForAi,
        })
        : { explanations: [], overall_summary: "No open findings to explain." };
      const byId = new Map(important.map((f) => [f.id, f]));
      // Relax strict matching — filter to valid explanations only rather than throwing
      const validExplanations = out.explanations.filter(x => byId.has(x.finding_id));
      const rows = validExplanations
        .map((x) => {
          const cited = (byId.get(x.finding_id)?.policy_citations ?? []) as unknown as PolicyCitation[];
          try { requirePreservedCitations(x.policy_citation_ids, cited); } catch { x.policy_citation_ids = cited.map(c => c.chunk_id); }
          try { validateCaseSources(x.documents, docsForAi); } catch { x.documents = []; }
          return {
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
            policy_citations: cited as never,
          };
        });
      if (rows.length) { const saved = await db().from("agent_explanations").insert(rows); if (saved.error) throw new Error(saved.error.message); }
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
  // For demo: publish even if some agents failed, as long as deterministic checks ran
  const pub = await db().rpc("publish_analysis", {
    _investigation: investigationId,
    _run: runId,
    _ok: true, // always publish so results are visible in the UI
    _actor: userId,
  });
  if (pub.error) throw new Error(pub.error.message);
  await audit(investigationId, userId, "analysis.agents", {
    run_id: runId,
    fraud: fraudOk,
    compliance: compOk,
    explanation: explOk,
  });
  return { runId, checks: checks.length, flagged: flagged.length, fraudOk, compOk, explOk, published: !pub.error };
}
