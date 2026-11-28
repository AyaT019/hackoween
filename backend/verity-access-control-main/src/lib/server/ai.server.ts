import { generateResponse, GatewayError } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import { DOC_TYPES, FIELD_KEYS } from "@/lib/fields";

export const MODEL = "openai/gpt-6-astra" as const;
/** Bump whenever an agent prompt or output schema changes; stored on every agent run. */
export const INSTRUCTION_VERSION = "agents-2026.11-p2";

type Schema = Record<string, unknown>;
const obj = (properties: Record<string, Schema>): Schema => ({
  type: "object",
  additionalProperties: false,
  properties,
  required: Object.keys(properties),
});
const str = { type: "string" },
  nstr = { type: ["string", "null"] },
  num = { type: "number" },
  nint = { type: ["integer", "null"] };
const arr = (items: Schema) => ({ type: "array", items });
const sev = { type: "string", enum: ["low", "medium", "high", "critical"] };

type Content =
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string; detail: "high" }
  | { type: "input_file"; file_data: string; filename: string };

function outputText(res: unknown): string {
  const r = res as {
    output_text?: string;
    output?: { type: string; content?: { type: string; text?: string }[] }[];
  };
  if (typeof r.output_text === "string" && r.output_text) return r.output_text;
  return (r.output ?? [])
    .flatMap((o) => o.content ?? [])
    .filter((c) => c.type === "output_text")
    .map((c) => c.text ?? "")
    .join("");
}

async function structured<T>(
  name: string,
  instructions: string,
  content: Content[],
  schema: Schema,
  zod: z.ZodType<T>,
): Promise<T> {
  const res = await generateResponse({
    model: MODEL,
    instructions,
    input: [{ role: "user", content }],
    text: { format: { type: "json_schema", name, schema, strict: true } },
  } as Parameters<typeof generateResponse<typeof MODEL>>[0]);
  const raw = outputText(res);
  if (!raw) throw new Error("The AI service returned no output.");
  return zod.parse(JSON.parse(raw));
}

export function describeAiError(e: unknown): string {
  if (e instanceof GatewayError) {
    const code = (e as { code?: string }).code ?? e.name;
    if (/payment/i.test(e.name))
      return "AI credits are exhausted — add credits, or enter data manually.";
    if (/ratelimit/i.test(e.name)) return "AI service is rate-limited — try again shortly.";
    return `AI service unavailable (${code}).`;
  }
  if (e instanceof z.ZodError) return "AI output did not match the expected structure.";
  return e instanceof Error ? e.message : "Unknown error";
}

// ---------- Document classification + extraction ----------
const ExtractionZ = z.object({
  document_type: z.enum(DOC_TYPES),
  classification_confidence: z.number(),
  readable: z.boolean(),
  page_count: z.number().int().nullable(),
  fields: z.array(
    z.object({
      key: z.enum(FIELD_KEYS),
      value: z.string().nullable(),
      page: z.number().int().nullable(),
      confidence: z.number(),
    }),
  ),
  observations: z.array(z.string()),
});
export type Extraction = z.infer<typeof ExtractionZ>;

export async function extractDocument(
  file: { base64: string; mime: string; name: string },
  declaredCategory: string | null,
): Promise<Extraction> {
  const media: Content =
    file.mime === "application/pdf"
      ? {
          type: "input_file",
          file_data: `data:application/pdf;base64,${file.base64}`,
          filename: file.name,
        }
      : {
          type: "input_image",
          image_url: `data:${file.mime};base64,${file.base64}`,
          detail: "high",
        };
  return structured(
    "document_extraction",
    `You classify and extract data from borrower-insurance documents (bank and insurer). Use the document text for digital PDFs and read scanned pages/images visually.
Classify into one of: ${DOC_TYPES.join(", ")}. Extract only values literally present in the document; never guess. Use ISO dates (YYYY-MM-DD) and plain numbers without currency symbols or thousands separators. Monthly income = net monthly pay on payslips.
Omit fields not present. confidence is 0..1 per value. Set readable=false if the document cannot be read. observations: short factual notes about visual anomalies (font changes, misalignment, edits, inconsistent totals) — not conclusions about fraud.`,
    [
      {
        type: "input_text",
        text: `Declared category by uploader: ${declaredCategory ?? "unknown"}. File name: ${file.name}. Return JSON.`,
      },
      media,
    ],
    obj({
      document_type: { type: "string", enum: [...DOC_TYPES] },
      classification_confidence: num,
      readable: { type: "boolean" },
      page_count: nint,
      fields: arr(
        obj({
          key: { type: "string", enum: [...FIELD_KEYS] },
          value: nstr,
          page: nint,
          confidence: num,
        }),
      ),
      observations: arr(str),
    }),
    ExtractionZ,
  );
}

