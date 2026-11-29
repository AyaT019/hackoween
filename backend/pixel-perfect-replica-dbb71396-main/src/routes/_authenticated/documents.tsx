import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader, StatusBadge, fmtDateTime } from "@/components/verity/status";
import { DOC_TYPE_LABEL } from "@/lib/fields";

export const Route = createFileRoute("/_authenticated/documents")({
  head: () => ({
    meta: [
      { title: "Documents — Verity" },
      { name: "description", content: "All case documents." },
      { property: "og:title", content: "Documents — Verity" },
      { property: "og:description", content: "All case documents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Docs,
});

function Docs() {
  const { data = [], isLoading } = useQuery({
    queryKey: ["all-documents"],
    queryFn: async () =>
      (
        await supabase
          .from("documents")
          .select(
            "id,file_name,side,classified_type,status,processing_mode,created_at,investigation_id,investigations(reference)",
          )
          .order("created_at", { ascending: false })
      ).data ?? [],
  });
  return (
    <div>
      <PageHeader
        title="Documents"
        subtitle={`${data.length} documents across your investigations`}
      />
      <div className="p-6">
        <Card className="p-0">
          {isLoading ? (
            <p className="p-6 text-sm text-muted-foreground">Loading…</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>File</TableHead>
                  <TableHead>Investigation</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead>Classification</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Uploaded</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.file_name}</TableCell>
                    <TableCell>
                      <Link
                        to="/investigations/$id"
                        params={{ id: d.investigation_id }}
                        className="font-mono text-xs text-primary hover:underline"
                      >
                        {d.investigations?.reference}
                      </Link>
                    </TableCell>
                    <TableCell className="capitalize">{d.side}</TableCell>
                    <TableCell>{DOC_TYPE_LABEL[d.classified_type ?? "other"]}</TableCell>
                    <TableCell>
                      <StatusBadge value={d.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {d.processing_mode ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {fmtDateTime(d.created_at)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>
    </div>
  );
}
