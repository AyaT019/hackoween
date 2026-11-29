import { useServerFn } from "@tanstack/react-start";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { policySourceFn } from "@/lib/policy.functions";
import type { PolicyCitation } from "@/lib/policy-rag";
export function PolicyCitations({ citations }: { citations: unknown }) {
  const source = useServerFn(policySourceFn);
  const list = (Array.isArray(citations) ? citations : []) as PolicyCitation[];
  async function open(c: PolicyCitation) {
    const popup = window.open("about:blank", "_blank");
    try { const url = await source({ data: { documentId: c.document_id } }); if (popup) { popup.opener = null; popup.location.href = `${url}${c.page ? `#page=${c.page}` : ""}`; } }
    catch (e) { popup?.close(); toast.error(e instanceof Error ? e.message : "Policy source unavailable."); }
  }
  if (!list.length) return null;
  return <ul className="space-y-1 text-xs">{list.map(c => <li key={c.chunk_id}>
    <Button variant="link" size="sm" className="h-auto whitespace-normal p-0 text-left text-xs" onClick={() => open(c)}><ExternalLink className="h-3 w-3 shrink-0" />Policy: {c.title} · v{c.version} · {c.section}{c.page ? ` · p.${c.page}` : ""}</Button>
    {c.excerpt && <q className="block italic text-muted-foreground">{c.excerpt}</q>}
    <span className="block break-all font-mono text-muted-foreground">Passage {c.chunk_id}</span>
  </li>)}</ul>;
}