// ---------- Agent 1: Fraud detection ----------
const FraudZ = z.object({
  findings: z.array(
    z.object({
      category: z.string(),
      title: z.string(),
      description: z.string(),
      severity: z.enum(["low", "medium", "high", "critical"]),
      evidence: z.array(
        z.object({
          document_id: z.string().nullable(),
          file_name: z.string(),
          page: z.number().int().nullable(),
          detail: z.string(),
        }),
      ),
      conflicting_values: z.array(z.object({ source: z.string(), value: z.string() })),
      reason: z.string(),
      uncertainty: z.string(),
      recommended_action: z.string(),
    }),
  ),
  summary: z.string(),
});
export type FraudOutput = z.infer<typeof FraudZ>;
const evidenceS = arr(obj({ document_id: nstr, file_name: str, page: nint, detail: str }));
export function runFraudAgent(context: unknown) {
  return structured(
    "fraud_findings",
    `You are the Fraud Detection Agent for borrower insurance investigations. Identify potential fraud INDICATORS: contradictory personal data, unexplained financial inconsistencies, duplicate/reused documents, suspicious date sequences, possibly altered amounts or identity data, document metadata or visual anomalies.
Use ONLY the supplied centralized extracted fields, document metadata/observations and deterministic check results. Cite document_id and file_name from the input. Never declare fraud; an inconsistency is not proof of manipulation. Never invent probabilities or evidence. State uncertainty and limitations for each finding. Return an empty findings list if nothing is suspicious.`,
    [
      {
        type: "input_text",
        text: `Investigation data (JSON):\n${JSON.stringify(context)}\nReturn JSON.`,
      },
    ],
    obj({
      findings: arr(
        obj({
          category: str,
          title: str,
          description: str,
          severity: sev,
          evidence: evidenceS,
          conflicting_values: arr(obj({ source: str, value: str })),
          reason: str,
          uncertainty: str,
          recommended_action: str,
        }),
      ),
      summary: str,
    }),
    FraudZ,
  );
}

// ---------- Agent 2: Insurance compliance ----------
const ComplianceZ = z.object({
  requirements: z.array(
    z.object({
      requirement: z.string(),
      rule_reference: z.string(),
      rule_type: z.enum(["business", "regulatory"]),
      result: z.enum(["compliant", "non_compliant", "needs_review", "insufficient_evidence"]),
      explanation: z.string(),
      source_document: z.string().nullable(),
      page: z.number().int().nullable(),
      missing_information: z.string(),
      corrective_action: z.string(),
      uncertainty: z.string(),
    }),
  ),
  summary: z.string(),
});
export type ComplianceOutput = z.infer<typeof ComplianceZ>;
export function runComplianceAgent(context: unknown) {
  return structured(
    "compliance_assessment",
    `You are the Insurance Compliance Agent. Evaluate whether the borrower insurance application satisfies the CONFIGURED requirements supplied in "rules" (all are fictional business rules for this MVP) using the centralized extracted data and deterministic check results.
Cover: required documents, required information, age conditions, occupation conditions, coverage, insured amount, premium, missing or conflicting declarations (health declaration presence only; you never see medical content).
rule_reference must be a key from the supplied rules or a check_key; never invent laws, regulations or policy conditions. rule_type is "business" unless the supplied rule says regulatory. Use insufficient_evidence when data is missing.`,
    [
      {
        type: "input_text",
        text: `Investigation data (JSON):\n${JSON.stringify(context)}\nReturn JSON.`,
      },
    ],
    obj({
      requirements: arr(
        obj({
          requirement: str,
          rule_reference: str,
          rule_type: { type: "string", enum: ["business", "regulatory"] },
          result: {
            type: "string",
            enum: ["compliant", "non_compliant", "needs_review", "insufficient_evidence"],
          },
          explanation: str,
          source_document: nstr,
          page: nint,
          missing_information: str,
          corrective_action: str,
          uncertainty: str,
        }),
      ),
      summary: str,
    }),
    ComplianceZ,
  );
}

// ---------- Agent 3: Evidence & explanation ----------
const ExplainZ = z.object({
  explanations: z.array(
    z.object({
      finding_id: z.string(),
      what_detected: z.string(),
      explanation: z.string(),
      documents: z.array(z.object({ file_name: z.string(), page: z.number().int().nullable() })),
      conflicting_values: z.string(),
      rule: z.string(),
      reasoning: z.string(),
      limitations: z.string(),
      next_action: z.string(),
    }),
  ),
  overall_summary: z.string(),
});
export type ExplainOutput = z.infer<typeof ExplainZ>;
export function runExplanationAgent(context: unknown) {
  return structured(
    "finding_explanations",
    `You are the Evidence & Explanation Agent. For each important finding supplied (use its exact finding_id), explain for a human investigator: what was detected, why it was flagged, which documents and pages are involved, which values conflict, which requirement applied, which evidence supports it, what remains uncertain and what to examine next.
Use ONLY the supplied findings, extracted fields and evidence. Do not invent evidence, do not change severities or conclusions, do not add new findings. When evidence is contradictory or insufficient, say so explicitly in limitations.`,
    [
      {
        type: "input_text",
        text: `Findings and evidence (JSON):\n${JSON.stringify(context)}\nReturn JSON.`,
      },
    ],
    obj({
      explanations: arr(
        obj({
          finding_id: str,
          what_detected: str,
          explanation: str,
          documents: arr(obj({ file_name: str, page: nint })),
          conflicting_values: str,
          rule: str,
          reasoning: str,
          limitations: str,
          next_action: str,
        }),
      ),
      overall_summary: str,
    }),
    ExplainZ,
  );
}
