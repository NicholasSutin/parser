-- SMB underwriting: applications + extracted statements, private storage, RLS.

-- ---------------------------------------------------------------------------
-- applications: one per upload batch / underwriting run
-- ---------------------------------------------------------------------------
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'PROCESSING'
    check (status in ('PROCESSING', 'REFER', 'APPROVED', 'DECLINED', 'FAILED')),
  run_id text,
  score numeric,
  decision text check (decision in ('APPROVE', 'REFER', 'DECLINE')),
  max_offer numeric,
  decision_reasons jsonb,
  aggregate_metrics jsonb,
  ai_review jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists applications_user_id_idx on public.applications (user_id);
create index if not exists applications_status_idx on public.applications (status);

-- ---------------------------------------------------------------------------
-- statements: one per parsed bank-statement file
-- ---------------------------------------------------------------------------
create table if not exists public.statements (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  file_name text not null,
  storage_path text,
  llama_job_id text,
  -- flattened headline metrics for querying
  bank_name text,
  account_last4 text,
  period_start date,
  period_end date,
  beginning_balance numeric,
  ending_balance numeric,
  average_daily_balance numeric,
  total_deposits numeric,
  deposit_count integer,
  total_withdrawals numeric,
  withdrawal_count integer,
  nsf_count integer,
  nsf_fees numeric,
  overdraft_count integer,
  days_negative integer,
  -- full extracted result (transactions, citations, confidence)
  metrics jsonb,
  created_at timestamptz not null default now()
);

create index if not exists statements_application_id_idx on public.statements (application_id);
create index if not exists statements_user_id_idx on public.statements (user_id);

-- ---------------------------------------------------------------------------
-- Row Level Security: a user only ever sees their own rows.
-- (Workflow steps write via the service-role key, which bypasses RLS but always
--  sets user_id explicitly.)
-- ---------------------------------------------------------------------------
alter table public.applications enable row level security;
alter table public.statements enable row level security;

create policy "own applications" on public.applications
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "own statements" on public.statements
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- Private storage bucket for the original statement files.
-- Objects are keyed by  <user_id>/<application_id>/<file_name>  so the first
-- path segment scopes access to the owning user.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('statements', 'statements', false)
on conflict (id) do nothing;

create policy "own statement files - read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'statements'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "own statement files - insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'statements'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "own statement files - delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'statements'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
