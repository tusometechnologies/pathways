-- Study Abroad Pathways: scholarships listing and the free first consultation.

-- ---------------------------------------------------------------------------
-- Scholarships. Same rule as programmes (rule 3): shown only when verified,
-- with a source and a "last checked" date. Starts empty in production.
-- ---------------------------------------------------------------------------
create table public.scholarships (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  provider text not null default '',
  -- A destination code, or 'ANY' when not tied to one country.
  country text not null check (country in ('IN', 'PL', 'IT', 'TR', 'MY', 'TZ', 'ANY')),
  levels text[] not null default '{}' check (levels <@ array['foundation', 'diploma', 'bachelor', 'master']),
  -- Field-of-study codes; empty = any field.
  fields text[] not null default '{}',
  coverage text not null check (coverage in ('full', 'tuition', 'partial', 'living', 'other')),
  amount_text text not null default '',
  eligibility_summary text not null default '',
  -- Null = rolling or not announced.
  deadline date,
  application_url text,
  source_url text,
  last_checked date,
  verified boolean not null default false,
  active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (not verified or (source_url is not null and last_checked is not null))
);
alter table public.scholarships enable row level security;
create policy scholarships_staff on public.scholarships for select to authenticated using (public.is_staff());
create policy scholarships_write on public.scholarships for all to authenticated
  using (public.has_role('admin', 'dri')) with check (public.has_role('admin', 'dri'));
grant select, insert, update, delete on public.scholarships to authenticated;
grant all on public.scholarships to service_role;
create trigger audit_scholarships after insert or update or delete on public.scholarships
  for each row execute function public.audit();

-- What the public sees: verified, active, deadline not passed.
create view public.listed_scholarships as
  select id, name, provider, country, levels, fields, coverage, amount_text, eligibility_summary, deadline,
         application_url, source_url, last_checked, is_demo
  from public.scholarships
  where verified and active and source_url is not null and last_checked is not null
    and (deadline is null or deadline >= current_date);
grant select on public.listed_scholarships to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Free first consultation: one per phone number, booked without an account.
-- Settings key 'free_consultation': {"enabled": true, "minutes": 30}.
-- ---------------------------------------------------------------------------
insert into public.settings (key, value) values ('free_consultation', '{"enabled": true, "minutes": 30}')
on conflict (key) do nothing;
drop policy settings_read on public.settings;
create policy settings_read on public.settings for select to anon, authenticated
  using (key in ('matching', 'fee', 'uploads', 'channels', 'free_consultation') or public.is_staff());

