-- Study Abroad Pathways: initial schema.
-- A separate Supabase project from TABASAM Mobile. TUSOME Technologies, confidential.
--
-- Rules enforced here (numbers refer to the build specification, Section 2):
--   1  There is no commission column anywhere. The catalogue tables, the
--      student-facing view and the match log have none; a test checks it.
--   3  Students only see programmes through listed_programmes, which requires
--      approved_partner, fee_verified, a fee source and a "last checked" date.
--   7  Consents are insert-only rows with the version of the text agreed to.
--   8  A payment cannot be created for an under-18 student without guardian
--      details and guardian consent (trigger on payments).
-- Staff access needs a staff role AND a 2-factor session (aal2).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Staff and access helpers
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('admin', 'dri', 'counsellor', 'finance');

create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.staff_role not null,
  full_name text not null default '',
  phone text,
  email text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- The caller's staff role, or null. Requires an active staff row and a
-- session that passed 2-factor authentication (Supabase MFA, aal2).
create function public.my_staff_role() returns public.staff_role
language sql stable security definer set search_path = public as $$
  select s.role from public.staff s
  where s.user_id = auth.uid() and s.active
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

create function public.has_role(variadic roles public.staff_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.my_staff_role() = any (roles), false)
$$;

create function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.my_staff_role() is not null
$$;

alter table public.staff enable row level security;
create policy staff_self_or_admin on public.staff for select to authenticated
  using (user_id = auth.uid() or public.is_staff());
create policy staff_admin_write on public.staff for all to authenticated
  using (public.has_role('admin')) with check (public.has_role('admin'));

-- ---------------------------------------------------------------------------
-- Settings and content (editable by Admin and DRI)
-- ---------------------------------------------------------------------------
create table public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

-- Disclosure, fee terms, FAQ, privacy notice, notification templates and
-- interface string overrides, per language. Every change bumps the version;
-- consents record the version the student agreed to.
create table public.content (
  key text not null,
  lang text not null check (lang in ('en', 'sw')),
  body text not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id),
  primary key (key, lang)
);

create table public.content_history (
  key text not null,
  lang text not null,
  version integer not null,
  body text not null,
  saved_at timestamptz not null default now(),
  saved_by uuid,
  primary key (key, lang, version)
);

create function public.content_versioning() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if new.body is distinct from old.body then
      new.version := old.version + 1;
    else
      new.version := old.version;
    end if;
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger content_versioning before insert or update on public.content
  for each row execute function public.content_versioning();

create function public.content_history_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.content_history (key, lang, version, body, saved_by)
  values (new.key, new.lang, new.version, new.body, auth.uid())
  on conflict do nothing;
  return new;
end $$;
create trigger content_history_log after insert or update on public.content
  for each row execute function public.content_history_log();

alter table public.settings enable row level security;
alter table public.content enable row level security;
alter table public.content_history enable row level security;
create policy settings_read on public.settings for select to anon, authenticated using (key in ('matching', 'fee', 'uploads', 'channels') or public.is_staff());
create policy settings_write on public.settings for all to authenticated
  using (public.has_role('admin', 'dri')) with check (public.has_role('admin', 'dri'));
create policy content_read on public.content for select to anon, authenticated using (true);
create policy content_write on public.content for all to authenticated
  using (public.has_role('admin', 'dri')) with check (public.has_role('admin', 'dri'));
create policy content_history_read on public.content_history for select to authenticated using (public.is_staff());

-- ---------------------------------------------------------------------------
-- Catalogue: professions, universities, programmes. Starts empty; staff add
-- verified records. No commission column (rule 1).
-- ---------------------------------------------------------------------------
create table public.professions (
  id text primary key,
  name_en text not null,
  name_sw text not null,
  aliases text[] not null default '{}',
  fields text[] not null default '{}',
  regulated boolean not null default false,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.universities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text not null check (country in ('IN', 'PL', 'IT', 'TR', 'MY', 'TZ')),
  city text not null default '',
  type text not null default '',
  accreditation_evidence text not null default '',
  recognition_status text not null default 'pending' check (recognition_status in ('recognised', 'pending', 'not_recognised')),
  recognition_checked_on date,
  recognition_source text not null default '',
  -- For Tanzanian institutions this means "approved for listing": TUSOME
  -- earns nothing from them, but they are checked like any other.
  approved_partner boolean not null default false,
  international_office_contact text not null default '',
  welfare_notes text not null default '',
  welfare_rating numeric check (welfare_rating between 0 and 5),
  funding_docs_at_offer boolean not null default false,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (recognition_status <> 'recognised' or recognition_checked_on is not null)
);

