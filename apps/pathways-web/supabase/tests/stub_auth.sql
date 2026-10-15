-- Minimal stand-in for Supabase's auth schema so the migrations and access
-- tests run on plain Postgres (CI or a local check). Not used in production.
create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  phone text,
  email text,
  is_anonymous boolean not null default false,
  raw_user_meta_data jsonb default '{}'
);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb
$$;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role bypassrls; end if;
end $$;
grant usage on schema auth, public to authenticated, anon, service_role;
alter table auth.users add column if not exists last_sign_in_at timestamptz;
create table if not exists auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid, status text);
