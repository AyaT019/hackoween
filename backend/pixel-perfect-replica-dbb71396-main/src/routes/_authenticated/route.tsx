import { createFileRoute, redirect } from "@tanstack/react-router";
import { loadSession } from "@/lib/session";
import { AppShell } from "@/components/verity/app-shell";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const session = await loadSession();
    if (!session) throw redirect({ to: "/auth" });
    return { session };
  },
  component: AppShell,
});
