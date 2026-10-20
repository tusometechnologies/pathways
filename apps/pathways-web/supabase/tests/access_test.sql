-- Access-rule and business-rule checks for Study Abroad Pathways. Run after
-- stub_auth.sql and the migrations. Raises an exception on the first failure.
-- All people and institutions below are fictional.

create function pg_temp.expect(ok boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'FAILED: %', msg; end if;
  raise notice 'ok: %', msg;
end $$;

-- Act as a user. aal2 = passed 2-factor authentication.
create function pg_temp.act(uid text, aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid, ''), false);
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'aal', aal)::text, false);
  execute 'set role authenticated';
end $$;
create function pg_temp.reset() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claim.sub', '', false);
  perform set_config('request.jwt.claims', '', false);
end $$;
-- True when the statement raises an error.
create function pg_temp.fails(stmt text) returns boolean language plpgsql as $$
begin
  execute stmt;
  return false;
exception when others then
  return true;
end $$;

insert into auth.users (id) values
  ('00000000-0000-0000-0000-0000000000a1'), -- student 1 (adult)
  ('00000000-0000-0000-0000-0000000000a2'), -- student 2 (minor)
  ('00000000-0000-0000-0000-0000000000ad'), -- admin
  ('00000000-0000-0000-0000-0000000000c1'), -- counsellor 1
  ('00000000-0000-0000-0000-0000000000c2'), -- counsellor 2
  ('00000000-0000-0000-0000-0000000000f1'); -- finance
insert into public.staff (user_id, role, full_name) values
  ('00000000-0000-0000-0000-0000000000ad', 'admin', 'Test Admin'),
  ('00000000-0000-0000-0000-0000000000c1', 'counsellor', 'Test Counsellor 1'),
  ('00000000-0000-0000-0000-0000000000c2', 'counsellor', 'Test Counsellor 2'),
  ('00000000-0000-0000-0000-0000000000f1', 'finance', 'Test Finance');

-- ---------------------------------------------------------------- rule 1
select pg_temp.expect(not exists (
  select 1 from information_schema.columns where table_schema = 'public' and column_name ilike '%commission%'),
  'rule 1: no commission column in any table or view');

-- ---------------------------------------------------------------- catalogue
select pg_temp.act('00000000-0000-0000-0000-0000000000ad', 'aal2');
insert into public.universities (id, name, country, approved_partner, recognition_status, recognition_checked_on, welfare_rating, international_office_contact)
values ('10000000-0000-0000-0000-000000000001', 'DEMO University A', 'IN', true, 'recognised', '2026-09-01', 4, 'intl@example.test'),
       ('10000000-0000-0000-0000-000000000002', 'DEMO University B', 'PL', false, 'pending', null, 3, '');
insert into public.programmes (id, university_id, name, field, level, duration_years, intake_months, tuition_per_year, currency, fee_source_url, fee_last_checked, fee_verified)
values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'DEMO BSc Nursing', 'nursing', 'bachelor', 4, '{7}', 2000, 'USD', 'https://example.test/fees', '2026-09-15', true),
       ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'DEMO BSc Unverified', 'nursing', 'bachelor', 4, '{7}', 1000, 'USD', null, null, false),
       ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'DEMO BSc Not partner', 'nursing', 'bachelor', 4, '{7}', 1000, 'USD', 'https://example.test', '2026-09-15', true);
select pg_temp.expect(pg_temp.fails($$insert into public.programmes (university_id, name, field, level, duration_years, intake_months, tuition_per_year, currency, fee_verified)
  values ('10000000-0000-0000-0000-000000000001', 'X', 'nursing', 'bachelor', 4, '{7}', 1, 'USD', true)$$),
  'rule 3: fee_verified needs a fee source and a check date');
select pg_temp.expect(pg_temp.fails($$insert into public.universities (name, country, recognition_status) values ('X', 'IN', 'recognised')$$),
  'recognised needs a check date');
select pg_temp.expect((select count(*) from public.audit_log where table_name = 'programmes') = 3, 'staff catalogue changes are audited');
select pg_temp.reset();

