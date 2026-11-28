-- helpers
create or replace function public.can_see_medical() returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'insurance_reviewer') or public.has_role(auth.uid(), 'insurance_admin') or public.has_role(auth.uid(), 'platform_admin')
$$;
create or replace function public.is_supervisor() returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'supervisor') or public.has_role(auth.uid(), 'platform_admin')
$$;
create or replace function public.is_org_admin(_org uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'platform_admin')
    or exists (
      select 1 from public.organizations o
      join public.organization_memberships m on m.organization_id = o.id and m.user_id = auth.uid()
      where o.id = _org and (
        (o.kind = 'bank' and public.has_role(auth.uid(), 'bank_admin')) or
        (o.kind = 'insurer' and public.has_role(auth.uid(), 'insurance_admin')))
    )
$$;
create or replace function public.has_any_role() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid())
$$;
revoke execute on function public.is_supervisor(), public.is_org_admin(uuid), public.has_any_role() from public, anon;
grant execute on function public.is_supervisor(), public.is_org_admin(uuid), public.has_any_role() to authenticated, service_role;

-- org admins manage their org's memberships and reviewer roles
create policy "Org admins read their org memberships" on public.organization_memberships for select to authenticated using ((select public.is_org_admin(organization_id)));
create policy "Org admins add memberships" on public.organization_memberships for insert to authenticated with check ((select public.is_org_admin(organization_id)));
create policy "Org admins remove memberships" on public.organization_memberships for delete to authenticated using ((select public.is_org_admin(organization_id)) and user_id <> (select auth.uid()));
create policy "Org admins read member roles" on public.user_roles for select to authenticated using (
  (public.has_role((select auth.uid()), 'bank_admin') or public.has_role((select auth.uid()), 'insurance_admin'))
  and user_id in (select public.colleague_user_ids()));
create policy "Org admins grant reviewer roles" on public.user_roles for insert to authenticated with check (
  user_id in (select public.colleague_user_ids()) and (
   (role = 'bank_reviewer' and public.has_role((select auth.uid()), 'bank_admin')) or
   (role = 'insurance_reviewer' and public.has_role((select auth.uid()), 'insurance_admin'))));
create policy "Org admins revoke reviewer roles" on public.user_roles for delete to authenticated using (
  user_id in (select public.colleague_user_ids()) and (
   (role = 'bank_reviewer' and public.has_role((select auth.uid()), 'bank_admin')) or
   (role = 'insurance_reviewer' and public.has_role((select auth.uid()), 'insurance_admin'))));

-- teams
create table public.teams (id uuid primary key default gen_random_uuid(), name text not null, organization_id uuid references public.organizations(id) on delete set null, created_at timestamptz not null default now());
create table public.team_members (id uuid primary key default gen_random_uuid(), team_id uuid not null references public.teams(id) on delete cascade, user_id uuid not null references public.profiles(id) on delete cascade, unique (team_id, user_id));
grant select, insert, update, delete on public.teams, public.team_members to authenticated;
grant all on public.teams, public.team_members to service_role;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
create policy "Role holders read teams" on public.teams for select to authenticated using ((select public.has_any_role()));
create policy "Supervisors manage teams" on public.teams for all to authenticated using ((select public.is_supervisor())) with check ((select public.is_supervisor()));
create policy "Role holders read team members" on public.team_members for select to authenticated using ((select public.has_any_role()));
create policy "Supervisors manage team members" on public.team_members for all to authenticated using ((select public.is_supervisor())) with check ((select public.is_supervisor()));

-- investigation management fields
alter table public.investigations
  add column priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  add column escalation_level int not null default 0 check (escalation_level between 0 and 3),
  add column due_at timestamptz default (now() + interval '5 days'),
  add column team_id uuid references public.teams(id) on delete set null,
  add column awaiting_external_docs boolean not null default false;
update public.investigations set due_at = created_at + interval '5 days' where due_at is null;

create table public.investigation_assignments (id uuid primary key default gen_random_uuid(), investigation_id uuid not null references public.investigations(id) on delete cascade, assigned_to uuid, previous_assignee uuid, assigned_by uuid, created_at timestamptz not null default now());
create index investigation_assignments_inv_idx on public.investigation_assignments(investigation_id, created_at desc);
create table public.investigation_status_history (id uuid primary key default gen_random_uuid(), investigation_id uuid not null references public.investigations(id) on delete cascade, field text not null, from_value text, to_value text, changed_by uuid, created_at timestamptz not null default now());
create index investigation_status_history_inv_idx on public.investigation_status_history(investigation_id, created_at desc);
grant select on public.investigation_assignments, public.investigation_status_history to authenticated;
grant all on public.investigation_assignments, public.investigation_status_history to service_role;
alter table public.investigation_assignments enable row level security;
alter table public.investigation_status_history enable row level security;
create policy "Read assignment history" on public.investigation_assignments for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Read status history" on public.investigation_status_history for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));

