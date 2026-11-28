import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileSearch,
  Loader2,
  Plus,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/verity/status";
import { InvestigationTable } from "@/components/verity/investigation-table";
import { listInvestigations } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Verity" },
      { name: "description", content: "Investigation overview." },
      { property: "og:title", content: "Dashboard — Verity" },
      { property: "og:description", content: "Investigation overview." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const inv = useQuery({ queryKey: ["investigations"], queryFn: listInvestigations });
  const stats = useQuery({
    queryKey: ["dashboard-findings"],
    queryFn: async () => {
      const base = () =>
        supabase
          .from("verification_findings")
          .select("id", { count: "exact", head: true })
          .eq("superseded", false)
          .neq("status", "resolved");
      const [disc, susp] = await Promise.all([
        base().in("source", ["bank", "insurance", "cross"]),
        base().eq("source", "fraud_agent"),
      ]);
      return { discrepancies: disc.count ?? 0, suspicious: susp.count ?? 0 };
    },
  });
  const rows = inv.data ?? [];
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const cards = [
    { label: "Total investigations", value: rows.length, icon: FileSearch },
    { label: "Pending", value: count("pending"), icon: Clock },
    { label: "Processing", value: count("processing"), icon: Loader2 },
    { label: "Open discrepancies", value: stats.data?.discrepancies, icon: AlertTriangle },
    { label: "Suspicious indicators", value: stats.data?.suspicious, icon: ShieldAlert },
    { label: "Awaiting human review", value: count("awaiting_review"), icon: UserCheck },
    { label: "Completed", value: count("completed"), icon: CheckCircle2 },
  ];
  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Live overview of investigations you can access"
        actions={
          <Button asChild>
            <Link to="/investigations/new">
              <Plus className="mr-1 h-4 w-4" />
              New Investigation
            </Link>
          </Button>
        }
      />
      <div className="space-y-6 p-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          {cards.map((c) => (
            <Card key={c.label}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs font-medium">{c.label}</span>
                  <c.icon className="h-4 w-4" />
                </div>
                <div className="mt-2 text-2xl font-semibold tabular-nums">{c.value ?? "…"}</div>
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Recent investigations</CardTitle>
            <Button variant="link" asChild className="px-0">
              <Link to="/investigations">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <InvestigationTable rows={rows.slice(0, 8)} loading={inv.isLoading} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