create table public.programmes (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities (id),
  name text not null,
  field text not null,
  level text not null check (level in ('foundation', 'diploma', 'bachelor', 'master')),
  duration_years numeric not null check (duration_years > 0),
  language text not null default 'English',
  intake_months smallint[] not null check (array_length(intake_months, 1) > 0 and 1 <= all (intake_months) and 12 >= all (intake_months)),
  entry_summary text not null default '',
  accepted_prior_levels text[] not null default '{}',
  max_acsee_division smallint check (max_acsee_division between 1 and 4),
  required_subjects text[] not null default '{}',
  tuition_per_year numeric not null check (tuition_per_year >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  fee_year text not null default '',
  one_time_fees numeric check (one_time_fees >= 0),
  accommodation_per_year numeric check (accommodation_per_year >= 0),
  living_per_year numeric check (living_per_year >= 0),
  insurance_per_year numeric check (insurance_per_year >= 0),
  visa_travel numeric check (visa_travel >= 0),
  fee_source_url text,
  fee_last_checked date,
  fee_verified boolean not null default false,
  quality_score numeric check (quality_score between 0 and 100),
  active boolean not null default true,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Rule 3: "verified" needs a source and a date.
  check (not fee_verified or (fee_source_url is not null and fee_last_checked is not null))
);
create index on public.programmes (field, level);

alter table public.professions enable row level security;
alter table public.universities enable row level security;
alter table public.programmes enable row level security;
create policy professions_read on public.professions for select to anon, authenticated using (active or public.is_staff());
create policy professions_write on public.professions for all to authenticated
  using (public.has_role('admin', 'dri')) with check (public.has_role('admin', 'dri'));
-- Full catalogue records (contacts, welfare notes) are staff-only.
create policy universities_staff on public.universities for select to authenticated using (public.is_staff());
create policy universities_write on public.universities for all to authenticated
  using (public.has_role('admin', 'dri')) with check (public.has_role('admin', 'dri'));
create policy programmes_staff on public.programmes for select to authenticated using (public.is_staff());
create policy programmes_write on public.programmes for all to authenticated
  using (public.has_role('admin', 'dri')) with check (public.has_role('admin', 'dri'));

-- What students may see: listed programmes only, display columns only.
create view public.listed_programmes as
  select p.id, p.university_id, u.name as university_name, u.country, u.city,
         p.name, p.field, p.level, p.duration_years, p.language, p.intake_months,
         p.entry_summary, p.tuition_per_year, p.currency, p.fee_year,
         p.one_time_fees, p.accommodation_per_year, p.living_per_year, p.insurance_per_year, p.visa_travel,
         p.fee_source_url, p.fee_last_checked,
         u.recognition_status, u.recognition_checked_on, u.funding_docs_at_offer,
         u.is_demo or p.is_demo as is_demo
  from public.programmes p join public.universities u on u.id = p.university_id
  where p.active and p.fee_verified and u.approved_partner
    and p.fee_source_url is not null and p.fee_last_checked is not null;
grant select on public.listed_programmes to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Student requests (files)
-- ---------------------------------------------------------------------------
create type public.stage as enum (
  'enquiry', 'pathway_assessment', 'shortlist', 'file_opened', 'applied',
  'offer_received', 'accepted_deposit', 'visa', 'pre_departure', 'arrived', 'closed'
);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Short reference for the student and staff before a file number exists.
  ref text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  file_number text unique,
  stage public.stage not null default 'enquiry',
  lang text not null default 'sw' check (lang in ('en', 'sw')),
  lead_source text not null default '',
  contact_phone text,
  contact_email text,
  profession_text text not null default '',
  profession_id text references public.professions (id),
  fields text[] not null default '{}',
  answers jsonb not null default '{}',
  -- Optional: region, sex, support needs. Used only for anonymised analysis.
  demographics jsonb not null default '{}',
  chosen_programme_ids uuid[] not null default '{}',
  -- 1, 2, 3 or 'tz': which result card the student chose first.
  chosen_rank text check (chosen_rank in ('1', '2', '3', 'tz')),
  screening_completed_at timestamptz,
  results_viewed_at timestamptz,
  option_chosen_at timestamptz,
  info_completed_at timestamptz,
  paid_at timestamptz,
  applied_at timestamptz,
  offer_at timestamptz,
  enrolled_at timestamptz,
  file_valid_until date,
  minor boolean not null default false,
  no_match boolean not null default false,
  budget_gap boolean not null default false,
  counsellor_override boolean not null default false,
  assigned_counsellor uuid references auth.users (id),
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.requests (user_id);
create index on public.requests (assigned_counsellor);

-- Staff who may see a request: Admin and DRI all; a counsellor the ones
-- assigned to them. Finance sees payments only (see payments).
create function public.can_see_request(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.requests r where r.id = rid and (
      r.user_id = auth.uid()
      or public.has_role('admin', 'dri')
      or (public.has_role('counsellor') and r.assigned_counsellor = auth.uid())
    )
  )
$$;

create function public.is_request_staff(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin', 'dri')
    or (public.has_role('counsellor') and exists (
      select 1 from public.requests r where r.id = rid and r.assigned_counsellor = auth.uid()))
$$;

create function public.owns_request(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.requests r where r.id = rid and r.user_id = auth.uid())
$$;

-- Students may only change their own answers and progress; everything else
-- (file number, stage, assignment, payment dates, flags) is set by staff or
-- by the server. Once the file is opened, programme changes go through a
-- change request that a counsellor approves.
-- Security invoker on purpose: current_user must be the caller's role.
create function public.requests_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  if current_user in ('postgres', 'service_role', 'supabase_admin') then return new; end if;
  if public.is_request_staff(old.id) then
    if new.user_id <> old.user_id or new.file_number is distinct from old.file_number or new.paid_at is distinct from old.paid_at then
      raise exception 'File number, owner and payment date are set by the payment process only';
    end if;
    if new.assigned_counsellor is distinct from old.assigned_counsellor and not public.has_role('admin', 'dri') then
      raise exception 'Only Admin or DRI can assign counsellors';
    end if;
    return new;
  end if;
  if new.user_id <> old.user_id or new.file_number is distinct from old.file_number or new.stage <> old.stage
     or new.paid_at is distinct from old.paid_at or new.applied_at is distinct from old.applied_at
     or new.offer_at is distinct from old.offer_at or new.enrolled_at is distinct from old.enrolled_at
     or new.file_valid_until is distinct from old.file_valid_until or new.minor <> old.minor
     or new.no_match <> old.no_match or new.budget_gap <> old.budget_gap
     or new.counsellor_override <> old.counsellor_override
     or new.assigned_counsellor is distinct from old.assigned_counsellor or new.is_demo <> old.is_demo then
    raise exception 'This field can only be changed by TUSOME staff';
  end if;
  if old.file_number is not null and new.chosen_programme_ids is distinct from old.chosen_programme_ids then
    raise exception 'Your file is open: ask your counsellor to change your programmes';
  end if;
  return new;
end $$;
create trigger requests_guard before update on public.requests
  for each row execute function public.requests_guard();

-- Students start requests for themselves only; the server-only columns keep
-- their defaults.
-- Security invoker on purpose: current_user must be the caller's role.
create function public.requests_insert_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('postgres', 'service_role', 'supabase_admin') or public.is_staff() then return new; end if;
  new.user_id := auth.uid();
  new.file_number := null; new.stage := 'enquiry'; new.paid_at := null; new.applied_at := null;
  new.offer_at := null; new.enrolled_at := null; new.file_valid_until := null; new.minor := false;
  new.no_match := false; new.budget_gap := false; new.counsellor_override := false;
  new.assigned_counsellor := null; new.is_demo := false;
  return new;
end $$;
create trigger requests_insert_guard before insert on public.requests
  for each row execute function public.requests_insert_guard();

alter table public.requests enable row level security;
create policy requests_select on public.requests for select to authenticated
  using (user_id = auth.uid() or public.has_role('admin', 'dri')
         or (public.has_role('counsellor') and assigned_counsellor = auth.uid()));
create policy requests_insert on public.requests for insert to authenticated
  with check (user_id = auth.uid());
create policy requests_update on public.requests for update to authenticated
  using (user_id = auth.uid() or public.has_role('admin', 'dri')
         or (public.has_role('counsellor') and assigned_counsellor = auth.uid()));

-- Offer-letter information. Passport numbers live here and are visible only
-- to the student, the assigned counsellor, DRI and Admin (never Finance,
-- never analytics or exports).
create table public.request_personal (
  request_id uuid primary key references public.requests (id) on delete cascade,
  full_name text not null default '',
  date_of_birth date,
  sex text not null default '',
  nationality text not null default '',
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  region text not null default '',
  passport_number text not null default '',
  passport_issue date,
  passport_expiry date,
  passport_to_follow boolean not null default false,
  guardian jsonb,
  english jsonb not null default '{}',
  statement text not null default '',
  funding_plan text not null default '',
  emergency jsonb,
  updated_at timestamptz not null default now()
);
alter table public.request_personal enable row level security;
create policy personal_select on public.request_personal for select to authenticated using (public.can_see_request(request_id));
create policy personal_insert on public.request_personal for insert to authenticated
  with check (public.owns_request(request_id) or public.is_request_staff(request_id));
create policy personal_update on public.request_personal for update to authenticated
  using (public.owns_request(request_id) or public.is_request_staff(request_id));

-- Keep requests.minor in step with the date of birth; alert staff once.
create function public.personal_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare is_minor boolean;
begin
  new.updated_at := now();
  is_minor := new.date_of_birth is null or new.date_of_birth > (current_date - interval '18 years');
  update public.requests set minor = is_minor where id = new.request_id and minor <> is_minor;
  if is_minor and new.date_of_birth is not null
     and (tg_op = 'INSERT' or old.date_of_birth is distinct from new.date_of_birth) then
    insert into public.staff_alerts (kind, request_id, message)
    values ('under_18', new.request_id, 'Applicant is under 18: guardian details and consent are required.');
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Consents (rule 7). Insert-only; withdrawal is a new row with granted = false.
-- ---------------------------------------------------------------------------
create type public.consent_kind as enum ('store', 'share_universities', 'guardian', 'fee_terms', 'no_guarantee');

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  kind public.consent_kind not null,
  granted boolean not null default true,
  -- The content key and version of the text shown, e.g. ('fee_terms', 3).
  content_key text,
  content_version integer,
  lang text,
  -- For guardian consent: who gave it.
  given_by_name text,
  given_by_relationship text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.consents (request_id, kind, created_at desc);
alter table public.consents enable row level security;
create policy consents_select on public.consents for select to authenticated using (public.can_see_request(request_id));
create policy consents_insert on public.consents for insert to authenticated
  with check (public.owns_request(request_id) and created_by = auth.uid());

create function public.has_consent(rid uuid, k public.consent_kind) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select granted from public.consents where request_id = rid and kind = k
                   order by created_at desc, id limit 1), false)
