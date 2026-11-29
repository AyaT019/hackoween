import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Every call first reads the record through the caller's own access rules; only then
// does privileged pipeline work run.

export const processDocumentFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ documentId: z.string().uuid(), force: z.boolean().optional() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { data: doc } = await context.supabase
      .from("documents")
      .select("id")
      .eq("id", data.documentId)
      .maybeSingle();
    if (!doc) throw new Error("Document not found or access denied");
    const { processDocument } = await import("./server/pipeline.server");
    return processDocument(data.documentId, context.userId, data.force ?? false);
  });

export const runAnalysisFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ investigationId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: inv } = await context.supabase
      .from("investigations")
      .select("id,status")
      .eq("id", data.investigationId)
      .maybeSingle();
    if (!inv) throw new Error("Investigation not found or access denied");
    if (inv.status === "completed")
      throw new Error("Investigation is completed; reopen it before re-running analysis.");
    const { runAnalysis } = await import("./server/pipeline.server");
    return runAnalysis(data.investigationId, context.userId, context.supabase);
  });
