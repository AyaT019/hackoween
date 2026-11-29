import { generateEmbeddings } from "@lovable.dev/ai-gateway";
import { extractTextItems } from "unpdf";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { chunkPolicy, EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, policyQuestion, agentRetrievalPlan, assertInstitutionalText, sourceIsApplicable, type PolicyScope, type PolicyPassage, type PolicyCitation } from "@/lib/policy-rag";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export async function hashBytes(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes).buffer);
  return Array.from(new Uint8Array(h), b => b.toString(16).padStart(2, "0")).join("");
}
export async function embedPolicyTexts(texts: string[]) {
  texts.forEach(assertInstitutionalText);
  const out = await generateEmbeddings({ model: EMBEDDING_MODEL, input: texts, dimensions: EMBEDDING_DIMENSIONS, encoding_format: "float" });
  const vectors = texts.map((_, i) => out.data.find(d => d.index === i)?.embedding);
  return vectors.map(v => {
    if (!Array.isArray(v) || v.length !== EMBEDDING_DIMENSIONS || v.some(n => !Number.isFinite(n))) throw new Error("Embedding service returned an invalid vector.");
    const norm = Math.hypot(...v);
    if (!norm) throw new Error("Embedding service returned an empty vector.");
    return v.map(n => n / norm);
  });
}
export async function readPolicyPages(blob: Blob, mime: string) {
  if (mime !== "application/pdf") return [{ page: null, text: await blob.text() }];
  const { items } = await extractTextItems(new Uint8Array(await blob.arrayBuffer()));
  return items.map((page, index) => {
    let text = ""; let previousY: number | null = null;
    for (const item of page) {
      if (previousY !== null && Math.abs(previousY - item.y) > 3) text += "\n";
      text += item.str + (item.hasEOL ? "\n" : " ");
      previousY = item.y;
    }
    return { page: index + 1, text };
  });
}
export async function ingestPolicy(documentId: string, blob: Blob, mime: string, actorId: string) {
  const db = supabaseAdmin;
  const existing = await db.from("knowledge_documents").select("*").eq("id", documentId).single();
  if (existing.error || !existing.data) throw new Error("Policy not found.");
  const hash = await hashBytes(new Uint8Array(await blob.arrayBuffer()));
  if (existing.data.processing_status === "indexed" && existing.data.sha256 === hash) return { status: "indexed", chunks: existing.data.chunk_count, skipped: true };
  if (existing.data.approval_status !== "draft") throw new Error("Upload a new policy version; approved originals cannot be reindexed.");
  const claim = await db.from("knowledge_documents").update({ processing_status: "processing", error: null }).eq("id", documentId).neq("processing_status", "processing").select("id").maybeSingle();
  if (claim.error || !claim.data) throw new Error("Policy ingestion is already running.");
  try {
    const chunks = chunkPolicy(await readPolicyPages(blob, mime));
    const rows = [];
    for (let i = 0; i < chunks.length; i += 8) {
      const batch = chunks.slice(i, i + 8);
      const embeddings = await embedPolicyTexts(batch.map(c => c.content));
      for (const [j, c] of batch.entries()) {
        const vector = embeddings[j];
        if (!vector) throw new Error("Missing policy embedding.");
        rows.push({ document_id: documentId, ordinal: i + j, section: c.section, page: c.page, page_end: c.page_end, content: c.content, content_hash: await hashBytes(new TextEncoder().encode(c.content)), embedding: JSON.stringify(vector) });
      }
    }
    const save = await db.rpc("complete_policy_ingestion", { _document: documentId, _hash: hash, _model: EMBEDDING_MODEL, _chunks: rows, _actor: actorId });
    if (save.error) throw new Error(save.error.message);
    return { status: "indexed", chunks: rows.length, skipped: false };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Policy ingestion failed.";
    await db.from("knowledge_documents").update({ processing_status: "failed", error: message }).eq("id", documentId);
    throw e;
  }
}
export async function searchPolicies(client: SupabaseClient<Database>, scope: PolicyScope, query: string, keywordOnly = false): Promise<PolicyPassage[]> {
  const embeddings = keywordOnly ? [] : await embedPolicyTexts([query]);
  const vector = embeddings[0];
  const r = await client.rpc("search_policy_chunks", { _org: scope.organizationId, _product: scope.product, _jurisdiction: scope.jurisdiction, _as_of: scope.asOf, _query: query, ...(!keywordOnly && vector ? { _embedding: JSON.stringify(vector) } : { _embedding: null as unknown as string }), _limit: 8, ...(scope.collections ? { _collections: scope.collections } : {}) });
  if (r.error) throw new Error(r.error.message);
  const found = r.data ?? [];
  if (!found.length) return [];
  const metadata = await client.from("knowledge_documents").select("id,organization_id,collection,product,jurisdiction,document_type").in("id", [...new Set(found.map(p => p.document_id))]);
  if (metadata.error) throw new Error("Could not verify source collection metadata.");
  return found.map(p => {
    assertInstitutionalText(p.content);
    const document = metadata.data?.find(d => d.id === p.document_id);
    if (!document) throw new Error("Retrieved source metadata is unavailable.");
    return { ...p, organization_id: document.organization_id, collection: document.collection, product: document.product, jurisdiction: document.jurisdiction, document_type: document.document_type, vector_rank: p.vector_rank ?? null, keyword_rank: p.keyword_rank ?? null };
  });
}
type Agent = "fraud" | "compliance" | "explanation";
async function caseScopes(client: SupabaseClient<Database>, investigationId: string) {
  const [inv, insurance, loan] = await Promise.all([
    client.from("investigations").select("bank_org_id,insurer_org_id,jurisdiction,policy_as_of").eq("id", investigationId).single(),
    client.from("insurance_applications").select("product,coverage_start").eq("investigation_id", investigationId).maybeSingle(),
    client.from("loans").select("product,start_date").eq("investigation_id", investigationId).maybeSingle(),
  ]);
  if (inv.error || !inv.data || insurance.error || loan.error) throw new Error("Cannot read institutional knowledge scope.");
  const jurisdiction = inv.data.jurisdiction;
  const make = (organizationId: string, product: string | null | undefined, date: string | null | undefined): PolicyScope | null => {
    const asOf = inv.data?.policy_as_of ?? date;
    return jurisdiction && product && asOf ? { organizationId, product, jurisdiction, asOf } : null;
  };
  return { bank: make(inv.data.bank_org_id, loan.data?.product, loan.data?.start_date), insurance: make(inv.data.insurer_org_id, insurance.data?.product, insurance.data?.coverage_start) };
}
async function recordRetrieval(investigationId: string, runId: string, actorId: string, agent: Agent, query: string, scope: PolicyScope | null, passages: PolicyPassage[], status?: string) {
  const saved = await supabaseAdmin.from("policy_retrievals").insert({ investigation_id: investigationId, run_id: runId, query, filters: { agent, ...(scope ?? { missing_scope: true }) }, results: passages.map(p => ({ ...p })), embedding_model: EMBEDDING_MODEL, status: status ?? (!scope ? "missing_scope" : passages.length ? "retrieved" : "no_evidence"), created_by: actorId }).select("id").single();
  if (saved.error || !saved.data) throw new Error("Could not record institutional knowledge retrieval.");
  return saved.data.id;
}
export async function retrieveForAgent(client: SupabaseClient<Database>, investigationId: string, runId: string, actorId: string, agent: "fraud" | "compliance", relevant = true) {
  const scopes = await caseScopes(client, investigationId);
  const passages: PolicyPassage[] = [];
  const retrievalIds: string[] = [];
  for (const entry of agentRetrievalPlan(agent, relevant)) {
    const candidates = agent === "fraud" ? [scopes.bank, scopes.insurance] : [entry.topic === "bank" ? scopes.bank : scopes.insurance];
    for (const base of candidates) {
      const scope = base ? { ...base, collections: entry.collections } : null;
      const query = policyQuestion(entry.topic);
      const found = scope ? await searchPolicies(client, scope, query) : [];
      retrievalIds.push(await recordRetrieval(investigationId, runId, actorId, agent, query, scope, found));
      for (const passage of found) if (!passages.some(p => p.chunk_id === passage.chunk_id)) passages.push(passage);
    }
  }
  if (!relevant) retrievalIds.push(await recordRetrieval(investigationId, runId, actorId, agent, "Deterministic evidence did not require institutional retrieval", null, [], "not_needed"));
  return { scope: scopes, passages, retrievalIds };
}
/** Read-only verification of upstream citations; no new fraud or eligibility decision is produced. */
export async function retrieveForExplanation(client: SupabaseClient<Database>, investigationId: string, runId: string, actorId: string, citations: PolicyCitation[]) {
  const scopes = await caseScopes(client, investigationId);
  const ids = [...new Set(citations.map(c => c.chunk_id))];
  const passages: PolicyPassage[] = [];
  if (ids.length) {
    const result = await client.from("knowledge_chunks").select("id,document_id,section,page,content,knowledge_documents(*)").in("id", ids);
    if (result.error) throw new Error("Could not verify original cited passages.");
    for (const row of result.data ?? []) {
      const doc = row.knowledge_documents;
      const citation = citations.find(c => c.chunk_id === row.id);
      if (!doc || !citation || citation.document_id !== doc.id || citation.version !== doc.version || ![scopes.bank, scopes.insurance].some(scope => scope && sourceIsApplicable(doc, scope))) throw new Error("A cited source is no longer approved, applicable, or accessible.");
      assertInstitutionalText(row.content);
      passages.push({ chunk_id: row.id, document_id: doc.id, title: doc.title, version: doc.version, section: row.section, page: row.page, content: row.content, similarity: 0, vector_rank: null, keyword_rank: null, score: 0 });
    }
    if (passages.length !== ids.length) throw new Error("An upstream citation could not be read through organization permissions.");
  }
  const retrievalIds = [await recordRetrieval(investigationId, runId, actorId, "explanation", "Read original wording of upstream cited sections", null, passages, ids.length ? "verified_citations" : "not_needed")];
  return { scope: scopes, passages, retrievalIds };
}