$$;

-- ---------------------------------------------------------------------------
-- Documents. Files are in the private "student-docs" bucket; downloads go
-- through the doc-url Edge Function, which signs a short-lived link and logs it.
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  doc_type text not null check (doc_type in ('passport_bio', 'csee_certificate', 'acsee_certificate', 'transcripts',
    'diploma_degree', 'birth_certificate', 'english_test', 'sponsor_letter', 'bank_statement', 'offer_letter')),
  status text not null default 'uploaded' check (status in ('uploaded', 'to_follow')),
  storage_path text,
  mime text,
  size_bytes integer,
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check (status = 'to_follow' or storage_path is not null)
);
create index on public.documents (request_id);
alter table public.documents enable row level security;
create policy documents_select on public.documents for select to authenticated using (public.can_see_request(request_id));
create policy documents_insert on public.documents for insert to authenticated
  with check ((public.owns_request(request_id) and doc_type <> 'offer_letter') or public.is_request_staff(request_id));
create policy documents_delete on public.documents for delete to authenticated
  using ((public.owns_request(request_id) and doc_type <> 'offer_letter') or public.is_request_staff(request_id));

create table public.document_access_log (
  id bigint generated always as identity primary key,
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid,
  accessed_at timestamptz not null default now()
);
alter table public.document_access_log enable row level security;
create policy doc_log_read on public.document_access_log for select to authenticated using (public.has_role('admin', 'dri'));

