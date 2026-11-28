import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/verity/status";
import { listInvestigations } from "@/lib/queries";
import { InvestigationTable } from "@/components/verity/investigation-table";

const STATUSES = ["all", "pending", "processing", "awaiting_review", "completed"];

export const Route = createFileRoute("/_authenticated/investigations/")({
  validateSearch: (s: Record<string, unknown>): { q?: string; status?: string } => ({
    ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}),
    ...(typeof s["status"] === "string" ? { status: s["status"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Investigations — Verity" },
      { name: "description", content: "All investigations." },
      { property: "og:title", content: "Investigations — Verity" },
      { property: "og:description", content: "All investigations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: List,
});

function List() {
  const { q, status } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data = [], isLoading } = useQuery({
    queryKey: ["investigations"],
    queryFn: listInvestigations,
  });
  const term = (q ?? "").toLowerCase();
  const rows = data.filter(
    (r) =>
      (!status || status === "all" || r.status === status) &&
      (!term ||
        [
          r.reference,
          r.borrowers?.full_name,
          r.loans?.loan_reference,
          r.insurance_applications?.policy_number,
        ].some((v) => v?.toLowerCase().includes(term))),
  );
  return (
    <div>
      <PageHeader
        title="Investigations"
        subtitle={`${rows.length} of ${data.length} investigations`}
        actions={
          <Button asChild>
            <Link to="/investigations/new">
              <Plus className="mr-1 h-4 w-4" />
              New Investigation
            </Link>
          </Button>
        }
      />
      <div className="space-y-4 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="max-w-xs"
            placeholder="Filter…"
            defaultValue={q ?? ""}
            onChange={(e) =>
              navigate({
                to: ".",
                search: ({ q: _q, ...p }) => (e.target.value ? { ...p, q: e.target.value } : p),
              })
            }
          />
          {STATUSES.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={(status ?? "all") === s ? "default" : "outline"}
              onClick={() =>
                navigate({
                  to: ".",
                  search: ({ status: _s, ...p }) => (s === "all" ? p : { ...p, status: s }),
                })
              }
            >
              {s.replace(/_/g, " ")}
            </Button>
          ))}
        </div>
        <Card className="p-0">
          <InvestigationTable rows={rows} loading={isLoading} />
        </Card>
      </div>
    </div>
  );
}