-- notifications
create table public.notifications (id uuid primary key default gen_random_uuid(), user_id uuid not null, investigation_id uuid references public.investigations(id) on delete cascade, kind text not null, title text not null, read_at timestamptz, created_at timestamptz not null default now());
create index notifications_user_idx on public.notifications(user_id, created_at desc);
grant select, update on public.notifications to authenticated;
grant all on public.notifications to service_role;
alter table public.notifications enable row level security;
create policy "Read own notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "Mark own notifications read" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.track_investigation_changes() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.investigation_assignments (investigation_id, assigned_to, previous_assignee, assigned_by) values (new.id, new.assigned_to, old.assigned_to, auth.uid());
    if new.assigned_to is not null then
      insert into public.notifications (user_id, investigation_id, kind, title) values (new.assigned_to, new.id, 'assignment', 'You were assigned investigation ' || new.reference);
    end if;
  end if;
  if new.status is distinct from old.status then
    insert into public.investigation_status_history (investigation_id, field, from_value, to_value, changed_by) values (new.id, 'status', old.status, new.status, auth.uid());
    if new.status = 'awaiting_review' and new.assigned_to is not null then
      insert into public.notifications (user_id, investigation_id, kind, title) values (new.assigned_to, new.id, 'review', 'Investigation ' || new.reference || ' is ready for human review');
    end if;
    if new.status = 'completed' and new.assigned_to is not null then
      insert into public.notifications (user_id, investigation_id, kind, title) values (new.assigned_to, new.id, 'completed', 'Investigation ' || new.reference || ' was completed');
    end if;
  end if;
  if new.priority is distinct from old.priority then
    insert into public.investigation_status_history (investigation_id, field, from_value, to_value, changed_by) values (new.id, 'priority', old.priority, new.priority, auth.uid());
  end if;
  if new.escalation_level is distinct from old.escalation_level then
    insert into public.investigation_status_history (investigation_id, field, from_value, to_value, changed_by) values (new.id, 'escalation', old.escalation_level::text, new.escalation_level::text, auth.uid());
  end if;
  return new;
end; $$;
create trigger investigations_track_changes after update on public.investigations for each row execute function public.track_investigation_changes();

-- agent observability
alter table public.agent_runs drop constraint if exists agent_runs_status_check;
alter table public.agent_runs add constraint agent_runs_status_check check (status in ('queued','running','completed','failed','skipped','needs_retry'));
alter table public.agent_runs
  add column attempt int not null default 1,
  add column retry_of uuid references public.agent_runs(id) on delete set null,
  add column instruction_version text,
  add column duration_ms int generated always as ((extract(epoch from (finished_at - started_at)) * 1000)::int) stored;
create index agent_runs_agent_idx on public.agent_runs(agent, created_at desc);

create or replace function public.notify_agent_failure() returns trigger language plpgsql security definer set search_path = public as $$
declare a uuid; r text;
begin
  if new.status = 'failed' and old.status is distinct from 'failed' then
    select assigned_to, reference into a, r from public.investigations where id = new.investigation_id;
    if a is not null then
      insert into public.notifications (user_id, investigation_id, kind, title) values (a, new.investigation_id, 'agent_failure', initcap(new.agent) || ' agent failed on ' || r);
    end if;
  end if;
  return new;
end; $$;
create trigger agent_runs_notify_failure after update on public.agent_runs for each row execute function public.notify_agent_failure();

-- verification rule management
alter table public.verification_rules
  add column organization_id uuid references public.organizations(id) on delete set null,
  add column category text not null default 'document_completeness' check (category in ('identity','financial','employment','loan','insurance_coverage','document_completeness','timeline','cross_party')),
  add column severity text not null default 'medium' check (severity in ('low','medium','high','critical')),
  add column conditions jsonb not null default '{}'::jsonb,
  add column comparison_method text not null default 'threshold' check (comparison_method in ('exact','tolerance','threshold','range','list_membership','presence','date_window')),
  add column expected_behavior text,
  add column product text,
  add column effective_from date not null default current_date,
  add column version int not null default 1,
  add column active boolean not null default true,
  add column created_by uuid;
