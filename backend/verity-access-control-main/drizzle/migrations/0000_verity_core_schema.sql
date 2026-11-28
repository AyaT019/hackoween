create type public.app_role as enum ('platform_admin','bank_reviewer','insurance_reviewer','supervisor');

create table public.organizations (id uuid primary key default gen_random_uuid(), name text not null, kind text not null check (kind in ('bank','insurer')), is_demo boolean not null default false, created_at timestamptz not null default now());
create table public.profiles (id uuid primary key references auth.users(id) on delete cascade, full_name text, email text, created_at timestamptz not null default now());
create table public.user_roles (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete cascade not null, role public.app_role not null, unique (user_id, role));
create table public.organization_memberships (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade, organization_id uuid not null references public.organizations(id) on delete cascade, unique (user_id, organization_id));
create index organization_memberships_org_idx on public.organization_memberships(organization_id);

create sequence public.investigation_ref_seq start 1001;
create table public.investigations (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default ('VER-' || to_char(now(),'YYYY') || '-' || nextval('public.investigation_ref_seq')::text),
  status text not null default 'pending' check (status in ('draft','pending','processing','awaiting_review','completed')),
  analysis_status text not null default 'not_run',
  bank_org_id uuid not null references public.organizations(id),
  insurer_org_id uuid not null references public.organizations(id),
  assigned_to uuid references public.profiles(id),
  is_demo boolean not null default false,
  created_by uuid,
  final_resolution text,
  completed_at timestamptz,
  last_analysis_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index investigations_bank_idx on public.investigations(bank_org_id);
create index investigations_ins_idx on public.investigations(insurer_org_id);
create index investigations_assigned_idx on public.investigations(assigned_to);
create index investigations_created_idx on public.investigations(created_at desc);

create table public.borrowers (id uuid primary key default gen_random_uuid(), investigation_id uuid not null unique references public.investigations(id) on delete cascade, full_name text not null, id_number text, date_of_birth date, borrower_reference text);
create table public.loans (id uuid primary key default gen_random_uuid(), investigation_id uuid not null unique references public.investigations(id) on delete cascade, bank_name text, loan_reference text, amount numeric, currency text default 'EUR', duration_months int, start_date date, end_date date, declared_income numeric, employer_name text, employer_details text);
create table public.insurance_applications (id uuid primary key default gen_random_uuid(), investigation_id uuid not null unique references public.investigations(id) on delete cascade, provider text, product text, policy_number text, insured_amount numeric, coverage_start date, coverage_end date, premium_amount numeric, premium_frequency text default 'monthly', occupation text);
create table public.health_declarations (id uuid primary key default gen_random_uuid(), investigation_id uuid not null unique references public.investigations(id) on delete cascade, declaration text, conditions_declared boolean, created_at timestamptz not null default now());

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  side text not null check (side in ('bank','insurance')),
  declared_category text,
  classified_type text,
  classification_confidence numeric,
  classification_corrected_by uuid,
  storage_path text,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  sha256 text,
  processed_sha256 text,
  status text not null default 'uploaded' check (status in ('uploaded','processing','processed','needs_review','failed')),
  processing_mode text,
  page_count int,
  error text,
  attempts int not null default 0,
  analysis jsonb not null default '{}'::jsonb,
  is_medical boolean not null default false,
  replaced_by uuid,
  uploaded_by uuid,
  created_at timestamptz not null default now(),
  processed_at timestamptz
);
create index documents_inv_idx on public.documents(investigation_id);
create index documents_path_idx on public.documents(storage_path);