select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect((select array_agg(name) from public.listed_programmes) = array['DEMO BSc Nursing'],
  'rule 3: students see only approved, fee-verified programmes');
select pg_temp.expect((select count(*) from public.programmes) = 0, 'students cannot read the full programme table');
select pg_temp.expect((select count(*) from public.universities) = 0, 'students cannot read university contacts or welfare notes');
select pg_temp.expect(pg_temp.fails($$insert into public.professions (id, name_en, name_sw) values ('x', 'X', 'X')$$),
  'students cannot change the profession list');
select pg_temp.reset();

select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select pg_temp.expect(pg_temp.fails($$update public.programmes set fee_verified = false where true$$) or
  (select count(*) from public.programmes where not fee_verified) = 1, 'counsellors cannot edit the catalogue');
select pg_temp.reset();
select pg_temp.expect((select count(*) from public.programmes where not fee_verified) = 1, 'catalogue unchanged by counsellor');

set role anon;
select pg_temp.expect((select count(*) from public.listed_programmes) = 1, 'anonymous visitors can browse listed programmes');
select pg_temp.expect(pg_temp.fails('select * from public.programmes'), 'anonymous visitors cannot read the programme table');
select pg_temp.expect((select count(*) from public.content where key = 'disclosure') = 2, 'disclosure text is public in EN and SW');
reset role;

-- ---------------------------------------------------------------- requests
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
insert into public.requests (id, profession_text, fields, stage, file_number, assigned_counsellor, contact_phone)
values ('30000000-0000-0000-0000-000000000001', 'Nurse', '{nursing}', 'visa', 'SA-2026-999', '00000000-0000-0000-0000-0000000000a1', '+255712000001');
select pg_temp.expect((select stage = 'enquiry' and file_number is null and assigned_counsellor is null from public.requests
  where id = '30000000-0000-0000-0000-000000000001'), 'a student cannot set stage, file number or counsellor when creating a request');
select pg_temp.expect(pg_temp.fails($$update public.requests set stage = 'applied' where id = '30000000-0000-0000-0000-000000000001'$$),
  'a student cannot change their stage');
update public.requests set chosen_programme_ids = '{20000000-0000-0000-0000-000000000001}', chosen_rank = '1'
  where id = '30000000-0000-0000-0000-000000000001';
insert into public.request_personal (request_id, full_name, date_of_birth, passport_number)
  values ('30000000-0000-0000-0000-000000000001', 'Test Student One', '2004-05-01', 'TEST0001');
select pg_temp.reset();

select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
insert into public.requests (id, profession_text, fields, chosen_programme_ids)
values ('30000000-0000-0000-0000-000000000002', 'Nurse', '{nursing}', '{20000000-0000-0000-0000-000000000001}');
insert into public.request_personal (request_id, full_name, date_of_birth) values
  ('30000000-0000-0000-0000-000000000002', 'Test Student Two', (current_date - interval '16 years')::date);
select pg_temp.expect((select count(*) from public.requests) = 1, 'a student sees only their own request');
select pg_temp.expect((select count(*) from public.request_personal) = 1, 'a student sees only their own personal details');
select pg_temp.expect((select minor from public.requests) = true, 'rule 8: a date of birth under 18 marks the request as a minor');
select pg_temp.expect(pg_temp.fails($$insert into public.consents (request_id, kind) values ('30000000-0000-0000-0000-000000000001', 'store')$$),
  'a student cannot add consents to another student''s request');
select pg_temp.reset();
select pg_temp.expect((select count(*) from public.staff_alerts where kind = 'under_18') = 1, 'staff are alerted about an under-18 applicant');

-- Staff access: Admin needs 2-factor; counsellors see only assigned files.
select pg_temp.act('00000000-0000-0000-0000-0000000000ad', 'aal1');
select pg_temp.expect((select count(*) from public.requests) = 0, 'staff without 2-factor see no student files');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000ad', 'aal2');
select pg_temp.expect((select count(*) from public.requests) = 2, 'Admin with 2-factor sees all files');
update public.requests set assigned_counsellor = '00000000-0000-0000-0000-0000000000c1' where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.reset();

