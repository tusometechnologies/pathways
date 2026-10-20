-- Study Abroad Pathways: public pages (destination guides, programme
-- browsing, About and Services) and callback requests.
-- Programme facts on public pages come from listed_programmes only; the
-- texts below are editable in Staff → Content and contain no statistics.

-- ---------------------------------------------------------------------------
-- Callback requests ("Call me back") from anyone, without an account.
-- ---------------------------------------------------------------------------
create table public.callback_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  phone text not null check (phone ~ '^\+[0-9]{8,15}$'),
  preferred_time text not null default '' check (length(preferred_time) <= 60),
  topic text not null default '' check (length(topic) <= 500),
  lang text not null default 'sw' check (lang in ('en', 'sw')),
  -- Consent to be called (rule 7). Required.
  consent boolean not null check (consent),
  consent_version integer,
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  handled_by uuid references auth.users (id),
  staff_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.callback_requests (phone, created_at);
alter table public.callback_requests enable row level security;

create policy callbacks_insert on public.callback_requests for insert to anon, authenticated
  with check (status = 'new' and handled_by is null and staff_note = '');
create policy callbacks_staff_read on public.callback_requests for select to authenticated
  using (public.has_role('admin', 'dri', 'counsellor'));
create policy callbacks_staff_update on public.callback_requests for update to authenticated
  using (public.has_role('admin', 'dri', 'counsellor'));
grant insert on public.callback_requests to anon;
grant select, insert, update on public.callback_requests to authenticated;
grant all on public.callback_requests to service_role;

-- At most 3 requests per phone number per day; staff are alerted to each one.
create function public.callbacks_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.callback_requests where phone = new.phone and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'Too many requests for this number today. We will call you back.';
  end if;
  insert into public.staff_alerts (kind, request_id, message)
  values ('callback', null, 'Callback requested by ' || new.name || ' (' || new.phone || ')' ||
          case when new.preferred_time <> '' then ', ' || new.preferred_time else '' end);
  return new;
end $$;
create trigger callbacks_guard before insert on public.callback_requests
  for each row execute function public.callbacks_guard();

create function public.callbacks_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if new.status <> old.status and new.handled_by is null then new.handled_by := auth.uid(); end if;
  return new;
end $$;
create trigger callbacks_touch before update on public.callback_requests
  for each row execute function public.callbacks_touch();
create trigger audit_callback_requests after insert or update or delete on public.callback_requests
  for each row execute function public.audit();

alter table public.staff_alerts drop constraint staff_alerts_kind_check;
alter table public.staff_alerts add constraint staff_alerts_kind_check
  check (kind in ('new_paid_file', 'payment_pending', 'under_18', 'welfare_keyword', 'no_match', 'deletion_request', 'callback'));