create table public.extracted_fields (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  document_id uuid references public.documents(id) on delete cascade,
  field_key text not null,
  field_group text not null default 'other',
  value text,
  original_value text,
  page int,
  confidence numeric,
  verification_status text not null default 'unverified' check (verification_status in ('unverified','confirmed','corrected')),
  source text not null default 'ai' check (source in ('ai','manual','demo')),
  is_medical boolean not null default false,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index extracted_fields_inv_idx on public.extracted_fields(investigation_id);
create index extracted_fields_doc_idx on public.extracted_fields(document_id);

create table public.verification_rules (id uuid primary key default gen_random_uuid(), key text not null unique, label text not null, value jsonb not null, rule_type text not null default 'business' check (rule_type in ('business','regulatory')), description text, updated_at timestamptz not null default now());

create table public.verification_checks (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  run_id uuid not null,
  service text not null check (service in ('bank','insurance','cross')),
  check_key text not null,
  title text not null,
  result text not null check (result in ('pass','fail','warning','insufficient','not_applicable')),
  severity text not null default 'low',
  explanation text,
  expected text,
  evidence jsonb not null default '[]'::jsonb,
  requirement text,
  recommended_action text,
  superseded boolean not null default false,
  created_at timestamptz not null default now()
);
create index verification_checks_inv_idx on public.verification_checks(investigation_id);

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  run_id uuid not null,
  agent text not null check (agent in ('fraud','compliance','explanation')),
  status text not null default 'queued' check (status in ('queued','running','completed','failed','skipped')),
  model text,
  input_refs jsonb not null default '{}'::jsonb,
  output jsonb,
  error text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index agent_runs_inv_idx on public.agent_runs(investigation_id);

create table public.verification_findings (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  run_id uuid,
  source text not null check (source in ('bank','insurance','cross','fraud_agent','compliance_agent','manual')),
  category text,
  title text not null,
  description text,
  severity text not null default 'medium' check (severity in ('low','medium','high','critical')),
  compliance_result text,
  status text not null default 'open' check (status in ('open','explained','escalated','resolved','confirmed')),
  evidence jsonb not null default '[]'::jsonb,
  conflicting_values jsonb not null default '[]'::jsonb,
  requirement text,
  recommended_action text,
  uncertainty text,
  check_id uuid references public.verification_checks(id) on delete set null,
  agent_run_id uuid references public.agent_runs(id) on delete set null,
  superseded boolean not null default false,
  created_at timestamptz not null default now()
);
create index verification_findings_inv_idx on public.verification_findings(investigation_id);
create index verification_findings_check_idx on public.verification_findings(check_id);
create index verification_findings_run_idx on public.verification_findings(agent_run_id);

create table public.agent_explanations (
  id uuid primary key default gen_random_uuid(),
  investigation_id uuid not null references public.investigations(id) on delete cascade,
  agent_run_id uuid not null references public.agent_runs(id) on delete cascade,
  finding_id uuid references public.verification_findings(id) on delete set null,
  explanation text, what_detected text, documents jsonb not null default '[]'::jsonb, conflicting_values text, rule text, reasoning text, limitations text, next_action text,
  created_at timestamptz not null default now()
);
create index agent_explanations_inv_idx on public.agent_explanations(investigation_id);
create index agent_explanations_run_idx on public.agent_explanations(agent_run_id);
create index agent_explanations_finding_idx on public.agent_explanations(finding_id);

create table public.investigation_notes (id uuid primary key default gen_random_uuid(), investigation_id uuid not null references public.investigations(id) on delete cascade, author_id uuid not null, kind text not null default 'note' check (kind in ('note','document_request')), body text not null, created_at timestamptz not null default now());
create index investigation_notes_inv_idx on public.investigation_notes(investigation_id);

create table public.finding_resolutions (id uuid primary key default gen_random_uuid(), finding_id uuid not null references public.verification_findings(id) on delete cascade, investigation_id uuid not null references public.investigations(id) on delete cascade, action text not null check (action in ('explained','escalated','resolved','confirmed','reopened')), reason text not null, user_id uuid not null, created_at timestamptz not null default now());
create index finding_resolutions_inv_idx on public.finding_resolutions(investigation_id);
create index finding_resolutions_finding_idx on public.finding_resolutions(finding_id);

create table public.audit_events (id uuid primary key default gen_random_uuid(), investigation_id uuid references public.investigations(id) on delete cascade, actor_id uuid, event_type text not null, details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());
create index audit_events_inv_idx on public.audit_events(investigation_id, created_at desc);

grant select on public.organizations, public.profiles, public.verification_rules to authenticated;
grant update on public.profiles, public.verification_rules to authenticated;
grant select, insert, delete on public.user_roles, public.organization_memberships to authenticated;
grant select, insert, update on public.investigations, public.borrowers, public.loans, public.insurance_applications, public.health_declarations, public.documents, public.extracted_fields, public.verification_findings to authenticated;
grant select on public.verification_checks, public.agent_runs, public.agent_explanations to authenticated;
grant select, insert on public.investigation_notes, public.finding_resolutions, public.audit_events to authenticated;
grant usage on sequence public.investigation_ref_seq to authenticated, service_role;
grant all on public.organizations, public.profiles, public.user_roles, public.organization_memberships, public.investigations, public.borrowers, public.loans, public.insurance_applications, public.health_declarations, public.documents, public.extracted_fields, public.verification_rules, public.verification_checks, public.agent_runs, public.verification_findings, public.agent_explanations, public.investigation_notes, public.finding_resolutions, public.audit_events to service_role;

create or replace function public.has_role(_user_id uuid, _role public.app_role) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.accessible_investigation_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select i.id from public.investigations i
  where public.has_role(auth.uid(), 'platform_admin')
     or i.bank_org_id in (select organization_id from public.organization_memberships where user_id = auth.uid())
     or i.insurer_org_id in (select organization_id from public.organization_memberships where user_id = auth.uid())
$$;
create or replace function public.user_org_ids() returns setof uuid language sql stable security definer set search_path = public as $$
  select organization_id from public.organization_memberships where user_id = auth.uid()
$$;
create or replace function public.can_see_medical() returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'insurance_reviewer') or public.has_role(auth.uid(), 'platform_admin')
$$;
CREATE OR REPLACE FUNCTION public.colleague_user_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT m.user_id FROM public.organization_memberships m
  WHERE m.organization_id IN (SELECT organization_id FROM public.organization_memberships WHERE user_id = auth.uid())
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.accessible_investigation_ids() from public, anon;
revoke execute on function public.user_org_ids() from public, anon;
revoke execute on function public.can_see_medical() from public, anon;
REVOKE EXECUTE ON FUNCTION public.colleague_user_ids() FROM public, anon;
grant execute on function public.has_role(uuid, public.app_role), public.accessible_investigation_ids(), public.user_org_ids(), public.can_see_medical(), public.colleague_user_ids() to authenticated, service_role;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.investigations enable row level security;
alter table public.borrowers enable row level security;
alter table public.loans enable row level security;
alter table public.insurance_applications enable row level security;
alter table public.health_declarations enable row level security;
alter table public.documents enable row level security;
alter table public.extracted_fields enable row level security;
alter table public.verification_rules enable row level security;
alter table public.verification_checks enable row level security;
alter table public.agent_runs enable row level security;
alter table public.verification_findings enable row level security;
alter table public.agent_explanations enable row level security;
alter table public.investigation_notes enable row level security;
alter table public.finding_resolutions enable row level security;
alter table public.audit_events enable row level security;

