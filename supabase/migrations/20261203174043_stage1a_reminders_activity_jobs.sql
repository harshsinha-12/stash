-- Stage 1a: reminders, activity events and enrichment jobs.

-- ---------------------------------------------------------------------------------------------
-- reminders: timezone-aware nudges for a specific resource. Sends are performed by cron with
-- the service role (Stage 6); owners schedule, edit, dismiss and cancel their own.
-- ---------------------------------------------------------------------------------------------

create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  resource_id uuid not null,
  due_at timestamptz not null,
  state public.reminder_state not null default 'scheduled',
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reminders_resource_fkey foreign key (user_id, resource_id)
    references public.resources (user_id, id) on delete cascade
);

create index reminders_user_resource_idx on public.reminders (user_id, resource_id);
create index reminders_user_due_idx on public.reminders (user_id, due_at);
-- Cron scans due reminders across all users.
create index reminders_scheduled_due_idx on public.reminders (due_at) where state = 'scheduled';

create trigger reminders_set_updated_at
before update on public.reminders
for each row execute function private.set_updated_at();

alter table public.reminders enable row level security;

create policy "Reminders: owners manage their own"
on public.reminders
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.reminders from anon, authenticated;
grant select, insert, update, delete on table public.reminders to authenticated, service_role;

-- ---------------------------------------------------------------------------------------------
-- activity_events: append-only log used for analytics and rediscovery. Deleting a resource
-- keeps its events (resource_id becomes null) so completion history survives; deleting the
-- account removes everything.
-- ---------------------------------------------------------------------------------------------

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (user_id) on delete cascade,
  resource_id uuid,
  event_type public.activity_event_type not null,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  constraint activity_events_metadata_object check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 4096),
  constraint activity_events_resource_fkey foreign key (user_id, resource_id)
    references public.resources (user_id, id) on delete set null (resource_id)
);

comment on table public.activity_events is 'Append-only per-user activity log. Clients may insert and delete their own events but not edit them.';

create index activity_events_user_occurred_idx on public.activity_events (user_id, occurred_at desc);
create index activity_events_user_resource_idx on public.activity_events (user_id, resource_id);

alter table public.activity_events enable row level security;

create policy "Activity events: owners manage their own"
on public.activity_events
for all
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

revoke all on table public.activity_events from anon, authenticated;
grant select, insert, delete on table public.activity_events to authenticated;
grant select, insert, update, delete on table public.activity_events to service_role;

-- ---------------------------------------------------------------------------------------------
-- enrichment_jobs: durable metadata jobs. Capture inserts the resource and a queued job in one
-- transaction as the user; the leased worker claims, updates and finishes jobs with the service
-- role. Clients can read their own jobs and enqueue (resource_id only), nothing else.
-- ---------------------------------------------------------------------------------------------

create table public.enrichment_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  resource_id uuid not null,
  state public.job_state not null default 'queued',
  attempts smallint not null default 0,
  max_attempts smallint not null default 5,
  next_run_at timestamptz not null default now(),
  lease_until timestamptz,
  last_error text,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint enrichment_jobs_attempts_range check (attempts >= 0 and attempts <= max_attempts),
  constraint enrichment_jobs_max_attempts_range check (max_attempts between 1 and 20),
  constraint enrichment_jobs_last_error_length check (char_length(last_error) <= 2000),
  constraint enrichment_jobs_running_has_lease check (state <> 'running' or lease_until is not null),
  constraint enrichment_jobs_resource_fkey foreign key (user_id, resource_id)
    references public.resources (user_id, id) on delete cascade
);

comment on table public.enrichment_jobs is 'Metadata enrichment queue. Worker-owned (service role); clients may only read and enqueue their own.';

create index enrichment_jobs_user_resource_idx on public.enrichment_jobs (user_id, resource_id);
-- At most one active job per resource, so retries and duplicate captures do not pile up.
-- Scoped by owner so the check never interacts with another user's jobs.
create unique index enrichment_jobs_active_resource_key on public.enrichment_jobs (user_id, resource_id)
  where state in ('queued', 'running');
-- Worker claim paths: due queued jobs, and running jobs whose lease expired.
create index enrichment_jobs_queued_due_idx on public.enrichment_jobs (next_run_at) where state = 'queued';
create index enrichment_jobs_running_lease_idx on public.enrichment_jobs (lease_until) where state = 'running';

create trigger enrichment_jobs_set_updated_at
before update on public.enrichment_jobs
for each row execute function private.set_updated_at();

alter table public.enrichment_jobs enable row level security;

create policy "Enrichment jobs: owners can read their own"
on public.enrichment_jobs
for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Enrichment jobs: owners can enqueue for their own resources"
on public.enrichment_jobs
for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and state = 'queued'
  and attempts = 0
  and lease_until is null
  and last_error is null
  and finished_at is null
);

revoke all on table public.enrichment_jobs from anon, authenticated;
grant select on table public.enrichment_jobs to authenticated;
-- Column-level grant: every other column takes its default, so clients cannot pre-claim a lease,
-- schedule in the past, inflate attempts or mark a job finished.
grant insert (user_id, resource_id) on table public.enrichment_jobs to authenticated;
grant select, insert, update, delete on table public.enrichment_jobs to service_role;
