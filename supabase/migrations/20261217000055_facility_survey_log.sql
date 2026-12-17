-- Facility Safety Survey: communication log, per-item "not applicable", and stable ids on listed rooms so photos can be
-- filed against a room. Server-code-only, like the rest of the survey: RLS on, no client policies.
-- APPLY THIS BEFORE DEPLOYING the code that reads it.
create table if not exists facility_survey_messages (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references facility_surveys(id) on delete cascade,
  author_id uuid not null references employees(id),
  kind text not null check (kind in ('update', 'question', 'comment')),
  slot text,
  slot_label text,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  answered_by uuid references employees(id)
);
create index if not exists facility_survey_messages_survey_idx on facility_survey_messages (survey_id, created_at);
alter table facility_survey_messages enable row level security;

create table if not exists facility_survey_na (
  survey_id uuid not null references facility_surveys(id) on delete cascade,
  slot text not null,
  reason text not null,
  created_by uuid references employees(id),
  created_at timestamptz not null default now(),
  primary key (survey_id, slot)
);
alter table facility_survey_na enable row level security;

alter table notifications drop constraint if exists notifications_kind_check;
alter table notifications add constraint notifications_kind_check
  check (kind in ('approval_needed', 'approved', 'denied', 'returned', 'cancelled', 'on_behalf', 'submitted', 'message'));

-- Give already-listed rooms an id.
update facility_surveys s set data = jsonb_set(s.data, '{rooms}', (
  select jsonb_agg(case when r ? 'id' then r else r || jsonb_build_object('id', gen_random_uuid()::text) end order by n)
  from jsonb_array_elements(s.data->'rooms') with ordinality as t(r, n)))
where jsonb_typeof(s.data->'rooms') = 'array' and jsonb_array_length(s.data->'rooms') > 0;
