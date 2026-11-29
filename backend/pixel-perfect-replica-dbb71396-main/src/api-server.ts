/**
 * Standalone HTTP API server for the pipeline functions.
 * Run with: npm run api  (or npx tsx src/api-server.ts)
 * Exposes:
 *   POST /api/process-document  { documentId, force? }
 *   POST /api/run-analysis      { investigationId }
 *   GET  /api/health
 */

import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { resolve } from "node:path";

function loadEnv() {
  try {
    const envPath = resolve(process.cwd(), ".env");
    const content = readFileSync(envPath, "utf-8");
    for (const line of content.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // ignore if no .env
  }
}
loadEnv();

const PORT = Number(process.env.API_PORT ?? 3005);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? "*";

// System user ID used when no real auth is present (hackathon demo bypass)
const SYSTEM_USER_ID = "00000000-0000-0000-0000-000000000000";

function setCorsHeaders(res: ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", CORS_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
}

function sendJson(res: ServerResponse, data: unknown, status = 200) {
  setCorsHeaders(res);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function sendError(res: ServerResponse, msg: string, status = 500) {
  sendJson(res, { error: msg }, status);
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const text = Buffer.concat(chunks).toString("utf-8").trim();
  if (!text) return {};
  return JSON.parse(text) as Record<string, unknown>;
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);

  if (req.method === "OPTIONS") {
    setCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  if (url.pathname === "/api/health") {
    sendJson(res, { ok: true, ts: new Date().toISOString() });
    return;
  }

  if (url.pathname === "/api/process-document" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const documentId = typeof body.documentId === "string" ? body.documentId : "";
      const force = Boolean(body.force);
      if (!documentId) {
        sendError(res, "documentId is required", 400);
        return;
      }

      const { processDocument } = await import("./lib/server/pipeline.server");
      const result = await processDocument(documentId, SYSTEM_USER_ID, force);
      sendJson(res, result);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[process-document]", e);
      sendError(res, msg);
    }
    return;
  }

  if (url.pathname === "/api/run-analysis" && req.method === "POST") {
    try {
      const body = await readJsonBody(req);
      const investigationId = typeof body.investigationId === "string" ? body.investigationId : "";
      if (!investigationId) {
        sendError(res, "investigationId is required", 400);
        return;
      }

      const { supabaseAdmin } = await import("./integrations/supabase/client.server");
      const { runAnalysis } = await import("./lib/server/pipeline.server");
      const result = await runAnalysis(investigationId, SYSTEM_USER_ID, supabaseAdmin);
      sendJson(res, result);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[run-analysis]", e);
      sendError(res, msg);
    }
    return;
  }

  setCorsHeaders(res);
  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, () => {
  console.log(`\n🚀 Pipeline API server listening on http://localhost:${PORT}`);
  console.log(`   CORS origin: ${CORS_ORIGIN}`);
  console.log(`   Supabase URL: ${process.env.SUPABASE_URL ?? "(not set)"}\n`);
});