-- ---------------------------------------------------------------------------
-- Match log (Section 4.6). Written by the match Edge Function only.
-- ---------------------------------------------------------------------------
create table public.match_runs (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  engine_version text not null,
  inputs jsonb not null,
  settings jsonb not null,
  result jsonb not null,
  shown uuid[] not null default '{}',
  tanzania_option uuid,
  no_match boolean not null default false,
  run_by uuid,
  created_at timestamptz not null default now()
);
create index on public.match_runs (request_id, created_at desc);
alter table public.match_runs enable row level security;
create policy match_runs_select on public.match_runs for select to authenticated using (public.can_see_request(request_id));

-- ---------------------------------------------------------------------------
-- Staff alerts, notes, stage history, follow-ups, messages
-- ---------------------------------------------------------------------------
create table public.staff_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('new_paid_file', 'payment_pending', 'under_18', 'welfare_keyword', 'no_match', 'deletion_request')),
  request_id uuid references public.requests (id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid
);
alter table public.staff_alerts enable row level security;
create policy alerts_select on public.staff_alerts for select to authenticated
  using (public.has_role('admin', 'dri') or (request_id is not null and public.is_request_staff(request_id)));
create policy alerts_resolve on public.staff_alerts for update to authenticated
  using (public.has_role('admin', 'dri') or (request_id is not null and public.is_request_staff(request_id)));

create trigger personal_sync before insert or update on public.request_personal
  for each row execute function public.personal_sync();

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  author uuid not null default auth.uid(),
  body text not null check (length(body) > 0),
  created_at timestamptz not null default now()
);
alter table public.notes enable row level security;
create policy notes_select on public.notes for select to authenticated using (public.is_request_staff(request_id));
create policy notes_insert on public.notes for insert to authenticated
  with check (public.is_request_staff(request_id) and author = auth.uid());

create table public.stage_history (
  id bigint generated always as identity primary key,
  request_id uuid not null references public.requests (id) on delete cascade,
  from_stage public.stage,
  to_stage public.stage not null,
  changed_by uuid,
  created_at timestamptz not null default now()
);
alter table public.stage_history enable row level security;
create policy stage_history_select on public.stage_history for select to authenticated using (public.can_see_request(request_id));