update public.verification_rules set effective_from = '2026-01-01', category = case
  when key in ('min_entry_age','max_entry_age','max_age_at_coverage_end') then 'identity'
  when key in ('amount_tolerance_pct','income_tolerance_pct','max_debt_ratio','premium_rate_range') then 'financial'
  when key = 'excluded_occupations' then 'employment'
  when key in ('min_insured_to_loan_ratio','coverage_duration_tolerance_months') then 'insurance_coverage'
  else 'document_completeness' end,
  comparison_method = case
  when key in ('amount_tolerance_pct','income_tolerance_pct','coverage_duration_tolerance_months') then 'tolerance'
  when key = 'premium_rate_range' then 'range'
  when key in ('excluded_occupations','required_bank_documents','required_insurance_documents') then 'list_membership'
  else 'threshold' end;

create table public.rule_versions (id uuid primary key default gen_random_uuid(), rule_id uuid not null references public.verification_rules(id) on delete cascade, version int not null, snapshot jsonb not null, changed_by uuid, created_at timestamptz not null default now(), unique (rule_id, version));
grant select on public.rule_versions to authenticated;
grant all on public.rule_versions to service_role;
alter table public.rule_versions enable row level security;
create policy "Role holders read rule history" on public.rule_versions for select to authenticated using ((select public.has_any_role()));

create or replace function public.bump_rule_version() returns trigger language plpgsql set search_path = public as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  new.key := old.key;
  return new;
end; $$;
create trigger verification_rules_bump before update on public.verification_rules for each row execute function public.bump_rule_version();
create or replace function public.snapshot_rule() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.rule_versions (rule_id, version, snapshot, changed_by) values (new.id, new.version, to_jsonb(new), auth.uid());
  return new;
end; $$;
create trigger verification_rules_snapshot after insert or update on public.verification_rules for each row execute function public.snapshot_rule();
insert into public.rule_versions (rule_id, version, snapshot) select id, version, to_jsonb(r) from public.verification_rules r;

grant insert on public.verification_rules to authenticated;
drop policy if exists "Admins update rules" on public.verification_rules;
create policy "Rule admins create rules" on public.verification_rules for insert to authenticated with check (
  created_by = (select auth.uid()) and (
    public.has_role((select auth.uid()), 'platform_admin') or (organization_id is not null and public.is_org_admin(organization_id))));
create policy "Rule admins update rules" on public.verification_rules for update to authenticated using (
  public.has_role((select auth.uid()), 'platform_admin') or (organization_id is not null and public.is_org_admin(organization_id)))
  with check (public.has_role((select auth.uid()), 'platform_admin') or (organization_id is not null and public.is_org_admin(organization_id)));

-- document versions and replacements
alter table public.documents add column version int not null default 1, add column previous_version_id uuid references public.documents(id) on delete set null;
create table public.document_replacements (id uuid primary key default gen_random_uuid(), investigation_id uuid not null references public.investigations(id) on delete cascade, original_document_id uuid not null references public.documents(id) on delete cascade, new_document_id uuid not null references public.documents(id) on delete cascade, original_file text, new_file text, replaced_by_user uuid not null, reason text not null, affected_checks jsonb not null default '[]'::jsonb, created_at timestamptz not null default now());
create index document_replacements_inv_idx on public.document_replacements(investigation_id);
grant select, insert on public.document_replacements to authenticated;
grant all on public.document_replacements to service_role;
alter table public.document_replacements enable row level security;
create policy "Read replacements" on public.document_replacements for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Record replacements" on public.document_replacements for insert to authenticated with check (replaced_by_user = (select auth.uid()) and investigation_id in (select public.accessible_investigation_ids()));

-- duplicate detection across cases the caller may open
create or replace function public.find_duplicate_documents(_investigation uuid)
returns table (document_id uuid, file_name text, sha256 text, other_document_id uuid, other_file_name text, other_investigation_id uuid, other_reference text)
language sql stable security definer set search_path = public as $$
  select d.id, d.file_name, d.sha256, o.id, o.file_name, o.investigation_id, i.reference
  from public.documents d
  join public.documents o on o.sha256 = d.sha256 and o.id <> d.id
  join public.investigations i on i.id = o.investigation_id
  where d.investigation_id = _investigation
    and d.sha256 is not null
    and _investigation in (select public.accessible_investigation_ids())
    and o.investigation_id in (select public.accessible_investigation_ids())
    and ((not d.is_medical and not o.is_medical) or public.can_see_medical())
$$;
revoke execute on function public.find_duplicate_documents(uuid) from public, anon;
grant execute on function public.find_duplicate_documents(uuid) to authenticated, service_role;