select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select pg_temp.expect((select count(*) from public.requests) = 1, 'a counsellor sees only assigned files');
select pg_temp.expect((select passport_number from public.request_personal) = 'TEST0001', 'the assigned counsellor sees the passport number');
select pg_temp.expect(pg_temp.fails($$update public.requests set assigned_counsellor = '00000000-0000-0000-0000-0000000000c1' where id = '30000000-0000-0000-0000-000000000002'$$)
  or (select assigned_counsellor from public.requests where id = '30000000-0000-0000-0000-000000000002') is null,
  'a counsellor cannot assign themselves an unassigned file');
insert into public.notes (request_id, body) values ('30000000-0000-0000-0000-000000000001', 'Called the student.');
update public.requests set stage = 'pathway_assessment' where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.reset();
select pg_temp.expect((select count(*) from public.stage_history where request_id = '30000000-0000-0000-0000-000000000001') = 1, 'stage changes are recorded');

select pg_temp.act('00000000-0000-0000-0000-0000000000c2', 'aal2');
select pg_temp.expect((select count(*) from public.requests) = 0 and (select count(*) from public.request_personal) = 0,
  'an unassigned counsellor sees no files or passport numbers');
select pg_temp.reset();

select pg_temp.act('00000000-0000-0000-0000-0000000000f1', 'aal2');
select pg_temp.expect((select count(*) from public.requests) = 0 and (select count(*) from public.request_personal) = 0,
  'Finance cannot read student files or personal data');
select pg_temp.reset();

select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect((select count(*) from public.notes) = 0, 'students cannot read staff notes');
select pg_temp.reset();

-- ---------------------------------------------------------------- payment
-- The adult has no consents yet: blocked.
select pg_temp.expect(pg_temp.fails($$insert into public.payments (request_id, amount, method, provider) values ('30000000-0000-0000-0000-000000000001', 50000, 'mpesa', 'sandbox')$$),
  'payment is blocked until the share, fee-terms and no-guarantee consents are given');
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
insert into public.consents (request_id, kind, content_key, content_version) values
  ('30000000-0000-0000-0000-000000000001', 'store', 'privacy', 1),
  ('30000000-0000-0000-0000-000000000001', 'share_universities', null, null),
  ('30000000-0000-0000-0000-000000000001', 'no_guarantee', null, null),
  ('30000000-0000-0000-0000-000000000001', 'fee_terms', 'fee_terms', 1);
select pg_temp.expect(pg_temp.fails($$insert into public.payments (request_id, amount, method, provider) values ('30000000-0000-0000-0000-000000000001', 50000, 'mpesa', 'sandbox')$$),
  'students cannot create payment records themselves');
update public.consents set granted = false where request_id = '30000000-0000-0000-0000-000000000001';
select pg_temp.reset();
select pg_temp.expect((select bool_and(granted) from public.consents where request_id = '30000000-0000-0000-0000-000000000001'), 'consents cannot be edited');
select pg_temp.expect(public.payment_blockers('30000000-0000-0000-0000-000000000001') = '{}', 'adult with consents has no payment blockers');

-- The minor: blocked without guardian details and consent (rule 8).
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
insert into public.consents (request_id, kind) values
  ('30000000-0000-0000-0000-000000000002', 'share_universities'), ('30000000-0000-0000-0000-000000000002', 'no_guarantee'),
  ('30000000-0000-0000-0000-000000000002', 'fee_terms');
select pg_temp.reset();
select pg_temp.expect(public.payment_blockers('30000000-0000-0000-0000-000000000002') = '{guardian_details,guardian_consent}',
  'rule 8: a minor needs guardian details and consent');
select pg_temp.expect(pg_temp.fails($$insert into public.payments (request_id, amount, method, provider) values ('30000000-0000-0000-0000-000000000002', 50000, 'mpesa', 'sandbox')$$),
  'rule 8: payment for a minor without guardian consent is refused');
