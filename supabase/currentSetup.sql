-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.applications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'PROCESSING'::text CHECK (status = ANY (ARRAY['PROCESSING'::text, 'REFER'::text, 'APPROVED'::text, 'DECLINED'::text, 'FAILED'::text])),
  run_id text,
  score numeric,
  decision text CHECK (decision = ANY (ARRAY['APPROVE'::text, 'REFER'::text, 'DECLINE'::text])),
  max_offer numeric,
  decision_reasons jsonb,
  aggregate_metrics jsonb,
  ai_review jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT applications_pkey PRIMARY KEY (id),
  CONSTRAINT applications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
CREATE TABLE public.statements (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL,
  user_id uuid NOT NULL,
  file_name text NOT NULL,
  storage_path text,
  llama_job_id text,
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
  metrics jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT statements_pkey PRIMARY KEY (id),
  CONSTRAINT statements_application_id_fkey FOREIGN KEY (application_id) REFERENCES public.applications(id),
  CONSTRAINT statements_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);