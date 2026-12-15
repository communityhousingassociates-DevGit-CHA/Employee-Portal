-- Facility Safety Survey: a guided walk-through form (answers + labeled photos) that one named person fills in on their phone, used to
-- build the fire escape / evacuation map for a CHA suite. Access is a per-person flag on the employee, set by a super admin (or by this
-- migration), the same way payroll access works. Everything is server-code-only: RLS on, no client policies.
--
-- APPLY THIS BEFORE DEPLOYING the code that reads it: the portal layout selects employees.has_facility_survey_access by name.
alter table employees add column if not exists has_facility_survey_access boolean not null default false;

create table if not exists facility_surveys (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees(id) on delete cascade,
  title text not null default 'Suite B fire escape plan',
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  data jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists facility_surveys_employee_idx on facility_surveys (employee_id, created_at desc);
alter table facility_surveys enable row level security;

create table if not exists facility_survey_photos (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references facility_surveys(id) on delete cascade,
  slot text not null,
  storage_path text not null,
  file_name text,
  caption text,
  created_at timestamptz not null default now()
);
create index if not exists facility_survey_photos_survey_idx on facility_survey_photos (survey_id, created_at);
alter table facility_survey_photos enable row level security;

-- Private bucket; files are reached only through signed URLs the server issues. 25 MB per file covers full-size phone photos and PDFs.
insert into storage.buckets (id, name, public, file_size_limit)
values ('facility-surveys', 'facility-surveys', false, 26214400)
on conflict (id) do nothing;

-- Turn it on for Ashley Goss (the person doing the Suite B walk-through).
update employees set has_facility_survey_access = true where lower(email) = 'agoss@communityhousingmd.org';
