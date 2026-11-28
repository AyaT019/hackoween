import { Link } from "@tanstack/react-router";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DemoBadge, StatusBadge, fmtDate, fmtMoney } from "@/components/verity/status";
import type { listInvestigations } from "@/lib/queries";

export function InvestigationTable({
  rows,
  loading,
}: {
  rows: Awaited<ReturnType<typeof listInvestigations>>;
  loading?: boolean;
}) {
  if (loading) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>;
  if (!rows.length)
    return <p className="p-6 text-sm text-muted-foreground">No investigations yet.</p>;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Reference</TableHead>
          <TableHead>Borrower</TableHead>
          <TableHead>Loan</TableHead>
          <TableHead className="text-right">Amount</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Analysis</TableHead>
          <TableHead>Created</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="font-mono text-xs">
              <Link
                to="/investigations/$id"
                params={{ id: r.id }}
                className="font-medium text-primary hover:underline"
              >
                {r.reference}
              </Link>
              {r.is_demo && (
                <span className="ml-2">
                  <DemoBadge />
                </span>
              )}
            </TableCell>
            <TableCell>{r.borrowers?.full_name ?? "—"}</TableCell>
            <TableCell className="font-mono text-xs">{r.loans?.loan_reference ?? "—"}</TableCell>
            <TableCell className="text-right tabular-nums">
              {fmtMoney(r.loans?.amount, r.loans?.currency ?? "EUR")}
            </TableCell>
            <TableCell>
              <StatusBadge value={r.status} />
            </TableCell>
            <TableCell>
              <StatusBadge value={r.analysis_status} />
            </TableCell>
            <TableCell className="text-muted-foreground">{fmtDate(r.created_at)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