update public.request_personal set guardian = '{"name": "Test Parent", "relationship": "Mother", "phone": "+255712000009"}'
  where request_id = '30000000-0000-0000-0000-000000000002';
insert into public.consents (request_id, kind, given_by_name, given_by_relationship, created_by) values
  ('30000000-0000-0000-0000-000000000002', 'guardian', 'Test Parent', 'Mother', '00000000-0000-0000-0000-0000000000a2');
select pg_temp.expect(public.payment_blockers('30000000-0000-0000-0000-000000000002') = '{}', 'rule 8: guardian details and consent unblock payment');

-- Payment as the Edge Function would make it (service role).
set role service_role;
insert into public.payments (id, request_id, amount, method, provider, msisdn) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 50000, 'mpesa', 'sandbox', '+255712000001'),
  ('40000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000001', 50000, 'airtel', 'sandbox', '+255682000001');
reset role;
select public.complete_payment('40000000-0000-0000-0000-000000000002', 'failed', 'REF-F', 'Insufficient balance');
select public.complete_payment('40000000-0000-0000-0000-000000000001', 'success', 'REF-1');
select public.complete_payment('40000000-0000-0000-0000-000000000001', 'success', 'REF-1');
select pg_temp.expect((select file_number from public.requests where id = '30000000-0000-0000-0000-000000000001') = 'SA-' || extract(year from now())::int || '-001',
  'a successful payment opens the file as SA-YYYY-001');
select pg_temp.expect((select stage from public.requests where id = '30000000-0000-0000-0000-000000000001') = 'file_opened', 'stage moves to file opened');
select pg_temp.expect((select receipt_number from public.payments where id = '40000000-0000-0000-0000-000000000001') like 'TSR-%', 'a receipt number is issued');
select pg_temp.expect((select count(*) from public.counters where name = 'file') = 1 and (select last from public.counters where name = 'file') = 1,
  'a repeated provider callback does not open a second file');
select pg_temp.expect((select status from public.payments where id = '40000000-0000-0000-0000-000000000002') = 'failed', 'failed payments are recorded');
select pg_temp.expect((select count(*) from public.notifications where template = 'payment_receipt') = 1, 'the receipt is queued as a notification');
select pg_temp.expect((select count(*) from public.staff_alerts where kind = 'new_paid_file') = 1, 'staff are alerted about a new paid file');
select pg_temp.expect(pg_temp.fails($$insert into public.payments (request_id, amount, method, provider) values ('30000000-0000-0000-0000-000000000001', 50000, 'mpesa', 'sandbox')$$),
  'an open file cannot be paid for twice');

select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect(pg_temp.fails($$update public.requests set chosen_programme_ids = '{}' where id = '30000000-0000-0000-0000-000000000001'$$),
  'after the file is opened, programme changes need a counsellor');
insert into public.programme_change_requests (request_id, programme_ids) values ('30000000-0000-0000-0000-000000000001', '{20000000-0000-0000-0000-000000000003}');
select pg_temp.expect((select count(*) from public.payments) = 2, 'a student sees their own payments');
insert into public.messages (request_id, body) values ('30000000-0000-0000-0000-000000000001', 'I feel unsafe where I am staying');
select pg_temp.reset();
select pg_temp.expect((select count(*) from public.staff_alerts where kind = 'welfare_keyword') = 1, 'welfare keywords alert the DRI');

select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select public.decide_programme_change((select id from public.programme_change_requests limit 1), true);
select pg_temp.reset();
select pg_temp.expect((select chosen_programme_ids = '{20000000-0000-0000-0000-000000000003}' and counsellor_override from public.requests
  where id = '30000000-0000-0000-0000-000000000001'), 'an approved change updates the programmes and is counted as an override');

