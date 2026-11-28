import { cn } from "@/lib/utils";

const tone: Record<string, string> = {
  pass: "bg-success-soft text-success border-success/30",
  compliant: "bg-success-soft text-success border-success/30",
  processed: "bg-success-soft text-success border-success/30",
  completed: "bg-success-soft text-success border-success/30",
  resolved: "bg-success-soft text-success border-success/30",
  explained: "bg-info-soft text-primary border-primary/30",
  confirmed: "bg-info-soft text-primary border-primary/30",
  fail: "bg-danger-soft text-destructive border-destructive/30",
  non_compliant: "bg-danger-soft text-destructive border-destructive/30",
  failed: "bg-danger-soft text-destructive border-destructive/30",
  high: "bg-danger-soft text-destructive border-destructive/30",
  critical: "bg-destructive text-destructive-foreground border-destructive",
  escalated: "bg-danger-soft text-destructive border-destructive/30",
  warning: "bg-warning-soft text-foreground border-warning/50",
  medium: "bg-warning-soft text-foreground border-warning/50",
  needs_review: "bg-warning-soft text-foreground border-warning/50",
  awaiting_review: "bg-warning-soft text-foreground border-warning/50",
  partial: "bg-warning-soft text-foreground border-warning/50",
  open: "bg-warning-soft text-foreground border-warning/50",
  processing: "bg-info-soft text-primary border-primary/30",
  running: "bg-info-soft text-primary border-primary/30",
  queued: "bg-muted text-muted-foreground",
};
export const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function StatusBadge({
  value,
  className,
}: {
  value: string | null | undefined;
  className?: string;
}) {
  const v = value ?? "unknown";
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded border px-1.5 py-0.5 text-[11px] font-medium",
        tone[v] ?? "bg-muted text-muted-foreground border-border",
        className,
      )}
    >
      {label(v)}
    </span>
  );
}
export function DemoBadge() {
  return (
    <span className="inline-flex items-center rounded border border-teal/40 bg-accent px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-foreground">
      Fictional demo
    </span>
  );
}
export const fmtDate = (s: string | null | undefined) =>
  s
    ? new Date(s).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "—";
export const fmtDateTime = (s: string | null | undefined) =>
  s
    ? new Date(s).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
export const fmtMoney = (n: number | null | undefined, cur = "EUR") =>
  n === null || n === undefined
    ? "—"
    : new Intl.NumberFormat("en-GB", {
        style: "currency",
        currency: cur || "EUR",
        maximumFractionDigits: 2,
      }).format(n);

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b bg-card px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="truncate text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </div>
  );
}