create table public.intro_bookings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null unique references public.consultation_slots (id),
  name text not null check (length(trim(name)) between 2 and 120),
  phone text not null check (phone ~ '^\+[0-9]{8,15}$'),
  topic text not null default '' check (length(topic) <= 500),
  lang text not null default 'sw' check (lang in ('en', 'sw')),
  consent_version integer,
  status text not null default 'booked' check (status in ('booked', 'done', 'no_show', 'cancelled')),
  staff_note text not null default '',
  -- Set when the person later starts a request (for analysis).
  request_id uuid references public.requests (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.intro_bookings (phone);
alter table public.intro_bookings enable row level security;
create policy intro_staff_read on public.intro_bookings for select to authenticated using (public.has_role('admin', 'dri', 'counsellor'));
create policy intro_staff_update on public.intro_bookings for update to authenticated using (public.has_role('admin', 'dri', 'counsellor'));
grant select, update on public.intro_bookings to authenticated;
grant all on public.intro_bookings to service_role;
create trigger audit_intro_bookings after insert or update or delete on public.intro_bookings
  for each row execute function public.audit();

-- A slot is taken by a paid consultation or a free one.
create or replace view public.open_slots as
  select s.id, s.counsellor_id, s.starts_at, s.ends_at, s.mode, s.location
  from public.consultation_slots s
  where s.starts_at > now()
    and not exists (select 1 from public.consultations c where c.slot_id = s.id)
    and not exists (select 1 from public.intro_bookings b where b.slot_id = s.id and b.status <> 'cancelled');

-- The public list of free times: no counsellor IDs.
create view public.free_slots as
  select id, starts_at, ends_at, mode, location from public.open_slots
  where starts_at > now() + interval '2 hours' and starts_at < now() + interval '30 days'
    and coalesce((select (value ->> 'enabled')::boolean from public.settings where key = 'free_consultation'), false);
grant select on public.free_slots to anon, authenticated;

alter table public.staff_alerts drop constraint staff_alerts_kind_check;
alter table public.staff_alerts add constraint staff_alerts_kind_check
  check (kind in ('new_paid_file', 'payment_pending', 'under_18', 'welfare_keyword', 'no_match', 'deletion_request', 'callback', 'intro_booked'));

-- Booking a free first consultation. Anyone may call it.
create function public.book_intro(slot uuid, p_name text, p_phone text, p_topic text, p_lang text, p_consent boolean, p_consent_version integer)
returns uuid language plpgsql security definer set search_path = public as $$
declare s public.consultation_slots; bid uuid; ch jsonb;
begin
  if not coalesce((select (value ->> 'enabled')::boolean from public.settings where key = 'free_consultation'), false) then
    raise exception 'Free consultations are not available at the moment.';
  end if;
  if not coalesce(p_consent, false) then raise exception 'Consent is needed to book.'; end if;
  -- Lock the slot so a paid booking and a free booking cannot take it at once.
  select * into s from public.consultation_slots where id = slot for update;
  if s.id is null or s.starts_at <= now() + interval '2 hours' then raise exception 'This time is no longer available.'; end if;
  if exists (select 1 from public.consultations where slot_id = slot)
     or exists (select 1 from public.intro_bookings where slot_id = slot and status <> 'cancelled') then
    raise exception 'This time has just been booked. Please choose another.';
  end if;
  if exists (select 1 from public.intro_bookings where phone = p_phone and status in ('booked', 'done', 'no_show')) then
    raise exception 'This number already has a free consultation. A counsellor can book another one for you.';
  end if;
  -- A cancelled booking frees the slot for someone else.
  delete from public.intro_bookings where slot_id = slot and status = 'cancelled';
  insert into public.intro_bookings (slot_id, name, phone, topic, lang, consent_version)
  values (slot, trim(p_name), p_phone, coalesce(p_topic, ''), coalesce(p_lang, 'sw'), p_consent_version)
  returning id into bid;
  insert into public.staff_alerts (kind, request_id, message)
  values ('intro_booked', null, 'Free consultation booked by ' || trim(p_name) || ' (' || p_phone || ') for ' ||
          to_char(s.starts_at at time zone 'Africa/Dar_es_Salaam', 'DD Mon HH24:MI') || ' EAT');
  ch := coalesce((select value from public.settings where key = 'channels'), '{"sms": true}');
  if coalesce((ch ->> 'sms')::boolean, false) then
    insert into public.notifications (request_id, channel, to_address, template, lang, payload)
    values (null, 'sms', p_phone, 'intro_booked', coalesce(p_lang, 'sw'),
            jsonb_build_object('name', trim(p_name), 'when', to_char(s.starts_at at time zone 'Africa/Dar_es_Salaam', 'DD Mon HH24:MI'),
                               'mode', s.mode, 'location', s.location));
  end if;
  return bid;
end $$;
grant execute on function public.book_intro(uuid, text, text, text, text, boolean, integer) to anon, authenticated;

-- Paid consultations must respect free bookings too (replaces the original).
create or replace function public.book_consultation(rid uuid, slot uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.requests; s public.consultation_slots; cid uuid;
begin
  select * into r from public.requests where id = rid;
  if r.id is null or not (r.user_id = auth.uid() or public.is_request_staff(rid)) then raise exception 'Not allowed'; end if;
  if r.file_number is null then raise exception 'Open your file to book consultations'; end if;
  if r.file_valid_until is not null and r.file_valid_until < current_date then raise exception 'Your file period has ended'; end if;
  select * into s from public.consultation_slots where id = slot for update;
  if s.id is null or s.starts_at <= now() then raise exception 'This time has passed'; end if;
  if exists (select 1 from public.intro_bookings where slot_id = slot and status <> 'cancelled') then
    raise exception 'This time has just been booked. Please choose another.';
  end if;
  insert into public.consultations (request_id, slot_id) values (rid, slot) returning id into cid;
  perform public.enqueue_notification(rid, 'consultation_booked', jsonb_build_object('slot', slot));
  return cid;
exception when unique_violation then
  raise exception 'This time has just been booked. Please choose another.';
end $$;

insert into public.content (key, lang, body) values
  ('free_consultation', 'en', 'Your first consultation is free: 30 minutes with a TUSOME counsellor, online or at our office, to talk about the career you want and your options. There is no obligation to open a file.'),
  ('free_consultation', 'sw', 'Mashauriano yako ya kwanza ni bure: dakika 30 na mshauri wa TUSOME, mtandaoni au ofisini kwetu, kuzungumzia taaluma unayoitaka na machaguo yako. Hakuna wajibu wa kufungua faili.'),
  ('tpl.intro_booked', 'en', 'TUSOME: {name}, your free consultation is booked for {when} (EAT). We will contact you before then.'),
  ('tpl.intro_booked', 'sw', 'TUSOME: {name}, mashauriano yako ya bure yamepangwa {when} (EAT). Tutawasiliana nawe kabla ya muda huo.'),
  ('scholarships_note', 'en', 'Scholarships are awarded by the provider, not by TUSOME, and are competitive. Always check the details on the provider''s own page. Your counsellor can help you prepare an application.'),
  ('scholarships_note', 'sw', 'Ufadhili hutolewa na mtoaji, si TUSOME, na kuna ushindani. Daima hakikisha maelezo kwenye ukurasa wa mtoaji mwenyewe. Mshauri wako anaweza kukusaidia kuandaa maombi.');