select pg_temp.act('00000000-0000-0000-0000-0000000000f1', 'aal2');
select pg_temp.expect((select count(*) from public.finance_payments()) = 2, 'Finance sees all payments with file numbers');
select pg_temp.expect((select count(*) from public.payments) = 2, 'Finance can read payment records');
select pg_temp.expect(pg_temp.fails($$select public.complete_payment('40000000-0000-0000-0000-000000000002', 'success')$$),
  'only the payment service can complete a payment');
select public.record_refund('40000000-0000-0000-0000-000000000001', 'Test refund');
select pg_temp.reset();

select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect((select count(*) from public.finance_payments()) = 0, 'students cannot use the finance view');
select pg_temp.expect(public.my_data() -> 'personal' -> 0 ->> 'full_name' = 'Test Student One', 'students can download their own data');
select pg_temp.reset();

-- ---------------------------------------------------------------- analytics
select pg_temp.act('00000000-0000-0000-0000-0000000000ad', 'aal2');
select pg_temp.expect(jsonb_array_length(public.analytics_rows()) = 2, 'Admin gets analytics rows for all files');
select pg_temp.expect(public.analytics_rows()::text !~* '(Test Student|TEST0001|\+2557)', 'analytics rows contain no names, passport numbers or phones');
update public.content set body = body || ' ' where key = 'fee_terms' and lang = 'en';
select pg_temp.expect((select version from public.content where key = 'fee_terms' and lang = 'en') = 2, 'editing content bumps its version');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect(jsonb_array_length(public.analytics_rows()) = 0, 'students get no analytics');
select pg_temp.reset();

-- ---------------------------------------------------------------- notifications
select pg_temp.expect((select count(*) from public.notifications where template = 'save_progress' and request_id = '30000000-0000-0000-0000-000000000001') = 1,
  'a new request with a phone queues the save-progress link');
update public.requests set screening_completed_at = now() where id = '30000000-0000-0000-0000-000000000001';
update public.requests set screening_completed_at = now() where id = '30000000-0000-0000-0000-000000000001';
select pg_temp.expect((select count(*) from public.notifications where template = 'results_summary') = 1, 'the results summary is queued once');
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect(pg_temp.fails($$select public.notify_missing_documents('30000000-0000-0000-0000-000000000001')$$), 'students cannot send staff reminders');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select public.notify_missing_documents('30000000-0000-0000-0000-000000000001');
select pg_temp.reset();
select pg_temp.expect((select count(*) from public.notifications where template = 'document_missing') = 1, 'the assigned counsellor can send a missing-document reminder');
insert into public.consultation_slots (id, counsellor_id, starts_at, ends_at, mode) values
  ('50000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c1', now() + interval '24 hours', now() + interval '25 hours', 'online');
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select public.book_consultation('30000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001');
select pg_temp.expect(pg_temp.fails($$select public.book_consultation('30000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001')$$),
  'a time cannot be booked twice');
select pg_temp.expect((select count(*) from public.open_slots) = 0, 'booked times disappear from the open list');
select pg_temp.reset();
select pg_temp.expect(public.queue_consultation_reminders() = 1 and public.queue_consultation_reminders() = 0, 'one reminder per consultation, about a day before');

-- ---------------------------------------------------------------- staff management
select pg_temp.act('00000000-0000-0000-0000-0000000000ad', 'aal2');
select pg_temp.expect((select count(*) from public.staff_overview()) = 4, 'Admin sees all staff in the overview');
select pg_temp.expect((select open_files from public.staff_overview() where user_id = '00000000-0000-0000-0000-0000000000c1') = 1,
  'the overview counts open files assigned to each counsellor');
select pg_temp.expect(pg_temp.fails($$update public.staff set role = 'dri' where user_id = '00000000-0000-0000-0000-0000000000ad'$$),
  'the last active Admin cannot be demoted');
select pg_temp.expect(pg_temp.fails($$update public.staff set active = false where user_id = '00000000-0000-0000-0000-0000000000ad'$$),
  'the last active Admin cannot be deactivated');