CREATE POLICY "Read relevant organizations" ON public.organizations FOR SELECT TO authenticated
USING (
  id IN (select public.user_org_ids())
  OR kind = 'insurer'
  OR id IN (select i.bank_org_id from public.investigations i where i.id in (select public.accessible_investigation_ids()))
  OR id IN (select i.insurer_org_id from public.investigations i where i.id in (select public.accessible_investigation_ids()))
  OR (select public.has_role((select auth.uid()), 'platform_admin'))
  OR (select public.has_role((select auth.uid()), 'supervisor'))
);
CREATE POLICY "Read own, colleague or as admin/supervisor" ON public.profiles FOR SELECT TO authenticated
USING (
  id = (select auth.uid())
  OR id IN (select public.colleague_user_ids())
  OR (select public.has_role((select auth.uid()), 'platform_admin'))
  OR (select public.has_role((select auth.uid()), 'supervisor'))
);
create policy "Users update own profile" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Read own roles or admin reads all" on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'platform_admin')));
create policy "Admins add roles" on public.user_roles for insert to authenticated with check ((select public.has_role((select auth.uid()), 'platform_admin')));
create policy "Admins remove roles" on public.user_roles for delete to authenticated using ((select public.has_role((select auth.uid()), 'platform_admin')));
create policy "Read own memberships or admin/supervisor" on public.organization_memberships for select to authenticated using (user_id = (select auth.uid()) or (select public.has_role((select auth.uid()), 'platform_admin')) or (select public.has_role((select auth.uid()), 'supervisor')));
create policy "Admins add memberships" on public.organization_memberships for insert to authenticated with check ((select public.has_role((select auth.uid()), 'platform_admin')));
create policy "Admins remove memberships" on public.organization_memberships for delete to authenticated using ((select public.has_role((select auth.uid()), 'platform_admin')));
create policy "Read accessible investigations" on public.investigations for select to authenticated using (
  (select public.has_role((select auth.uid()), 'platform_admin'))
  or bank_org_id in (select public.user_org_ids())
  or insurer_org_id in (select public.user_org_ids())
);
create policy "Create investigations for own orgs" on public.investigations for insert to authenticated with check (created_by = (select auth.uid()) and ((select public.has_role((select auth.uid()), 'platform_admin')) or bank_org_id in (select public.user_org_ids()) or insurer_org_id in (select public.user_org_ids())));
create policy "Update accessible investigations" on public.investigations for update to authenticated using (id in (select public.accessible_investigation_ids())) with check (id in (select public.accessible_investigation_ids()));
create policy "Read borrowers" on public.borrowers for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Insert borrowers" on public.borrowers for insert to authenticated with check (investigation_id in (select public.accessible_investigation_ids()));
create policy "Update borrowers" on public.borrowers for update to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Read loans" on public.loans for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Insert loans" on public.loans for insert to authenticated with check (investigation_id in (select public.accessible_investigation_ids()));
create policy "Update loans" on public.loans for update to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Read insurance" on public.insurance_applications for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Insert insurance" on public.insurance_applications for insert to authenticated with check (investigation_id in (select public.accessible_investigation_ids()));
create policy "Update insurance" on public.insurance_applications for update to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Insurance reviewers read health" on public.health_declarations for select to authenticated using ((select public.can_see_medical()) and investigation_id in (select public.accessible_investigation_ids()));
create policy "Insurance reviewers insert health" on public.health_declarations for insert to authenticated with check ((select public.can_see_medical()) and investigation_id in (select public.accessible_investigation_ids()));
create policy "Insurance reviewers update health" on public.health_declarations for update to authenticated using ((select public.can_see_medical()) and investigation_id in (select public.accessible_investigation_ids()));
create policy "Read documents" on public.documents for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()) and (not is_medical or (select public.can_see_medical())));
create policy "Insert documents" on public.documents for insert to authenticated with check (investigation_id in (select public.accessible_investigation_ids()) and (not is_medical or (select public.can_see_medical())));
create policy "Update documents" on public.documents for update to authenticated using (investigation_id in (select public.accessible_investigation_ids()) and (not is_medical or (select public.can_see_medical())));
create policy "Read fields" on public.extracted_fields for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()) and (not is_medical or (select public.can_see_medical())));
create policy "Insert fields" on public.extracted_fields for insert to authenticated with check (investigation_id in (select public.accessible_investigation_ids()) and (not is_medical or (select public.can_see_medical())));
create policy "Update fields" on public.extracted_fields for update to authenticated using (investigation_id in (select public.accessible_investigation_ids()) and (not is_medical or (select public.can_see_medical())));
CREATE POLICY "Users with a role read rules" ON public.verification_rules FOR SELECT TO authenticated
USING (EXISTS (select 1 from public.user_roles r where r.user_id = (select auth.uid())));
create policy "Admins update rules" on public.verification_rules for update to authenticated using ((select public.has_role((select auth.uid()), 'platform_admin')));
create policy "Read checks" on public.verification_checks for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Read agent runs" on public.agent_runs for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Read findings" on public.verification_findings for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Insert manual findings" on public.verification_findings for insert to authenticated with check (investigation_id in (select public.accessible_investigation_ids()));
create policy "Update finding status" on public.verification_findings for update to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Read explanations" on public.agent_explanations for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Read notes" on public.investigation_notes for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Add notes" on public.investigation_notes for insert to authenticated with check (author_id = (select auth.uid()) and investigation_id in (select public.accessible_investigation_ids()));
create policy "Read resolutions" on public.finding_resolutions for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()));
create policy "Add resolutions" on public.finding_resolutions for insert to authenticated with check (user_id = (select auth.uid()) and investigation_id in (select public.accessible_investigation_ids()));
create policy "Read audit" on public.audit_events for select to authenticated using (investigation_id in (select public.accessible_investigation_ids()) or (investigation_id is null and (select public.has_role((select auth.uid()), 'platform_admin'))));
create policy "Add audit" on public.audit_events for insert to authenticated with check (actor_id = (select auth.uid()) and (investigation_id is null or investigation_id in (select public.accessible_investigation_ids())));

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare first_user boolean;
begin
  insert into public.profiles (id, full_name, email) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email,'@',1)), new.email);
  select not exists (select 1 from public.user_roles) into first_user;
  if first_user then
    insert into public.user_roles (user_id, role) values (new.id, 'platform_admin');
    insert into public.organization_memberships (user_id, organization_id) select new.id, id from public.organizations where is_demo;
  else
    insert into public.user_roles (user_id, role) values (new.id, 'bank_reviewer');
    insert into public.organization_memberships (user_id, organization_id) select new.id, id from public.organizations where is_demo and kind = 'bank' limit 1;
  end if;
  return new;
