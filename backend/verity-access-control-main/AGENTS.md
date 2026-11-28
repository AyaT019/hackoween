<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
## Verity architecture
- Deterministic checks live in `src/lib/verification/engine.ts` as pure functions with tests in `src/test/verification.test.ts`; AI never replaces exact comparisons.
- AI work (extraction + three agents) runs only server-side in `src/lib/server/*.server.ts` via `@lovable.dev/ai-gateway` with strict JSON schemas validated by Zod.
- Server functions in `src/lib/pipeline.functions.ts` first read the record through the caller's RLS client, then use the admin client for pipeline writes (checks, agent runs, explanations are not user-writable).
- Re-runs mark previous checks/findings `superseded` instead of deleting them; resolutions and audit events are insert-only.
- Medical data (`health_declarations`, `is_medical` documents/fields) is RLS-restricted to insurance reviewers and admins and is never sent to the AI agents.
- Schema changes go through the Lovable Cloud migration tool (supabase/migrations/).
- Overdue/SLA and agent "needs retry" are derived at read time in `src/lib/management.ts` (tested in `src/test/management.test.ts`), never stored or cron-updated.
- Assignment, status/priority/escalation history and in-app notifications are written by DB triggers on `investigations`/`agent_runs`, so every write path records them.
- Rule edits bump `version` and snapshot into `rule_versions` via triggers; the pipeline applies only active rules with `effective_from <= today` and records the versions used in `agent_runs.input_refs.rule_versions`.
- Bump `INSTRUCTION_VERSION` in `ai.server.ts` whenever an agent prompt or schema changes; it is stored per run.
- Six roles: platform_admin, bank_admin, insurance_admin, bank_reviewer, insurance_reviewer, supervisor. Org admins act only within orgs they belong to (`is_org_admin`); health data needs `can_see_medical()` (insurance reviewer/admin or platform admin).
- Open Phase 2 work is tracked in `roadmap.md`.
