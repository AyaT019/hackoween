import { Link, Outlet, getRouteApi, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  FileSearch,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Bot,
  ListChecks,
} from "lucide-react";
import { useState } from "react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { ROLE_LABEL, can } from "@/lib/session";
import { useQuery } from "@tanstack/react-query";

const route = getRouteApi("/_authenticated");
const NAV = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Investigations", url: "/investigations", icon: FileSearch },
  { title: "New Investigation", url: "/investigations/new", icon: Plus },
  { title: "Documents", url: "/documents", icon: FolderOpen },
  { title: "Knowledge Library", url: "/policies", icon: FileText },
  { title: "Reports", url: "/reports", icon: FileText },
  { title: "Supervision", url: "/supervisor", icon: Users, need: "supervisor" },
  { title: "AI Agents", url: "/agents", icon: Bot, need: "monitor" },
  { title: "Rules", url: "/rules", icon: ListChecks },
  { title: "Settings", url: "/settings", icon: Settings },
] as const;

function AppSidebar() {
  const { state } = useSidebar();
  const { session } = route.useRouteContext();
  const perms = can(session);
  const nav = NAV.filter((n) =>
    !("need" in n)
      ? true
      : n.need === "supervisor"
        ? perms.supervisor
        : perms.supervisor || perms.orgAdmin,
  );
  const path = useRouterState({ select: (r) => r.location.pathname });
  const active = (u: string) =>
    u === "/investigations"
      ? path === u ||
        (path.startsWith("/investigations/") && !path.startsWith("/investigations/new"))
      : path === u;
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          {state === "expanded" && (
            <div className="min-w-0">
              <div className="font-semibold tracking-tight text-sidebar-accent-foreground">
                Verity
              </div>
              <div className="truncate text-xs text-sidebar-foreground/70">
                Borrower insurance verification
              </div>
            </div>
          )}
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.map((n) => (
                <SidebarMenuItem key={n.url}>
                  <SidebarMenuButton asChild isActive={active(n.url)} tooltip={n.title}>
                    <Link to={n.url}>
                      <n.icon className="h-4 w-4" />
                      <span>{n.title}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        {state === "expanded" && (
          <p className="px-2 pb-2 text-[11px] leading-snug text-sidebar-foreground/60">
            Demo environment · fictional data only
          </p>
        )}
      </SidebarFooter>
    </Sidebar>
  );
}

export function AppShell() {
  const { session } = route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const { data: notes, refetch: refetchNotes } = useQuery({
    queryKey: ["notifications"],
    refetchInterval: 60_000,
    queryFn: async () =>
      (
        await supabase
          .from("notifications")
          .select("id,title,investigation_id,read_at,created_at")
          .order("created_at", { ascending: false })
          .limit(20)
      ).data ?? [],
  });
  const unread = (notes ?? []).filter((n) => !n.read_at).length;
  async function markAllRead() {
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  return (
    <SidebarProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-card px-4">
            <SidebarTrigger />
            <form
              className="relative w-full max-w-md"
              onSubmit={(e) => {
                e.preventDefault();
                navigate({ to: "/investigations", search: { q } });
              }}
            >
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search borrower, reference, loan…"
                className="h-9 pl-8"
                aria-label="Search investigations"
              />
            </form>
            <div className="ml-auto flex items-center gap-2">
              <DropdownMenu
                onOpenChange={(o) => (o ? void refetchNotes() : unread && markAllRead())}
              >
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
                    <Bell className="h-4 w-4" />
                    {!!unread && (
                      <span className="absolute -right-0.5 -top-0.5 rounded-full bg-destructive px-1 text-[10px] font-semibold text-destructive-foreground">
                        {unread}
                      </span>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-80">
                  <DropdownMenuLabel>Notifications</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {!notes?.length && (
                    <p className="px-2 py-3 text-sm text-muted-foreground">No notifications yet.</p>
                  )}
                  {(notes ?? []).map((n) => (
                    <DropdownMenuItem
                      key={n.id}
                      onSelect={() =>
                        n.investigation_id &&
                        navigate({ to: "/investigations/$id", params: { id: n.investigation_id } })
                      }
                      className="flex flex-col items-start gap-0.5"
                    >
                      <span className={n.read_at ? "text-muted-foreground" : "font-medium"}>
                        {n.title}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(n.created_at).toLocaleString("en-GB")}
                      </span>
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-9 gap-2 px-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">
                      {session.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden text-left sm:block">
                      <span className="block text-sm font-medium leading-tight">
                        {session.name}
                      </span>
                      <span className="block text-xs leading-tight text-muted-foreground">
                        {session.roles.map((r) => ROLE_LABEL[r]).join(", ")}
                      </span>
                    </span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel className="font-normal">
                    <div className="text-sm font-medium">{session.email}</div>
                    <div className="text-xs text-muted-foreground">
                      {session.orgs.map((o) => o.name).join(" · ") || "No organization"}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link to="/settings">
                      <Settings className="mr-2 h-4 w-4" />
                      Settings
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={signOut}>
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main className="flex-1">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
