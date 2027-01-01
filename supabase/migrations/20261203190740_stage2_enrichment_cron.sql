-- Stage 2: Supabase Cron schedule for the enrichment worker.
--
-- Every minute, if any enrichment job is due, pg_net POSTs to the app's protected worker route
-- (`/api/jobs/enrichment`) with `Authorization: Bearer <CRON_SECRET>`. The durable job rows stay
-- the source of truth; this only wakes the worker.
--
-- The site URL and the secret are read from Supabase Vault at run time and are never stored in a
-- migration. Configure them once per hosted project (see supabase/README.md):
--
--   select vault.create_secret('https://<your-domain>', 'stash_site_url');
--   select vault.create_secret('<CRON_SECRET value>', 'stash_cron_secret');
--
-- Without both secrets the schedule does nothing, so it is harmless on local stacks and preview
-- branches. If pg_cron or pg_net is unavailable the schedule is skipped entirely.

do $$
begin
  if exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_cron')
    and exists (select 1 from pg_catalog.pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron with schema pg_catalog;
    create extension if not exists pg_net with schema extensions;
  else
    raise notice 'pg_cron or pg_net is not available: the enrichment worker schedule is skipped.';
  end if;
end;
$$;

-- Returns the pg_net request id, or null when nothing was sent (no due jobs, no secrets, or no
-- pg_net). Plain http is only allowed for local hosts so the secret never crosses the network
-- unencrypted.
create function private.kick_enrichment_worker()
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_site_url text;
  v_secret text;
begin
  if not exists (
    select 1
    from public.enrichment_jobs j
    where (j.state = 'queued' and j.next_run_at <= now())
      or (j.state = 'running' and j.lease_until < now())
  ) then
    return null;
  end if;

  if not exists (select 1 from pg_catalog.pg_extension where extname = 'pg_net')
    or to_regclass('vault.decrypted_secrets') is null then
    return null;
  end if;

  select s.decrypted_secret into v_site_url from vault.decrypted_secrets s where s.name = 'stash_site_url';
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'stash_cron_secret';

  if coalesce(btrim(v_site_url), '') = '' or coalesce(btrim(v_secret), '') = '' then
    return null;
  end if;

  if v_site_url !~ '^https://[^/]+'
    and v_site_url !~ '^http://(localhost|127\.0\.0\.1|host\.docker\.internal)(:[0-9]+)?(/|$)' then
    raise warning 'stash_site_url must use https; enrichment worker not called.';
    return null;
  end if;

  return net.http_post(
    url := rtrim(btrim(v_site_url), '/') || '/api/jobs/enrichment',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || btrim(v_secret)
    ),
    timeout_milliseconds := 30000
  );
end;
$$;

comment on function private.kick_enrichment_worker() is
  'Called by pg_cron every minute. Wakes the enrichment worker route when jobs are due and Vault secrets are set.';

revoke execute on function private.kick_enrichment_worker() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_catalog.pg_extension where extname = 'pg_cron') then
    -- cron.schedule upserts by name, so re-running this migration keeps a single job.
    perform cron.schedule('stash-enrichment-worker', '* * * * *', 'select private.kick_enrichment_worker()');
  end if;
end;
$$;
