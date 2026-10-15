-- Study Abroad Pathways: staff management by Admins.
-- Invitations are sent by the staff-admin Edge Function (it needs the
-- service key to create the login); everything else is enforced here.

alter table public.staff add column invited_by uuid references auth.users (id);
alter table public.staff add column updated_at timestamptz not null default now();

-- There must always be at least one active Admin, so nobody can lock
-- TUSOME out of its own dashboard (by mistake or otherwise).
create function public.staff_keep_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.role = 'admin' and old.active
     and (tg_op = 'DELETE' or new.role <> 'admin' or not new.active) then
    if not exists (select 1 from public.staff where role = 'admin' and active and user_id <> old.user_id) then
      raise exception 'There must be at least one active Admin';
    end if;
  end if;
  if tg_op = 'UPDATE' then new.updated_at := now(); end if;
  return coalesce(new, old);
end $$;
create trigger staff_keep_admin before update or delete on public.staff
  for each row execute function public.staff_keep_admin();

-- Admin overview: staff with their login email, last sign-in, whether
-- 2-factor is set up, and how many open files are assigned to them.
create function public.staff_overview() returns table (
  user_id uuid, role public.staff_role, full_name text, phone text, email text, active boolean,
  created_at timestamptz, last_sign_in_at timestamptz, mfa_enrolled boolean, open_files integer)
language sql stable security definer set search_path = public, auth as $$
  select s.user_id, s.role, s.full_name, s.phone, coalesce(u.email, s.email), s.active, s.created_at,
         u.last_sign_in_at,
         exists (select 1 from auth.mfa_factors f where f.user_id = s.user_id and f.status = 'verified'),
         (select count(*)::int from public.requests r where r.assigned_counsellor = s.user_id
            and r.stage not in ('arrived', 'closed'))
  from public.staff s left join auth.users u on u.id = s.user_id
  where public.has_role('admin')
  order by s.active desc, s.role, s.full_name
$$;