update public.staff set role = 'counsellor' where user_id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.expect((select role from public.staff where user_id = '00000000-0000-0000-0000-0000000000f1') = 'counsellor', 'Admin can change a role');
update public.staff set role = 'finance' where user_id = '00000000-0000-0000-0000-0000000000f1';
update public.staff set active = false where user_id = '00000000-0000-0000-0000-0000000000c2';
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000c2', 'aal2');
select pg_temp.expect(not public.is_staff(), 'a deactivated staff member loses access at once');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select pg_temp.expect((select count(*) from public.staff_overview()) = 0, 'only Admins get the staff overview');
select pg_temp.expect(pg_temp.fails($$update public.staff set role = 'admin' where user_id = '00000000-0000-0000-0000-0000000000c1'$$)
  or (select role from public.staff where user_id = '00000000-0000-0000-0000-0000000000c1') = 'counsellor',
  'a counsellor cannot make themselves Admin');
select pg_temp.reset();

-- ---------------------------------------------------------------- callbacks and public pages
set role anon;
insert into public.callback_requests (name, phone, preferred_time, consent) values ('Test Parent', '+255712000077', 'Evening', true);
select pg_temp.expect(pg_temp.fails($$insert into public.callback_requests (name, phone, consent) values ('X Y', '+255712000078', false)$$),
  'a callback needs consent');
select pg_temp.expect(pg_temp.fails($$insert into public.callback_requests (name, phone, consent, status) values ('X Y', '+255712000078', true, 'closed')$$),
  'the public cannot set a callback status');
select pg_temp.expect(pg_temp.fails('select * from public.callback_requests'), 'the public cannot read callback requests');
insert into public.callback_requests (name, phone, consent) values ('Test Parent', '+255712000077', true), ('Test Parent', '+255712000077', true);
select pg_temp.expect(pg_temp.fails($$insert into public.callback_requests (name, phone, consent) values ('Test Parent', '+255712000077', true)$$),
  'at most 3 callback requests per number per day');
select pg_temp.expect((select count(*) from public.content where key like 'dest.%.guide') = 12, 'destination guides exist in EN and SW');
reset role;
select pg_temp.expect((select count(*) from public.staff_alerts where kind = 'callback') = 3, 'each callback request alerts staff');
select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select pg_temp.expect((select count(*) from public.callback_requests) = 3, 'counsellors see callback requests');
update public.callback_requests set status = 'contacted' where phone = '+255712000077';
select pg_temp.expect((select bool_and(handled_by = '00000000-0000-0000-0000-0000000000c1') from public.callback_requests), 'the handler is recorded');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000f1', 'aal2');
select pg_temp.expect((select count(*) from public.callback_requests) = 0, 'Finance does not see callback requests');
select pg_temp.reset();

-- ---------------------------------------------------------------- scholarships
select pg_temp.act('00000000-0000-0000-0000-0000000000ad', 'aal2');
insert into public.scholarships (name, country, levels, coverage, source_url, last_checked, verified, deadline) values
  ('DEMO Open Award', 'IN', '{bachelor}', 'full', 'https://example.test/s1', '2026-09-01', true, current_date + 60),
  ('DEMO Unverified Award', 'IN', '{bachelor}', 'full', null, null, false, null),
  ('DEMO Expired Award', 'PL', '{master}', 'tuition', 'https://example.test/s3', '2026-01-01', true, current_date - 1);
select pg_temp.expect(pg_temp.fails($$insert into public.scholarships (name, country, coverage, verified) values ('X', 'IN', 'full', true)$$),
  'a verified scholarship needs a source and a check date');
select pg_temp.reset();
set role anon;
select pg_temp.expect((select array_agg(name) from public.listed_scholarships) = array['DEMO Open Award'],
  'the public sees only verified scholarships whose deadline has not passed');
select pg_temp.expect(pg_temp.fails('select * from public.scholarships'), 'the public cannot read the scholarship table');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select pg_temp.expect(pg_temp.fails($$insert into public.scholarships (name, country, coverage) values ('X', 'IN', 'full')$$),
  'counsellors cannot edit scholarships');
select pg_temp.reset();

