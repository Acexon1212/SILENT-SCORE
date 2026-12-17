-- SILENT AI durable governance audit store.
-- Run once in the Supabase SQL editor for the SILENT project.
-- Replace the placeholder below with SHA-256(secret) for the 64+ character
-- SILENT_AUDIT_API_SECRET configured only in the backend secret manager.

create schema if not exists silent_private;
revoke all on schema silent_private from public, anon, authenticated;

create table if not exists silent_private.governance_audit_config (
  singleton boolean primary key default true check (singleton),
  secret_hash text not null,
  created_at timestamptz not null default now()
);
alter table silent_private.governance_audit_config enable row level security;
revoke all on silent_private.governance_audit_config from public, anon, authenticated, service_role;
insert into silent_private.governance_audit_config(singleton, secret_hash)
values (true, '__SHA256_OF_SILENT_AUDIT_API_SECRET__')
on conflict (singleton) do update set secret_hash = excluded.secret_hash, created_at = now();

create table if not exists silent_private.governance_audit_events (
  sequence bigint generated always as identity primary key,
  event_id uuid not null unique,
  occurred_at timestamptz not null,
  actor text not null,
  event_type text not null,
  subject text not null,
  details jsonb not null default '{}'::jsonb,
  previous_hash text not null,
  event_hash text not null unique
);
create index if not exists governance_audit_events_occurred_at_idx
  on silent_private.governance_audit_events (occurred_at desc);
alter table silent_private.governance_audit_events enable row level security;
revoke all on silent_private.governance_audit_events from public, anon, authenticated, service_role;

create or replace function silent_private.reject_audit_mutation()
returns trigger language plpgsql set search_path = pg_catalog as $$
begin
  raise exception 'governance audit events are append-only';
end;
$$;
drop trigger if exists governance_audit_immutable on silent_private.governance_audit_events;
create trigger governance_audit_immutable
before update or delete on silent_private.governance_audit_events
for each row execute function silent_private.reject_audit_mutation();

