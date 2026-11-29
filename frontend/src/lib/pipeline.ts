// Client-side helpers that call the Next.js API proxy routes,
// which in turn forward to the backend pipeline API server.

/** Trigger AI extraction on a just-uploaded document. */
export async function processDocument(documentId: string, force = false) {
  const res = await fetch("/api/process-document", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ documentId, force }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<{
    status: string;
    skipped: boolean;
    message: string;
  }>;
}

/** Run the full fraud + compliance + explanation analysis on an investigation. */
export async function runAnalysis(investigationId: string) {
  const res = await fetch("/api/run-analysis", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ investigationId }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<{
    runId: string;
    checks: number;
    flagged: number;
    fraudOk: boolean;
    compOk: boolean;
    explOk: boolean;
    published: boolean;
  }>;
}