-- ---------------------------------------------------------------- free first consultation
insert into public.consultation_slots (id, counsellor_id, starts_at, ends_at, mode) values
  ('50000000-0000-0000-0000-000000000011', '00000000-0000-0000-0000-0000000000c1', now() + interval '3 days', now() + interval '3 days 30 minutes', 'online'),
  ('50000000-0000-0000-0000-000000000012', '00000000-0000-0000-0000-0000000000c1', now() + interval '4 days', now() + interval '4 days 30 minutes', 'in_person'),
  ('50000000-0000-0000-0000-000000000013', '00000000-0000-0000-0000-0000000000c1', now() + interval '1 hour', now() + interval '90 minutes', 'online');
set role anon;
select pg_temp.expect((select count(*) from public.free_slots where id::text like '50000000-0000-0000-0000-00000000001%') = 2,
  'the public sees free times at least 2 hours ahead');
select pg_temp.expect(not exists (select 1 from information_schema.columns where table_name = 'free_slots' and column_name = 'counsellor_id'),
  'free times do not reveal counsellors');
select public.book_intro('50000000-0000-0000-0000-000000000011', 'Test Parent', '+255712000088', 'Nursing', 'sw', true, 1);
select pg_temp.expect(pg_temp.fails($$select public.book_intro('50000000-0000-0000-0000-000000000012', 'Test Parent', '+255712000088', '', 'sw', true, 1)$$),
  'one free consultation per phone number');
select pg_temp.expect(pg_temp.fails($$select public.book_intro('50000000-0000-0000-0000-000000000011', 'Other Person', '+255712000089', '', 'sw', true, 1)$$),
  'a booked time cannot be booked again');
select pg_temp.expect(pg_temp.fails($$select public.book_intro('50000000-0000-0000-0000-000000000012', 'Other Person', '+255712000089', '', 'sw', false, 1)$$),
  'booking needs consent');
select pg_temp.expect(pg_temp.fails($$select public.book_intro('50000000-0000-0000-0000-000000000013', 'Other Person', '+255712000089', '', 'sw', true, 1)$$),
  'times less than 2 hours away cannot be booked');
select pg_temp.expect(pg_temp.fails('select * from public.intro_bookings'), 'the public cannot read bookings');
reset role;
select pg_temp.expect((select count(*) from public.open_slots where id = '50000000-0000-0000-0000-000000000011') = 0, 'a free booking takes the time off the open list');
select pg_temp.expect((select count(*) from public.staff_alerts where kind = 'intro_booked') = 1, 'staff are alerted about a free booking');
select pg_temp.expect((select count(*) from public.notifications where template = 'intro_booked') = 1, 'the booking confirmation is queued by SMS');
select pg_temp.act('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect(pg_temp.fails($$select public.book_consultation('30000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000011')$$),
  'a paid consultation cannot take a time held by a free booking');
select pg_temp.reset();
update public.settings set value = '{"enabled": false, "minutes": 30}' where key = 'free_consultation';
set role anon;
select pg_temp.expect((select count(*) from public.free_slots) = 0, 'switching free consultations off hides the times');
select pg_temp.expect(pg_temp.fails($$select public.book_intro('50000000-0000-0000-0000-000000000012', 'Other Person', '+255712000089', '', 'sw', true, 1)$$),
  'switching free consultations off stops bookings');
reset role;
update public.settings set value = '{"enabled": true, "minutes": 30}' where key = 'free_consultation';
select pg_temp.act('00000000-0000-0000-0000-0000000000c2', 'aal2');
select pg_temp.expect((select count(*) from public.intro_bookings) = 0, 'a deactivated counsellor does not see bookings');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
update public.intro_bookings set status = 'done', staff_note = 'Talked about nursing in India';
select pg_temp.expect((select status from public.intro_bookings) = 'done', 'counsellors record the outcome of a free consultation');
select pg_temp.reset();