end; $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create policy "Upload case files to accessible investigations" on storage.objects for insert to authenticated with check (bucket_id = 'case-documents' and (storage.foldername(name))[1] in (select id::text from public.accessible_investigation_ids() id));
create policy "Read case files of visible documents" on storage.objects for select to authenticated using (bucket_id = 'case-documents' and exists (select 1 from public.documents d where d.storage_path = storage.objects.name and d.investigation_id in (select public.accessible_investigation_ids()) and (not d.is_medical or (select public.can_see_medical()))));

insert into public.organizations (id, name, kind, is_demo) values
 ('00000000-0000-0000-0000-0000000000b1','Banque Valmont (fictional)','bank',true),
 ('00000000-0000-0000-0000-0000000000a1','Assura Mutuelle (fictional)','insurer',true);
insert into public.verification_rules (key,label,value,description) values
 ('min_entry_age','Minimum age at coverage start','{"value":18}','Fictional business rule'),
 ('max_entry_age','Maximum age at coverage start','{"value":65}','Fictional business rule'),
 ('max_age_at_coverage_end','Maximum age at coverage end','{"value":75}','Fictional business rule'),
 ('min_insured_to_loan_ratio','Minimum insured amount / loan amount','{"value":1.0}','Fictional contractual relationship'),
 ('amount_tolerance_pct','Tolerance on amount comparisons (%)','{"value":1}','Fictional business rule'),
 ('income_tolerance_pct','Tolerance on income comparisons (%)','{"value":5}','Fictional business rule'),
 ('coverage_duration_tolerance_months','Tolerance between loan and coverage duration (months)','{"value":1}','Fictional business rule'),
 ('max_debt_ratio','Maximum monthly installment / monthly income','{"value":0.35}','Fictional business rule'),
 ('excluded_occupations','Excluded occupations','{"value":["offshore diver","professional racing driver","explosives handler","stunt performer"]}','Fictional product condition'),
 ('required_bank_documents','Required bank documents','{"value":["identity","income","employment","loan_agreement","repayment_schedule"]}','Fictional MVP requirement'),
 ('required_insurance_documents','Required insurance documents','{"value":["insurance_application","insurance_policy","premium_schedule"]}','Fictional MVP requirement'),
 ('premium_rate_range','Monthly premium as % of insured amount','{"min_pct":0.005,"max_pct":0.05}','Fictional pricing plausibility range');

