import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { listInvestigations } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "Reports — Verity" },
      { name: "description", content: "Investigation reports." },
      { property: "og:title", content: "Reports — Verity" },
      { property: "og:description", content: "Investigation reports." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Reports,
});

function Reports() {
  const { data = [] } = useQuery({ queryKey: ["investigations"], queryFn: listInvestigations });
  const rows = data.filter((r) => r.analysis_status !== "not_run" || r.status === "completed");
  return (
    <div>
      <PageHeader title="Reports" subtitle="Printable reports for analysed investigations" />
      <div className="p-6">
        <Card className="p-0">
          {!rows.length ? (
            <p className="p-6 text-sm text-muted-foreground">
              No analysed investigations yet. Run an analysis from an investigation workspace.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Borrower</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Updated</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">{r.reference}</TableCell>
                    <TableCell>{r.borrowers?.full_name}</TableCell>
                    <TableCell>
                      <StatusBadge value={r.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {fmtDateTime(r.updated_at)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" asChild>
                        <Link to="/investigations/$id/report" params={{ id: r.id }}>
                          <FileText className="mr-1 h-3.5 w-3.5" />
                          Open report
                        </Link>
                      </Button>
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