-- ---------------------------------------------------------------- scholarship owners
-- Finance user f1 becomes a scholarship editor (as Hamis would, whatever his role).
update public.staff set scholarship_editor = true where user_id = '00000000-0000-0000-0000-0000000000f1';
select pg_temp.act('00000000-0000-0000-0000-0000000000f1', 'aal2');
insert into public.scholarships (name, country, coverage, source_url, last_checked, verified) values ('DEMO Editor Award', 'TZ', 'partial', 'https://example.test/e', current_date, true);
select pg_temp.expect((select count(*) from public.scholarships where name = 'DEMO Editor Award') = 1, 'a named scholarship editor can add scholarships whatever their role');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select pg_temp.expect(pg_temp.fails($$insert into public.scholarships (name, country, coverage) values ('X', 'IN', 'full')$$), 'other staff still cannot edit scholarships');
select pg_temp.reset();
update public.scholarships set last_checked = current_date - 40 where name = 'DEMO Open Award';
update public.scholarships set last_checked = current_date - 70 where name = 'DEMO Editor Award';
select pg_temp.expect(public.scholarship_recheck_alerts() = 2 and public.scholarship_recheck_alerts() = 0, 'one re-check alert per scholarship older than a month');
set role anon;
select pg_temp.expect((select array_agg(name) from public.listed_scholarships) = array['DEMO Open Award'], 'scholarships not re-checked for 62 days are hidden from the public');
reset role;
select pg_temp.act('00000000-0000-0000-0000-0000000000f1', 'aal2');
select pg_temp.expect((select count(*) from public.staff_alerts where kind = 'scholarship_recheck') = 2, 'the scholarship editor sees the re-check alerts');
update public.scholarships set last_checked = current_date where name = 'DEMO Editor Award';
select pg_temp.reset();
select pg_temp.expect((select count(*) from public.staff_alerts where kind = 'scholarship_recheck' and resolved_at is null) = 1, 're-checking a scholarship closes its alert');

-- ---------------------------------------------------------------- manual payments
-- The minor's request (2) is ready to pay; the payment row comes from the pay function (service role).
set role service_role;
insert into public.payments (id, request_id, amount, method, provider, provider_ref, msisdn) values
  ('40000000-0000-0000-0000-000000000005', '30000000-0000-0000-0000-000000000002', 50000, 'mpesa', 'manual', 'qk7abc123', '+255712000002');
reset role;
select pg_temp.expect(pg_temp.fails($$insert into public.payments (request_id, amount, method, provider, provider_ref) values ('30000000-0000-0000-0000-000000000002', 50000, 'mpesa', 'manual', 'QK7ABC123')$$),
  'a transaction reference cannot be used twice');
select pg_temp.expect((select count(*) from public.staff_alerts where kind = 'manual_payment') = 1, 'Finance is alerted to verify a manual payment');
select pg_temp.act('00000000-0000-0000-0000-0000000000c1', 'aal2');
select pg_temp.expect(pg_temp.fails($$select public.confirm_manual_payment('40000000-0000-0000-0000-000000000005')$$), 'counsellors cannot confirm payments');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000a2');
select pg_temp.expect(pg_temp.fails($$select public.confirm_manual_payment('40000000-0000-0000-0000-000000000005')$$), 'students cannot confirm their own payment');
select pg_temp.reset();
select pg_temp.act('00000000-0000-0000-0000-0000000000f1', 'aal2');
select pg_temp.expect((select count(*) from public.finance_payments() where provider = 'manual' and msisdn is not null) = 1, 'Finance sees the payer number to check the statement');
select pg_temp.expect(pg_temp.fails($$select public.reject_manual_payment('40000000-0000-0000-0000-000000000005', '')$$), 'rejecting needs a reason');
select public.confirm_manual_payment('40000000-0000-0000-0000-000000000005');
select pg_temp.reset();
select pg_temp.expect((select file_number like 'SA-%' from public.requests where id = '30000000-0000-0000-0000-000000000002'), 'confirming a manual payment opens the file');
select pg_temp.expect((select resolved_at is not null from public.staff_alerts where kind = 'manual_payment'), 'confirming closes the alert');

select 'all access checks passed' as result;