-- Public RPC wrappers are intentionally executable by anon only because the
-- application uses a publishable/anon key plus a separate 384-bit secret header.
-- Each function checks the secret hash before touching private tables.
create or replace function public.silent_append_governance_event(
  p_actor text, p_event_type text, p_subject text, p_details jsonb default '{}'::jsonb
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  v_header_secret text;
  v_secret_hash text;
  v_previous_hash text;
  v_event_id uuid;
  v_occurred_at timestamptz;
  v_details jsonb;
  v_canonical jsonb;
  v_event_hash text;
begin
  v_header_secret := current_setting('request.headers', true)::jsonb ->> 'x-silent-audit-secret';
  if v_header_secret is null or length(v_header_secret) < 40 then
    raise exception 'unauthorized audit request' using errcode = '42501';
  end if;
  select secret_hash into v_secret_hash from silent_private.governance_audit_config where singleton = true;
  if v_secret_hash is null or encode(extensions.digest(convert_to(v_header_secret, 'UTF8'), 'sha256'), 'hex') <> v_secret_hash then
    raise exception 'unauthorized audit request' using errcode = '42501';
  end if;
  if coalesce(length(trim(p_actor)),0) = 0 or coalesce(length(trim(p_event_type)),0) = 0 or coalesce(length(trim(p_subject)),0) = 0 then
    raise exception 'actor, event_type and subject are required';
  end if;
  perform pg_advisory_xact_lock(hashtext('silent_governance_audit_chain'));
  select event_hash into v_previous_hash from silent_private.governance_audit_events order by sequence desc limit 1;
  v_previous_hash := coalesce(v_previous_hash, repeat('0',64));
  v_event_id := gen_random_uuid();
  v_occurred_at := clock_timestamp();
  v_details := coalesce(p_details, '{}'::jsonb);
  v_canonical := jsonb_build_object('event_id',v_event_id,'occurred_at',v_occurred_at,'actor',p_actor,'event_type',p_event_type,'subject',p_subject,'details',v_details,'previous_hash',v_previous_hash);
  v_event_hash := encode(extensions.digest(convert_to(v_canonical::text,'UTF8'),'sha256'),'hex');
  insert into silent_private.governance_audit_events(event_id,occurred_at,actor,event_type,subject,details,previous_hash,event_hash)
  values(v_event_id,v_occurred_at,p_actor,p_event_type,p_subject,v_details,v_previous_hash,v_event_hash);
  return jsonb_build_object('event_id',v_event_id,'occurred_at',v_occurred_at,'actor',p_actor,'event_type',p_event_type,'subject',p_subject,'details',v_details,'previous_hash',v_previous_hash,'event_hash',v_event_hash);
end;
$$;

create or replace function public.silent_read_governance_events(p_limit integer default 100)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare v_header_secret text; v_secret_hash text; v_events jsonb;
begin
  v_header_secret := current_setting('request.headers', true)::jsonb ->> 'x-silent-audit-secret';
  if v_header_secret is null or length(v_header_secret) < 40 then raise exception 'unauthorized audit request' using errcode = '42501'; end if;
  select secret_hash into v_secret_hash from silent_private.governance_audit_config where singleton = true;
  if v_secret_hash is null or encode(extensions.digest(convert_to(v_header_secret,'UTF8'),'sha256'),'hex') <> v_secret_hash then raise exception 'unauthorized audit request' using errcode = '42501'; end if;
  if p_limit < 1 or p_limit > 500 then raise exception 'limit must be between 1 and 500'; end if;
  select coalesce(jsonb_agg(to_jsonb(e) order by e.sequence desc),'[]'::jsonb) into v_events
  from (select sequence,event_id,occurred_at,actor,event_type,subject,details,previous_hash,event_hash from silent_private.governance_audit_events order by sequence desc limit p_limit) e;
  return v_events;
end;
$$;

create or replace function public.silent_verify_governance_chain()
returns boolean language plpgsql security definer set search_path = pg_catalog as $$
declare v_header_secret text; v_secret_hash text; r record; v_previous text := repeat('0',64); v_canonical jsonb; v_expected text;
begin
  v_header_secret := current_setting('request.headers', true)::jsonb ->> 'x-silent-audit-secret';
  if v_header_secret is null or length(v_header_secret) < 40 then raise exception 'unauthorized audit request' using errcode = '42501'; end if;
  select secret_hash into v_secret_hash from silent_private.governance_audit_config where singleton = true;
  if v_secret_hash is null or encode(extensions.digest(convert_to(v_header_secret,'UTF8'),'sha256'),'hex') <> v_secret_hash then raise exception 'unauthorized audit request' using errcode = '42501'; end if;
  for r in select event_id,occurred_at,actor,event_type,subject,details,previous_hash,event_hash from silent_private.governance_audit_events order by sequence asc loop
    if r.previous_hash <> v_previous then return false; end if;
    v_canonical := jsonb_build_object('event_id',r.event_id,'occurred_at',r.occurred_at,'actor',r.actor,'event_type',r.event_type,'subject',r.subject,'details',r.details,'previous_hash',r.previous_hash);
    v_expected := encode(extensions.digest(convert_to(v_canonical::text,'UTF8'),'sha256'),'hex');
    if v_expected <> r.event_hash then return false; end if;
    v_previous := r.event_hash;
  end loop;
  return true;
end;
$$;

revoke all on function public.silent_append_governance_event(text,text,text,jsonb) from public, authenticated, service_role;
revoke all on function public.silent_read_governance_events(integer) from public, authenticated, service_role;
revoke all on function public.silent_verify_governance_chain() from public, authenticated, service_role;
grant execute on function public.silent_append_governance_event(text,text,text,jsonb) to anon;
grant execute on function public.silent_read_governance_events(integer) to anon;
grant execute on function public.silent_verify_governance_chain() to anon;
notify pgrst, 'reload schema';