-- ---------------------------------------------------------------------------
-- Editable texts for the new pages (EN/SW). Kiswahili to be reviewed (P-O6).
-- ---------------------------------------------------------------------------
insert into public.content (key, lang, body) values
  ('about', 'en', E'## Who we are\nTUSOME Study Abroad Pathways is a career guidance service of TUSOME Technologies, a Tanzanian education company based in Dar es Salaam. We help Tanzanian students choose a profession first, then find the programme that fits their results and their family''s budget — in Tanzania or abroad.\n\n## How we work\nEvery student gets advice based on their goals, academic results and what the family can afford. We show the full cost of study, not just tuition, and we show a programme in Tanzania whenever it fits as well. We only list programmes whose fees our staff have checked against an official source, and we show the date of that check.\n\n## Our mission\nTo give honest, practical study guidance that helps young Tanzanians reach the career they want, in the most affordable and realistic way.\n\n## Our values\nIntegrity, transparency, care for every student and family, and decisions based on evidence.\n\n## Our commitment to you\n- We act in your best interest, not ours.\n- We give you accurate, dated information and tell you when something still needs checking.\n- We explain every cost before you pay.\n- We never promise admission, a visa, a scholarship or a job.\n- We protect your personal information and share your documents only with the universities you choose.'),
  ('about', 'sw', E'## Sisi ni nani\nTUSOME Study Abroad Pathways ni huduma ya ushauri wa taaluma ya TUSOME Technologies, kampuni ya elimu ya Kitanzania iliyopo Dar es Salaam. Tunawasaidia wanafunzi wa Kitanzania kuchagua taaluma kwanza, kisha kupata programu inayoendana na matokeo yao na bajeti ya familia — Tanzania au nje ya nchi.\n\n## Tunavyofanya kazi\nKila mwanafunzi hupata ushauri kulingana na malengo yake, matokeo yake na uwezo wa familia. Tunaonyesha gharama kamili ya masomo, si karo pekee, na tunaonyesha programu ya Tanzania inapofaa vilevile. Tunaorodhesha programu ambazo ada zake zimehakikiwa na wafanyakazi wetu kutoka chanzo rasmi tu, na tunaonyesha tarehe ya uhakiki huo.\n\n## Dhamira yetu\nKutoa ushauri wa kweli na wa vitendo unaowasaidia vijana wa Kitanzania kufikia taaluma wanayoitaka, kwa njia nafuu na halisi zaidi.\n\n## Maadili yetu\nUadilifu, uwazi, kumjali kila mwanafunzi na familia, na maamuzi yanayotegemea ushahidi.\n\n## Ahadi yetu kwako\n- Tunafanya kwa maslahi yako, si yetu.\n- Tunakupa taarifa sahihi zenye tarehe na tunakuambia kitu kinapohitaji kuhakikiwa.\n- Tunaeleza kila gharama kabla hujalipa.\n- Hatuahidi udahili, viza, ufadhili wala ajira.\n- Tunalinda taarifa zako binafsi na tunashirikisha hati zako na vyuo ulivyochagua tu.'),
  ('services', 'en', E'## Career and pathway guidance\nWe start with the profession you want: which fields lead there, what registration it needs in Tanzania, and which levels of study fit your results.\n\n## Programme matching\nUp to three verified programmes that fit your results, budget, preferred countries and start date, with the reasons for each — plus a Tanzanian option when it fits as well.\n\n## Application support\nChecking your documents, preparing your personal statement, submitting applications to the universities you choose, and following up until a decision.\n\n## Offer and visa preparation\nReviewing offer letters with you, explaining deposits and deadlines, and helping you prepare visa documents. The embassy decides on the visa.\n\n## Pre-departure and arrival\nWhat to pack, budgeting, travel planning, and staying in touch after you arrive.\n\n## Consultations\nUnlimited consultations with a TUSOME counsellor while your file is open, online or in person, plus messages and WhatsApp follow-up.'),
  ('services', 'sw', E'## Ushauri wa taaluma na njia\nTunaanza na taaluma unayoitaka: fani zipi zinaelekea huko, usajili gani unahitajika Tanzania, na viwango vipi vya masomo vinaendana na matokeo yako.\n\n## Kukuchagulia programu\nHadi programu tatu zilizothibitishwa zinazoendana na matokeo, bajeti, nchi unazopendelea na muda wa kuanza, pamoja na sababu za kila moja — na chaguo la Tanzania linapofaa vilevile.\n\n## Msaada wa maombi\nKukagua hati zako, kuandaa maelezo binafsi, kutuma maombi kwa vyuo ulivyochagua na kufuatilia hadi uamuzi utolewe.\n\n## Barua ya udahili na viza\nKupitia barua za udahili pamoja nawe, kueleza amana na tarehe za mwisho, na kukusaidia kuandaa hati za viza. Ubalozi ndio huamua viza.\n\n## Kabla ya kuondoka na kuwasili\nVitu vya kubeba, bajeti, mipango ya safari, na kuendelea kuwasiliana baada ya kuwasili.\n\n## Mashauriano\nMashauriano bila kikomo na mshauri wa TUSOME faili lako likiwa wazi, mtandaoni au ana kwa ana, pamoja na ujumbe na ufuatiliaji kwa WhatsApp.'),
  ('contact', 'en', E'[TO FILL: TUSOME office address, phone number, email (tusome domain) and opening hours.]'),
  ('contact', 'sw', E'[TO FILL: anwani ya ofisi ya TUSOME, namba ya simu, barua pepe na saa za kazi.]'),
  ('callback_consent', 'en', 'I agree that TUSOME may call or WhatsApp me on this number about studying.'),
  ('callback_consent', 'sw', 'Nakubali TUSOME inipigie simu au initumie WhatsApp kwa namba hii kuhusu masomo.');

-- One short guide per destination. Staff complete and check the practical notes.
insert into public.content (key, lang, body)
select 'dest.' || c || '.guide', l,
  case l when 'en' then E'## Why students consider it\n[TO FILL by counsellors: two or three points, each checked against an official source.]\n\n## Visa and entry\n[VERIFY with the embassy: student visa type, typical documents, processing time, proof of funds.]\n\n## Living there\n[TO FILL: language, climate, typical student accommodation, part-time work rules (VERIFY).]'
    else E'## Kwa nini wanafunzi huifikiria\n[TO FILL na washauri: hoja mbili au tatu, kila moja ikihakikiwa na chanzo rasmi.]\n\n## Viza na kuingia\n[VERIFY na ubalozi: aina ya viza ya mwanafunzi, hati za kawaida, muda wa kushughulikia, ushahidi wa fedha.]\n\n## Kuishi huko\n[TO FILL: lugha, hali ya hewa, malazi ya wanafunzi, sheria za kazi za muda (VERIFY).]' end
from unnest(array['IN', 'PL', 'IT', 'TR', 'MY', 'TZ']) c, unnest(array['en', 'sw']) l;