create table public.followups (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  university_id uuid references public.universities (id),
  kind text not null default 'note' check (kind in ('note', 'application_submitted', 'offer_received', 'accepted', 'visa_update')),
  event_date date not null default current_date,
  description text not null,
  visible_to_student boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.followups enable row level security;
create policy followups_select on public.followups for select to authenticated
  using (public.is_request_staff(request_id) or (visible_to_student and public.owns_request(request_id)));
create policy followups_write on public.followups for insert to authenticated with check (public.is_request_staff(request_id));

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  sender uuid not null default auth.uid(),
  from_staff boolean not null default false,
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
alter table public.messages enable row level security;
create policy messages_select on public.messages for select to authenticated using (public.can_see_request(request_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (sender = auth.uid() and (
    (public.owns_request(request_id) and not from_staff) or (public.is_request_staff(request_id) and from_staff)));

-- Welfare keywords (settings key 'welfare_keywords') in a student message alert the DRI.
create function public.messages_welfare() returns trigger
language plpgsql security definer set search_path = public as $$
declare kw text;
begin
  if new.from_staff then return new; end if;
  for kw in select jsonb_array_elements_text(coalesce((select value from public.settings where key = 'welfare_keywords'), '[]')) loop
    if position(lower(kw) in lower(new.body)) > 0 then
      insert into public.staff_alerts (kind, request_id, message)
      values ('welfare_keyword', new.request_id, 'A student message contains a welfare keyword. DRI to review.');
      exit;
    end if;
  end loop;
  return new;
end $$;
create trigger messages_welfare after insert on public.messages for each row execute function public.messages_welfare();

-- ---------------------------------------------------------------------------
-- Consultations and programme change requests
-- ---------------------------------------------------------------------------
create table public.consultation_slots (
  id uuid primary key default gen_random_uuid(),
  counsellor_id uuid not null references auth.users (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  mode text not null check (mode in ('online', 'in_person')),
  location text not null default '',
  created_at timestamptz not null default now()
);
create table public.consultations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  slot_id uuid not null unique references public.consultation_slots (id),
  status text not null default 'booked' check (status in ('booked', 'cancelled', 'done')),
  staff_notes text not null default '',
  created_at timestamptz not null default now()
);
alter table public.consultation_slots enable row level security;
alter table public.consultations enable row level security;
create policy slots_read on public.consultation_slots for select to authenticated using (true);
create policy slots_write on public.consultation_slots for all to authenticated
  using (public.has_role('admin', 'dri') or (public.has_role('counsellor') and counsellor_id = auth.uid()))
  with check (public.has_role('admin', 'dri') or (public.has_role('counsellor') and counsellor_id = auth.uid()));
-- Free future times, without revealing who booked the others.
create view public.open_slots as
  select s.id, s.counsellor_id, s.starts_at, s.ends_at, s.mode, s.location
  from public.consultation_slots s
  where s.starts_at > now() and not exists (select 1 from public.consultations c where c.slot_id = s.id);
grant select on public.open_slots to authenticated;

create policy consultations_select on public.consultations for select to authenticated using (public.can_see_request(request_id));
create policy consultations_staff on public.consultations for update to authenticated using (public.is_request_staff(request_id));

-- Unlimited consultations while the file is open and valid.
create function public.book_consultation(rid uuid, slot uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r public.requests; cid uuid;
begin
  select * into r from public.requests where id = rid;
  if r.id is null or not (r.user_id = auth.uid() or public.is_request_staff(rid)) then raise exception 'Not allowed'; end if;
  if r.file_number is null then raise exception 'Open your file to book consultations'; end if;
  if r.file_valid_until is not null and r.file_valid_until < current_date then raise exception 'Your file period has ended'; end if;
  if (select starts_at from public.consultation_slots where id = slot) <= now() then raise exception 'This time has passed'; end if;
  insert into public.consultations (request_id, slot_id) values (rid, slot) returning id into cid;
  perform public.enqueue_notification(rid, 'consultation_booked', jsonb_build_object('slot', slot));
  return cid;
exception when unique_violation then
  raise exception 'This time has just been booked. Please choose another.';
end $$;

create table public.programme_change_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  programme_ids uuid[] not null check (cardinality(programme_ids) between 1 and 3),
  status text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.programme_change_requests enable row level security;
create policy pcr_select on public.programme_change_requests for select to authenticated using (public.can_see_request(request_id));
create policy pcr_insert on public.programme_change_requests for insert to authenticated
  with check (public.owns_request(request_id) and status = 'pending');

create function public.decide_programme_change(cr uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c public.programme_change_requests;
begin
  select * into c from public.programme_change_requests where id = cr;
  if c.id is null or not public.is_request_staff(c.request_id) then raise exception 'Not allowed'; end if;
  if c.status <> 'pending' then raise exception 'Already decided'; end if;
  update public.programme_change_requests set status = case when approve then 'approved' else 'declined' end,
    decided_by = auth.uid(), decided_at = now() where id = cr;
  if approve then
    update public.requests set chosen_programme_ids = c.programme_ids, counsellor_override = true where id = c.request_id;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Notifications outbox (SMS, WhatsApp, email). Sent by notify-dispatch.
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  request_id uuid references public.requests (id) on delete cascade,
  channel text not null check (channel in ('sms', 'whatsapp', 'email')),
  to_address text not null,
  template text not null,
  lang text not null default 'sw',
  payload jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'skipped')),
  attempts integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
alter table public.notifications enable row level security;
create policy notifications_staff on public.notifications for select to authenticated
  using (public.has_role('admin', 'dri') or (request_id is not null and public.is_request_staff(request_id)));

-- Queues a template for each contact channel the student gave. Channels are
-- switched on in settings key 'channels' (e.g. {"sms": true, "whatsapp": false, "email": true}).
create function public.enqueue_notification(rid uuid, tpl text, extra jsonb default '{}') returns void
language plpgsql security definer set search_path = public as $$
declare r public.requests; ch jsonb;
begin
  select * into r from public.requests where id = rid;
  if r.id is null then return; end if;
  ch := coalesce((select value from public.settings where key = 'channels'), '{"sms": true, "email": true}');
  if r.contact_phone is not null and coalesce((ch ->> 'sms')::boolean, false) then
    insert into public.notifications (request_id, channel, to_address, template, lang, payload)
    values (rid, 'sms', r.contact_phone, tpl, r.lang, extra || jsonb_build_object('ref', r.ref, 'file_number', r.file_number));
  end if;
  if r.contact_phone is not null and coalesce((ch ->> 'whatsapp')::boolean, false) then
    insert into public.notifications (request_id, channel, to_address, template, lang, payload)
    values (rid, 'whatsapp', r.contact_phone, tpl, r.lang, extra || jsonb_build_object('ref', r.ref, 'file_number', r.file_number));
  end if;
  if r.contact_email is not null and coalesce((ch ->> 'email')::boolean, false) then
    insert into public.notifications (request_id, channel, to_address, template, lang, payload)
    values (rid, 'email', r.contact_email, tpl, r.lang, extra || jsonb_build_object('ref', r.ref, 'file_number', r.file_number));
  end if;
end $$;
revoke execute on function public.enqueue_notification(uuid, text, jsonb) from public;

-- Stage changes: history, timestamps and a notification.
create function public.requests_stage_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.stage is distinct from old.stage then
    insert into public.stage_history (request_id, from_stage, to_stage, changed_by) values (new.id, old.stage, new.stage, auth.uid());
    perform public.enqueue_notification(new.id, case when new.stage = 'offer_received' then 'offer_received' else 'stage_change' end,
      jsonb_build_object('stage', new.stage));
  end if;
  return new;
end $$;
create trigger requests_stage_change after update of stage on public.requests
  for each row execute function public.requests_stage_change();

create function public.requests_stage_dates() returns trigger
language plpgsql as $$
begin
  if new.stage is distinct from old.stage then
    if new.stage = 'applied' and new.applied_at is null then new.applied_at := now(); end if;
    if new.stage = 'offer_received' and new.offer_at is null then new.offer_at := now(); end if;
    if new.stage = 'arrived' and new.enrolled_at is null then new.enrolled_at := now(); end if;
  end if;
  return new;
end $$;
create trigger requests_stage_dates before update of stage on public.requests
  for each row execute function public.requests_stage_dates();

-- ---------------------------------------------------------------------------
-- Payments. Created and completed by the pay / payment-webhook Edge
-- Functions only (service role). Card details are never stored.
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id),
  amount integer not null check (amount > 0),
  currency text not null default 'TZS',
  method text not null check (method in ('mpesa', 'mixx', 'airtel', 'halopesa', 'card')),
  msisdn text,
  provider text not null,
  provider_ref text,
  status text not null default 'pending' check (status in ('pending', 'success', 'failed', 'refunded')),
  failure_reason text,
  receipt_number text unique,
  alerted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.payments (request_id);
create unique index payments_one_success on public.payments (request_id) where status = 'success';
alter table public.payments enable row level security;
create policy payments_select on public.payments for select to authenticated
  using (public.owns_request(request_id) or public.has_role('admin', 'dri', 'finance') or public.is_request_staff(request_id));

-- What still blocks payment, checked again in the database (rules 7 and 8).
-- The full checklist is in @tusome/pathways-core (missingItems); these are the
-- checks that must never be bypassed.
create function public.payment_blockers(rid uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare r public.requests; p public.request_personal; out text[] := '{}';
begin
  select * into r from public.requests where id = rid;
  if r.id is null then return array['no_request']; end if;
  if r.file_number is not null then out := array_append(out, 'already_open'); end if;
  if cardinality(r.chosen_programme_ids) = 0 then out := array_append(out, 'programme_choice'); end if;
  select * into p from public.request_personal where request_id = rid;
  if p.request_id is null or p.date_of_birth is null then out := array_append(out, 'date_of_birth'); end if;
  if not public.has_consent(rid, 'share_universities') then out := array_append(out, 'share_consent'); end if;
  if not public.has_consent(rid, 'fee_terms') then out := array_append(out, 'fee_terms'); end if;
  if not public.has_consent(rid, 'no_guarantee') then out := array_append(out, 'no_guarantee'); end if;
  if p.date_of_birth is null or p.date_of_birth > (current_date - interval '18 years') then
    if p.guardian is null or coalesce(p.guardian ->> 'name', '') = '' or coalesce(p.guardian ->> 'phone', '') = '' then
      out := array_append(out, 'guardian_details');
    end if;
    if not public.has_consent(rid, 'guardian') then out := array_append(out, 'guardian_consent'); end if;
  end if;
  return out;
end $$;

create function public.payments_insert_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare b text[];
begin
  b := public.payment_blockers(new.request_id);
  if cardinality(b) > 0 then raise exception 'Payment blocked: %', array_to_string(b, ', '); end if;
  return new;
end $$;
create trigger payments_insert_guard before insert on public.payments
  for each row execute function public.payments_insert_guard();

-- Sequences per year for file numbers (SA-YYYY-NNN) and receipts.
create table public.counters (
  name text not null,
  year integer not null,
  last integer not null default 0,
  primary key (name, year)
);
alter table public.counters enable row level security;

create function public.next_number(n text, y integer) returns integer
language sql security definer set search_path = public as $$
  insert into public.counters (name, year, last) values (n, y, 1)
  on conflict (name, year) do update set last = public.counters.last + 1
  returning last
$$;
revoke execute on function public.next_number(text, integer) from public;

-- Called by the payment Edge Functions (service role) with the provider's
-- final status. Idempotent: a repeated callback changes nothing.
create function public.complete_payment(pid uuid, new_status text, ref text default null, reason text default null) returns public.payments
language plpgsql security definer set search_path = public as $$
declare p public.payments; y integer := extract(year from now())::int; fnum text; months integer;
begin
  select * into p from public.payments where id = pid for update;
  if p.id is null then raise exception 'Unknown payment'; end if;
  if p.status <> 'pending' then return p; end if;
  if new_status not in ('success', 'failed') then raise exception 'Bad status'; end if;
  if new_status = 'failed' then
    update public.payments set status = 'failed', provider_ref = coalesce(ref, provider_ref), failure_reason = reason, updated_at = now()
      where id = pid returning * into p;
    return p;
  end if;
  fnum := 'SA-' || y || '-' || lpad(public.next_number('file', y)::text, 3, '0');
  months := nullif((select value ->> 'validity_months' from public.settings where key = 'fee'), '')::int;
  update public.payments set status = 'success', provider_ref = coalesce(ref, provider_ref), updated_at = now(),
    receipt_number = 'TSR-' || y || '-' || lpad(public.next_number('receipt', y)::text, 5, '0')
    where id = pid returning * into p;
  update public.requests set file_number = fnum, paid_at = now(),
    stage = case when stage in ('enquiry', 'pathway_assessment', 'shortlist') then 'file_opened'::public.stage else stage end,
    file_valid_until = case when months is null then null else (current_date + make_interval(months => months))::date end
    where id = p.request_id;
  insert into public.staff_alerts (kind, request_id, message) values ('new_paid_file', p.request_id, 'New paid file ' || fnum);
  perform public.enqueue_notification(p.request_id, 'payment_receipt', jsonb_build_object('receipt', p.receipt_number, 'amount', p.amount));
  return p;
end $$;
revoke execute on function public.complete_payment(uuid, text, text, text) from public;

-- Run every 10 minutes (pg_cron): alert staff about payments pending > 30 minutes.
create function public.alert_stale_payments() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  with stale as (
    update public.payments set alerted_at = now()
    where status = 'pending' and alerted_at is null and created_at < now() - interval '30 minutes'
    returning request_id, id
  )
  insert into public.staff_alerts (kind, request_id, message)
  select 'payment_pending', request_id, 'Payment pending for more than 30 minutes (payment ' || id || ')' from stale;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.alert_stale_payments() from public;

-- Refunds are recorded by Finance/Admin after the provider confirms them.
create function public.record_refund(pid uuid, note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_role('admin', 'finance') then raise exception 'Not allowed'; end if;
  update public.payments set status = 'refunded', failure_reason = note, updated_at = now() where id = pid and status = 'success';
  if not found then raise exception 'Only a successful payment can be refunded'; end if;
end $$;

-- Finance view: payments with the file number only, no personal data.
create view public.payments_finance with (security_invoker = true) as
  select p.id, r.file_number, r.ref, p.amount, p.currency, p.method, p.provider, p.provider_ref,
         p.status, p.receipt_number, p.created_at, p.updated_at
  from public.payments p join public.requests r on r.id = p.request_id;
-- Finance cannot read requests directly; give the view its own read path.
create function public.finance_payments() returns setof public.payments_finance
language sql stable security definer set search_path = public as $$
  select p.id, r.file_number, r.ref, p.amount, p.currency, p.method, p.provider, p.provider_ref,
         p.status, p.receipt_number, p.created_at, p.updated_at
  from public.payments p join public.requests r on r.id = p.request_id
  where public.has_role('admin', 'dri', 'finance')
  order by p.created_at desc
$$;

-- ---------------------------------------------------------------------------
-- Staff audit log
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  table_name text not null,
  row_id text,
  at timestamptz not null default now()
);
alter table public.audit_log enable row level security;
create policy audit_read on public.audit_log for select to authenticated using (public.has_role('admin', 'dri'));

create function public.audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_staff() then
    insert into public.audit_log (actor, action, table_name, row_id)
    values (auth.uid(), lower(tg_op), tg_table_name,
            coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id', to_jsonb(new) ->> 'key', to_jsonb(new) ->> 'request_id'));
  end if;
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['requests', 'request_personal', 'universities', 'programmes', 'professions', 'settings',
                           'content', 'staff', 'notes', 'followups', 'documents', 'staff_alerts', 'programme_change_requests'] loop
    execute format('create trigger audit_%s after insert or update or delete on public.%I for each row execute function public.audit()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Student data rights and retention
-- ---------------------------------------------------------------------------
-- Everything stored about the caller's own requests, for download.
create function public.my_data() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'requests', coalesce((select jsonb_agg(to_jsonb(r) - 'assigned_counsellor' - 'counsellor_override') from public.requests r where r.user_id = auth.uid()), '[]'),
    'personal', coalesce((select jsonb_agg(to_jsonb(p)) from public.request_personal p join public.requests r on r.id = p.request_id where r.user_id = auth.uid()), '[]'),
    'consents', coalesce((select jsonb_agg(to_jsonb(c)) from public.consents c join public.requests r on r.id = c.request_id where r.user_id = auth.uid()), '[]'),
    'documents', coalesce((select jsonb_agg(jsonb_build_object('doc_type', d.doc_type, 'status', d.status, 'created_at', d.created_at)) from public.documents d join public.requests r on r.id = d.request_id where r.user_id = auth.uid()), '[]'),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'status', p.status, 'receipt_number', p.receipt_number, 'created_at', p.created_at)) from public.payments p join public.requests r on r.id = p.request_id where r.user_id = auth.uid()), '[]'),
    'messages', coalesce((select jsonb_agg(to_jsonb(m)) from public.messages m join public.requests r on r.id = m.request_id where r.user_id = auth.uid()), '[]')
  )
