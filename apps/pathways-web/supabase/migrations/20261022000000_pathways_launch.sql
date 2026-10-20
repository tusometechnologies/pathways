-- Study Abroad Pathways: launch readiness.
--  1. Scholarship ownership (decision P-D19): named staff (Joseph and Hamis)
--     can edit scholarships whatever their role; monthly re-check alerts;
--     a scholarship not re-checked for 62 days is hidden from the public.
--  2. Manual mobile-money payments (decision P-D20) until a payment
--     aggregator is contracted: the student pays to TUSOME's number and
--     enters the transaction reference; Finance or Admin confirms it.

-- ---------------------------------------------------------------------------
-- 1. Scholarships
-- ---------------------------------------------------------------------------
alter table public.staff add column scholarship_editor boolean not null default false;

create function public.can_edit_scholarships() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin', 'dri')
    or (public.is_staff() and exists (select 1 from public.staff where user_id = auth.uid() and active and scholarship_editor))
$$;

drop policy scholarships_write on public.scholarships;
create policy scholarships_write on public.scholarships for all to authenticated
  using (public.can_edit_scholarships()) with check (public.can_edit_scholarships());

-- Hidden from the public once not re-checked for 62 days (two monthly cycles).
create or replace view public.listed_scholarships as
  select id, name, provider, country, levels, fields, coverage, amount_text, eligibility_summary, deadline,
         application_url, source_url, last_checked, is_demo
  from public.scholarships
  where verified and active and source_url is not null and last_checked is not null
    and last_checked >= current_date - 62
    and (deadline is null or deadline >= current_date);

alter table public.staff_alerts drop constraint staff_alerts_kind_check;
alter table public.staff_alerts add constraint staff_alerts_kind_check
  check (kind in ('new_paid_file', 'payment_pending', 'under_18', 'welfare_keyword', 'no_match', 'deletion_request',
                  'callback', 'intro_booked', 'scholarship_recheck', 'manual_payment'));
alter table public.staff_alerts add column subject_id uuid;

drop policy alerts_select on public.staff_alerts;
create policy alerts_select on public.staff_alerts for select to authenticated
  using (public.has_role('admin', 'dri')
         or (request_id is not null and public.is_request_staff(request_id))
         or (kind = 'scholarship_recheck' and public.can_edit_scholarships())
         or (kind = 'manual_payment' and public.has_role('finance')));
drop policy alerts_resolve on public.staff_alerts;
create policy alerts_resolve on public.staff_alerts for update to authenticated
  using (public.has_role('admin', 'dri')
         or (request_id is not null and public.is_request_staff(request_id))
         or (kind = 'scholarship_recheck' and public.can_edit_scholarships())
         or (kind = 'manual_payment' and public.has_role('finance')));

-- Run daily (pg_cron). One open alert per scholarship due for its monthly check.
create function public.scholarship_recheck_alerts() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  insert into public.staff_alerts (kind, request_id, subject_id, message)
  select 'scholarship_recheck', null, s.id,
         'Scholarship due for its monthly re-check: ' || s.name || ' (last checked ' || to_char(s.last_checked, 'DD Mon YYYY') ||
         case when s.last_checked < current_date - 62 then '; now hidden from students' else '' end || ')'
  from public.scholarships s
  where s.verified and s.active and (s.deadline is null or s.deadline >= current_date)
    and s.last_checked < current_date - 30
    and not exists (select 1 from public.staff_alerts a where a.kind = 'scholarship_recheck' and a.subject_id = s.id and a.resolved_at is null);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.scholarship_recheck_alerts() from public;

-- Re-checking a scholarship (a newer last_checked) closes its open alert.
create function public.scholarships_resolve_alert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.last_checked is distinct from old.last_checked and new.last_checked >= current_date - 30 then
    update public.staff_alerts set resolved_at = now(), resolved_by = auth.uid()
    where kind = 'scholarship_recheck' and subject_id = new.id and resolved_at is null;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger scholarships_resolve_alert before update on public.scholarships
  for each row execute function public.scholarships_resolve_alert();

-- The staff overview now shows who may edit scholarships.
drop function public.staff_overview();
create function public.staff_overview() returns table (
  user_id uuid, role public.staff_role, full_name text, phone text, email text, active boolean,
  created_at timestamptz, last_sign_in_at timestamptz, mfa_enrolled boolean, open_files integer, scholarship_editor boolean)
language sql stable security definer set search_path = public, auth as $$
  select s.user_id, s.role, s.full_name, s.phone, coalesce(u.email, s.email), s.active, s.created_at,
         u.last_sign_in_at,
         exists (select 1 from auth.mfa_factors f where f.user_id = s.user_id and f.status = 'verified'),
         (select count(*)::int from public.requests r where r.assigned_counsellor = s.user_id
            and r.stage not in ('arrived', 'closed')),
         s.scholarship_editor
  from public.staff s left join auth.users u on u.id = s.user_id
  where public.has_role('admin')
  order by s.active desc, s.role, s.full_name
$$;