do $seed$
declare c jsonb; d jsonb; inv uuid; doc uuid; k text; v text; cases jsonb := $j$[
{"n":1,"b":["Claire Martin","FR-ID-784512","1985-04-12","BR-1001"],"l":["VB-LN-2026-0141",250000,240,"2026-03-01","2046-02-28",5200,"Atelier Lumen SAS"],"i":["Protection Emprunteur Essentiel","AMF-PE-55120",250000,"2026-03-01","2046-02-28",41.67,"Architect"],"h":true,
 "docs":[["bank","identity","id_card_claire_martin.png",{"full_name":"Claire Martin","id_number":"FR-ID-784512","date_of_birth":"1985-04-12"}],
 ["bank","income","payslip_2026_01.pdf",{"full_name":"Claire Martin","employer_name":"Atelier Lumen SAS","monthly_income":"5200"}],
 ["bank","employment","employment_certificate.pdf",{"full_name":"Claire Martin","employer_name":"Atelier Lumen SAS","occupation":"Architect","annual_salary":"62400"}],
 ["bank","loan_agreement","loan_agreement_VB-LN-2026-0141.pdf",{"full_name":"Claire Martin","loan_reference":"VB-LN-2026-0141","loan_amount":"250000","loan_duration_months":"240","loan_start_date":"2026-03-01","loan_end_date":"2046-02-28","monthly_installment":"1330.50"}],
 ["bank","repayment_schedule","repayment_schedule.pdf",{"loan_reference":"VB-LN-2026-0141","installment_count":"240","monthly_installment":"1330.50"}],
 ["insurance","insurance_application","insurance_application.pdf",{"full_name":"Claire Martin","id_number":"FR-ID-784512","date_of_birth":"1985-04-12","loan_reference":"VB-LN-2026-0141","insured_amount":"250000","occupation":"Architect","coverage_start":"2026-03-01","coverage_end":"2046-02-28"}],
 ["insurance","insurance_policy","insurance_certificate.pdf",{"full_name":"Claire Martin","policy_number":"AMF-PE-55120","insured_amount":"250000","coverage_start":"2026-03-01","coverage_end":"2046-02-28","premium_amount":"41.67"}],
 ["insurance","premium_schedule","premium_schedule.pdf",{"policy_number":"AMF-PE-55120","premium_amount":"41.67","insured_amount":"250000"}]]},
{"n":2,"b":["Julien Moreau","FR-ID-552190","1979-09-03","BR-1002"],"l":["VB-LN-2026-0157",180000,180,"2026-04-01","2041-03-31",4100,"Calder Logistique SARL"],"i":["Protection Emprunteur Essentiel","AMF-PE-55188",180000,"2026-04-01","2041-03-31",33.00,"Logistics manager"],"h":true,
 "docs":[["bank","identity","id_card_julien_moreau.png",{"full_name":"Julien Moreaux","id_number":"FR-ID-552910","date_of_birth":"1979-03-09"}],
 ["bank","income","payslip_2026_02.pdf",{"full_name":"Julien Moreau","employer_name":"Calder Logistique SARL","monthly_income":"4100"}],
 ["bank","employment","employment_certificate.pdf",{"full_name":"Julien Moreau","employer_name":"Calder Logistique SARL","occupation":"Logistics manager","annual_salary":"49200"}],
 ["bank","loan_agreement","loan_agreement_VB-LN-2026-0157.pdf",{"full_name":"Julien Moreau","loan_reference":"VB-LN-2026-0157","loan_amount":"180000","loan_duration_months":"180","loan_start_date":"2026-04-01","loan_end_date":"2041-03-31","monthly_installment":"1260"}],
 ["bank","repayment_schedule","repayment_schedule.pdf",{"loan_reference":"VB-LN-2026-0157","installment_count":"180","monthly_installment":"1260"}],
 ["insurance","insurance_application","insurance_application.pdf",{"full_name":"Julien Moreau","id_number":"FR-ID-552190","date_of_birth":"1979-09-03","loan_reference":"VB-LN-2026-0157","insured_amount":"180000","occupation":"Logistics manager","coverage_start":"2026-04-01","coverage_end":"2041-03-31"}],
 ["insurance","insurance_policy","insurance_certificate.pdf",{"full_name":"Julien Moreau","policy_number":"AMF-PE-55188","insured_amount":"180000","coverage_start":"2026-04-01","coverage_end":"2041-03-31","premium_amount":"33.00"}],
 ["insurance","premium_schedule","premium_schedule.pdf",{"policy_number":"AMF-PE-55188","premium_amount":"33.00","insured_amount":"180000"}]]},
{"n":3,"b":["Sophie Lambert","FR-ID-661034","1990-11-22","BR-1003"],"l":["VB-LN-2026-0163",320000,300,"2026-05-01","2051-04-30",6800,"Nordel Ingénierie"],"i":["Protection Emprunteur Essentiel","AMF-PE-55203",320000,"2026-05-01","2051-04-30",53.33,"Engineer"],"h":true,
 "docs":[["bank","identity","id_card_sophie_lambert.png",{"full_name":"Sophie Lambert","id_number":"FR-ID-661034","date_of_birth":"1990-11-22"}],
 ["bank","income","payslip_2026_03.pdf",{"full_name":"Sophie Lambert","employer_name":"Nordel Ingénierie","monthly_income":"6800"}],
 ["bank","employment","employment_certificate.pdf",{"full_name":"Sophie Lambert","employer_name":"Nordel Ingénierie","occupation":"Engineer","annual_salary":"81600"}],
 ["bank","loan_agreement","loan_agreement_VB-LN-2026-0163.pdf",{"full_name":"Sophie Lambert","loan_reference":"VB-LN-2026-0163","loan_amount":"320000","loan_duration_months":"300","loan_start_date":"2026-05-01","loan_end_date":"2051-04-30","monthly_installment":"1480"}],
 ["bank","repayment_schedule","repayment_schedule.pdf",{"loan_reference":"VB-LN-2026-0163","installment_count":"300","monthly_installment":"1480"}],
 ["insurance","insurance_application","insurance_application.pdf",{"full_name":"Sophie Lambert","id_number":"FR-ID-661034","date_of_birth":"1990-11-22","loan_reference":"VB-LN-2026-0163","insured_amount":"320000","occupation":"Engineer","coverage_start":"2026-05-01","coverage_end":"2051-04-30"}],
 ["insurance","insurance_policy","insurance_certificate.pdf",{"full_name":"Sophie Lambert","policy_number":"AMF-PE-55203","insured_amount":"240000","coverage_start":"2026-05-01","coverage_end":"2051-04-30","premium_amount":"53.33"}],
 ["insurance","premium_schedule","premium_schedule.pdf",{"policy_number":"AMF-PE-55203","premium_amount":"53.33","insured_amount":"280000"}]]},
{"n":4,"b":["Thomas Girard","FR-ID-708823","1983-06-30","BR-1004"],"l":["VB-LN-2026-0172",275000,240,"2026-05-15","2046-05-14",8900,"Brisach Conseil"],"i":["Protection Emprunteur Essentiel","AMF-PE-55219",275000,"2026-05-15","2046-05-14",45.83,"Consultant"],"h":true,
 "docs":[["bank","identity","id_card_thomas_girard.png",{"full_name":"Thomas Girard","id_number":"FR-ID-708823","date_of_birth":"1983-06-30"}],
 ["bank","income","payslip_2026_03.pdf",{"full_name":"Thomas Girard","employer_name":"Brisach Conseil","monthly_income":"8900"}],
 ["bank","employment","employment_certificate.pdf",{"full_name":"Thomas Girard","employer_name":"Brisach Conseil","occupation":"Junior consultant","annual_salary":"46800"}],
 ["bank","loan_agreement","loan_agreement_VB-LN-2026-0172.pdf",{"full_name":"Thomas Girard","loan_reference":"VB-LN-2026-0172","loan_amount":"275000","loan_duration_months":"240","loan_start_date":"2026-05-15","loan_end_date":"2046-05-14","monthly_installment":"1395"}],
 ["bank","repayment_schedule","repayment_schedule.pdf",{"loan_reference":"VB-LN-2026-0172","installment_count":"240","monthly_installment":"1395"}],
 ["insurance","insurance_application","insurance_application.pdf",{"full_name":"Thomas Girard","id_number":"FR-ID-708823","date_of_birth":"1983-06-30","loan_reference":"VB-LN-2026-0172","insured_amount":"275000","occupation":"Consultant","coverage_start":"2026-05-15","coverage_end":"2046-05-14"}],
 ["insurance","insurance_policy","insurance_certificate.pdf",{"full_name":"Thomas Girard","policy_number":"AMF-PE-55219","insured_amount":"275000","coverage_start":"2026-05-15","coverage_end":"2046-05-14","premium_amount":"45.83"}],
 ["insurance","premium_schedule","premium_schedule.pdf",{"policy_number":"AMF-PE-55219","premium_amount":"45.83","insured_amount":"275000"}]]},
{"n":5,"b":["Bernard Lefèvre","FR-ID-401275","1964-02-14","BR-1005"],"l":["VB-LN-2026-0188",150000,300,"2026-06-01","2051-05-31",4600,"Marée Haute Services"],"i":["Protection Emprunteur Essentiel","AMF-PE-55240",150000,"2026-06-01","2051-05-31",30.00,"Offshore diver"],"h":false,
 "docs":[["bank","identity","id_card_bernard_lefevre.png",{"full_name":"Bernard Lefèvre","id_number":"FR-ID-401275","date_of_birth":"1964-02-14"}],
 ["bank","income","payslip_2026_04.pdf",{"full_name":"Bernard Lefèvre","employer_name":"Marée Haute Services","monthly_income":"4600"}],
 ["bank","employment","employment_certificate.pdf",{"full_name":"Bernard Lefèvre","employer_name":"Marée Haute Services","occupation":"Offshore diver","annual_salary":"55200"}],
 ["bank","loan_agreement","loan_agreement_VB-LN-2026-0188.pdf",{"full_name":"Bernard Lefèvre","loan_reference":"VB-LN-2026-0188","loan_amount":"150000","loan_duration_months":"300","loan_start_date":"2026-06-01","loan_end_date":"2051-05-31","monthly_installment":"790"}],
 ["bank","repayment_schedule","repayment_schedule.pdf",{"loan_reference":"VB-LN-2026-0188","installment_count":"300","monthly_installment":"790"}],
 ["insurance","insurance_application","insurance_application.pdf",{"full_name":"Bernard Lefèvre","id_number":"FR-ID-401275","date_of_birth":"1964-02-14","loan_reference":"VB-LN-2026-0188","insured_amount":"150000","occupation":"Offshore diver","coverage_start":"2026-06-01","coverage_end":"2051-05-31"}],
 ["insurance","premium_schedule","premium_schedule.pdf",{"policy_number":"AMF-PE-55240","premium_amount":"30.00","insured_amount":"150000"}]]}
]$j$::jsonb;
begin
  for c in select * from jsonb_array_elements(cases) loop
    insert into public.investigations (reference, bank_org_id, insurer_org_id, is_demo, status)
      values ('DEMO-' || (c->>'n'), '00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-0000000000a1', true, 'pending') returning id into inv;
    insert into public.borrowers (investigation_id, full_name, id_number, date_of_birth, borrower_reference) values (inv, c->'b'->>0, c->'b'->>1, (c->'b'->>2)::date, c->'b'->>3);
    insert into public.loans (investigation_id, bank_name, loan_reference, amount, duration_months, start_date, end_date, declared_income, employer_name)
      values (inv, 'Banque Valmont (fictional)', c->'l'->>0, (c->'l'->>1)::numeric, (c->'l'->>2)::int, (c->'l'->>3)::date, (c->'l'->>4)::date, (c->'l'->>5)::numeric, c->'l'->>6);
    insert into public.insurance_applications (investigation_id, provider, product, policy_number, insured_amount, coverage_start, coverage_end, premium_amount, occupation)
      values (inv, 'Assura Mutuelle (fictional)', c->'i'->>0, c->'i'->>1, (c->'i'->>2)::numeric, (c->'i'->>3)::date, (c->'i'->>4)::date, (c->'i'->>5)::numeric, c->'i'->>6);
    if (c->>'h')::boolean then
      insert into public.health_declarations (investigation_id, declaration, conditions_declared) values (inv, 'Fictional health questionnaire completed. No conditions declared.', false);
    end if;
    for d in select * from jsonb_array_elements(c->'docs') loop
      insert into public.documents (investigation_id, side, declared_category, classified_type, classification_confidence, file_name, mime_type, status, processing_mode, page_count, processed_at, analysis)
        values (inv, d->>0, d->>1, d->>1, 0.97, d->>2, case when d->>2 like '%.png' then 'image/png' else 'application/pdf' end, 'processed', 'demo', 1, now(),
          case when (c->>'n')='4' and d->>1='income' then '{"demo_note":"Fictional altered document","pdf_producer":"Online PDF Editor 3.2","created":"2026-04-02","modified":"2026-04-19","font_mismatch_fields":["monthly_income"],"observations":["Net pay digits use a different font than surrounding text","File modified 17 days after creation by an online editor"]}'::jsonb else '{}'::jsonb end)
        returning id into doc;
      for k, v in select * from jsonb_each_text(d->3) loop
        insert into public.extracted_fields (investigation_id, document_id, field_key, field_group, value, original_value, page, confidence, source)
          values (inv, doc, k,
            case when k in ('full_name','id_number','date_of_birth','occupation','employer_name') then 'borrower'
                 when k in ('loan_reference','installment_count') then 'bank'
                 when k in ('policy_number') then 'insurance'
                 when k like '%date%' or k like 'coverage_%' then 'dates' else 'financial' end,
            v, v, 1, case when (c->>'n')='4' and k='monthly_income' then 0.71 else 0.95 end, 'demo');
      end loop;
    end loop;
  end loop;
end $seed$;