$$;

-- A deletion request is reviewed by staff, because paid files and payment
-- records may have to be kept for tax and accounting periods [VERIFY].
create function public.request_deletion(rid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.owns_request(rid) then raise exception 'Not allowed'; end if;
  insert into public.staff_alerts (kind, request_id, message) values ('deletion_request', rid, 'Student asked for their data to be deleted.');
end $$;

-- Retention (run monthly by pg_cron): delete unpaid requests with no activity
-- for the configured months (settings 'retention'.abandoned_months).
create function public.purge_abandoned() returns integer
language plpgsql security definer set search_path = public as $$
declare months integer; n integer;
begin
  months := coalesce((select (value ->> 'abandoned_months')::int from public.settings where key = 'retention'), 12);
  delete from public.requests r
  where r.file_number is null and r.updated_at < now() - make_interval(months => months)
    and not exists (select 1 from public.payments p where p.request_id = r.id);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.purge_abandoned() from public;

-- ---------------------------------------------------------------------------
-- Analytics (Section 7): anonymised rows for @tusome/pathways-core analytics.
-- Student ID = file number, or the request reference before payment.
-- No names, phones, emails or passport numbers.
-- ---------------------------------------------------------------------------
create function public.analytics_rows() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'studentId', coalesce(r.file_number, r.ref),
    'steps', jsonb_strip_nulls(jsonb_build_object(
      'started', r.created_at, 'screening_completed', r.screening_completed_at, 'results_viewed', r.results_viewed_at,
      'option_chosen', r.option_chosen_at, 'info_completed', r.info_completed_at, 'paid', r.paid_at,
      'applied', r.applied_at, 'offer', r.offer_at, 'enrolled', r.enrolled_at)),
    'profession', coalesce((select name_en from public.professions pr where pr.id = r.profession_id), r.profession_text),
    'fields', to_jsonb(r.fields),
    'level', coalesce(r.answers ->> 'studyLevel', ''),
    'destinations', coalesce(r.answers -> 'destinations', '[]'),
    'openToAdvice', coalesce((r.answers ->> 'openToAdvice')::boolean, false),
    'budgetBandId', coalesce(r.answers ->> 'budgetBandId', ''),
    'region', coalesce(r.demographics ->> 'region', ''),
    'leadSource', r.lead_source,
    'counsellorId', r.assigned_counsellor,
    'intake', r.answers ->> 'startPref',
    'noMatch', r.no_match,
    'budgetGap', r.budget_gap,
    'chosenRank', case when r.chosen_rank = 'tz' then to_jsonb('tz'::text) when r.chosen_rank is null then 'null'::jsonb else to_jsonb(r.chosen_rank::int) end,
    'counsellorOverride', r.counsellor_override,
    'payments', coalesce((select jsonb_agg(jsonb_build_object('amount', p.amount, 'status', p.status, 'at', p.created_at)) from public.payments p where p.request_id = r.id), '[]'),
    'register', jsonb_build_object(
      'pathwayAssessmentDate', r.screening_completed_at::date,
      'shortlistedUniversities', coalesce((select jsonb_agg(distinct u.name) from public.programmes pg join public.universities u on u.id = pg.university_id where pg.id = any (r.chosen_programme_ids)), '[]'),
      'applicationDate', r.applied_at::date,
      'offers', coalesce((select jsonb_agg(u.name) from public.followups f join public.universities u on u.id = f.university_id where f.request_id = r.id and f.kind = 'offer_received'), '[]'),
      'acceptedUniversity', (select u.name from public.followups f join public.universities u on u.id = f.university_id where f.request_id = r.id and f.kind = 'accepted' order by f.event_date desc limit 1),
      'visaStatus', (select f.description from public.followups f where f.request_id = r.id and f.kind = 'visa_update' order by f.event_date desc, f.created_at desc limit 1),
      'consentOnFile', public.has_consent(r.id, 'store'))
  )), '[]')
  from public.requests r
  where not r.is_demo and (public.has_role('admin', 'dri', 'finance')
    or (public.has_role('counsellor') and r.assigned_counsellor = auth.uid()))
$$;

-- ---------------------------------------------------------------------------
-- Grants. RLS decides rows; these decide which roles reach the tables at all.
-- ---------------------------------------------------------------------------
grant select on public.professions, public.content, public.settings to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on public.match_runs, public.payments, public.counters, public.stage_history,
  public.document_access_log, public.notifications, public.audit_log, public.content_history from authenticated;
grant all on all tables in schema public to service_role;
grant usage on all sequences in schema public to authenticated, service_role;