-- ---------------------------------------------------------------------------
-- 2. Payments: manual mode until an aggregator is contracted
-- ---------------------------------------------------------------------------
-- settings 'payments': {"mode": "manual"} or {"mode": "provider"} (pay function
-- then uses PAYMENTS_PROVIDER). Public, so the payment screen knows what to show.
insert into public.settings (key, value) values ('payments', '{"mode": "manual"}') on conflict (key) do nothing;
drop policy settings_read on public.settings;
create policy settings_read on public.settings for select to anon, authenticated
  using (key in ('matching', 'fee', 'uploads', 'channels', 'free_consultation', 'payments') or public.is_staff());

-- A transaction reference can only be used once.
create unique index payments_manual_ref on public.payments (upper(provider_ref)) where provider = 'manual' and status <> 'failed';

create function public.payments_manual_alert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.provider = 'manual' then
    insert into public.staff_alerts (kind, request_id, subject_id, message)
    values ('manual_payment', null, new.id,
            'Payment to verify: TZS ' || new.amount || ' by ' || new.method || ', reference ' || coalesce(new.provider_ref, '?') ||
            ' from ' || coalesce(new.msisdn, '?') || ' (request ' || (select ref from public.requests where id = new.request_id) || ')');
  end if;
  return new;
end $$;
create trigger payments_manual_alert after insert on public.payments
  for each row execute function public.payments_manual_alert();

-- Finance or Admin confirms after seeing the money in TUSOME's statement.
create function public.confirm_manual_payment(pid uuid) returns public.payments
language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  if not public.has_role('admin', 'finance') then raise exception 'Only Finance or Admin can confirm payments'; end if;
  select * into p from public.payments where id = pid;
  if p.id is null or p.provider <> 'manual' then raise exception 'Not a manual payment'; end if;
  if p.status <> 'pending' then raise exception 'This payment is already %', p.status; end if;
  p := public.complete_payment(pid, 'success', p.provider_ref, null);
  update public.staff_alerts set resolved_at = now(), resolved_by = auth.uid() where kind = 'manual_payment' and subject_id = pid and resolved_at is null;
  insert into public.audit_log (actor, action, table_name, row_id) values (auth.uid(), 'confirm_payment', 'payments', pid::text);
  return p;
end $$;

create function public.reject_manual_payment(pid uuid, reason text) returns public.payments
language plpgsql security definer set search_path = public as $$
declare p public.payments;
begin
  if not public.has_role('admin', 'finance') then raise exception 'Only Finance or Admin can reject payments'; end if;
  if coalesce(trim(reason), '') = '' then raise exception 'Give a reason the student will understand'; end if;
  select * into p from public.payments where id = pid;
  if p.id is null or p.provider <> 'manual' or p.status <> 'pending' then raise exception 'Not a pending manual payment'; end if;
  p := public.complete_payment(pid, 'failed', p.provider_ref, reason);
  update public.staff_alerts set resolved_at = now(), resolved_by = auth.uid() where kind = 'manual_payment' and subject_id = pid and resolved_at is null;
  insert into public.audit_log (actor, action, table_name, row_id) values (auth.uid(), 'reject_payment', 'payments', pid::text);
  return p;
end $$;

-- Finance sees the payer number and pending manual payments.
drop function public.finance_payments();
drop view public.payments_finance;
create view public.payments_finance with (security_invoker = true) as
  select p.id, r.file_number, r.ref, p.amount, p.currency, p.method, p.provider, p.provider_ref, p.msisdn,
         p.status, p.failure_reason, p.receipt_number, p.created_at, p.updated_at
  from public.payments p join public.requests r on r.id = p.request_id;
create function public.finance_payments() returns setof public.payments_finance
language sql stable security definer set search_path = public as $$
  select p.id, r.file_number, r.ref, p.amount, p.currency, p.method, p.provider, p.provider_ref, p.msisdn,
         p.status, p.failure_reason, p.receipt_number, p.created_at, p.updated_at
  from public.payments p join public.requests r on r.id = p.request_id
  where public.has_role('admin', 'dri', 'finance')
  order by p.created_at desc
$$;

insert into public.content (key, lang, body) values
  ('manual_payment_instructions', 'en', E'[TO FILL: how to pay TZS 50,000 to TUSOME by mobile money — Lipa Namba / till or paybill number and business name for each network, and bank details if allowed.]\n\nAfter paying, enter the transaction reference from your confirmation SMS below. Our Finance team checks it, usually within one working day, and then opens your file.'),
  ('manual_payment_instructions', 'sw', E'[TO FILL: jinsi ya kulipa TZS 50,000 kwa TUSOME kwa pesa ya simu — Lipa Namba / namba ya till au paybill na jina la biashara kwa kila mtandao, na taarifa za benki ikiruhusiwa.]\n\nBaada ya kulipa, weka namba ya muamala kutoka kwenye SMS ya uthibitisho hapa chini. Timu yetu ya Fedha huikagua, kwa kawaida ndani ya siku moja ya kazi, kisha hufungua faili lako.');
