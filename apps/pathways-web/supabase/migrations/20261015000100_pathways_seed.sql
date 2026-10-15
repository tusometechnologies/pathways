-- Study Abroad Pathways: default settings, content and the profession list.
-- No universities or programmes: the catalogue starts empty and staff add
-- verified records (rule 3). Items marked [TO FILL] or [VERIFY] must be
-- completed by TUSOME before launch (see docs/decisions.md).

insert into public.settings (key, value) values
  ('matching', '{
     "weights": {"academic": 30, "affordability": 25, "recognition": 15, "destination": 10, "quality": 10, "welfare": 10},
     "budgetTolerance": 0.1,
     "minLeadMonths": 3,
     "diversityMaxDrop": 10,
     "budgetBands": [
       {"id": "b1", "minTzs": 0, "maxTzs": 10000000},
       {"id": "b2", "minTzs": 10000000, "maxTzs": 20000000},
       {"id": "b3", "minTzs": 20000000, "maxTzs": 30000000},
       {"id": "b4", "minTzs": 30000000, "maxTzs": 45000000},
       {"id": "b5", "minTzs": 45000000, "maxTzs": 60000000},
       {"id": "b6", "minTzs": 60000000, "maxTzs": null}
     ],
     "rates": []
   }'),
  -- validity_months null = not yet decided [TO FILL]; the file then has no end date.
  ('fee', '{"amount": 50000, "currency": "TZS", "validity_months": null}'),
  ('uploads', '{"max_mb": 5}'),
  ('channels', '{"sms": true, "whatsapp": false, "email": true}'),
  ('retention', '{"abandoned_months": 12}'),
  ('welfare_keywords', '["suicide", "kujiua", "abuse", "unyanyasaji", "unsafe", "sio salama", "hatari", "danger", "harassment", "violence", "ukatili"]');

insert into public.professions (id, name_en, name_sw, aliases, fields, regulated) values
  ('doctor', 'Doctor', 'Daktari', '{"Medical doctor","Physician","Daktari wa binadamu","MBBS","MD"}', '{"medicine"}', true),
  ('nurse', 'Nurse', 'Muuguzi', '{"Nursing","Uuguzi","Nurse midwife"}', '{"nursing"}', true),
  ('pharmacist', 'Pharmacist', 'Mfamasia', '{"Pharmacy","Famasia"}', '{"pharmacy"}', true),
  ('software_engineer', 'Software Engineer', 'Mhandisi wa Programu', '{"Programmer","Software developer","Computer scientist"}', '{"computing"}', false),
  ('civil_engineer', 'Civil Engineer', 'Mhandisi wa Ujenzi', '{"Civil engineering"}', '{"civil_engineering"}', true),
  ('accountant', 'Accountant', 'Mhasibu', '{"Accounting","Uhasibu","Auditor"}', '{"accounting","business"}', false),
  ('business_manager', 'Business Manager', 'Meneja wa Biashara', '{"Business administration","MBA","Biashara"}', '{"business"}', false),
  ('lawyer', 'Lawyer', 'Mwanasheria', '{"Advocate","Wakili","Law","Sheria"}', '{"law"}', true),
  ('architect', 'Architect', 'Msanifu Majengo', '{"Architecture","Usanifu majengo"}', '{"architecture"}', true),
  ('data_scientist', 'Data Scientist', 'Mwanasayansi wa Data', '{"Data analyst","Data science"}', '{"data_science","computing"}', false);

insert into public.content (key, lang, body) values
  ('disclosure', 'en', 'TUSOME charges a one-time file-opening fee of TZS 50,000. Partner universities also pay TUSOME a commission when a student enrols; this does not change the fees you pay to the university or how we recommend programmes.'),
  ('disclosure', 'sw', 'TUSOME inatoza ada ya kufungua faili ya mara moja ya TZS 50,000. Vyuo vikuu washirika pia huilipa TUSOME kamisheni mwanafunzi anapojiunga; hili halibadilishi ada unazolipa kwa chuo wala jinsi tunavyopendekeza programu.'),
  ('fee_terms', 'en', E'File-opening fee: TZS 50,000, paid once per student file.\n\nWhat it covers: unlimited consultations with TUSOME counsellors and follow-up with the universities you selected for [TO FILL: e.g. 12 months or one intake cycle].\n\nWhat it does not cover: university application fees, tuition, deposits, visa fees, medical checks, travel or accommodation.\n\nRefunds: [TO FILL].\n\nTUSOME cannot guarantee admission, a visa, a scholarship, a job or any immigration outcome.'),
  ('fee_terms', 'sw', E'Ada ya kufungua faili: TZS 50,000, hulipwa mara moja kwa kila faili la mwanafunzi.\n\nInachojumuisha: mashauriano bila kikomo na washauri wa TUSOME na ufuatiliaji na vyuo ulivyochagua kwa [TO FILL: mf. miezi 12 au mzunguko mmoja wa udahili].\n\nIsichojumuisha: ada za maombi ya chuo, karo, amana, ada za viza, vipimo vya afya, usafiri au malazi.\n\nKurejeshewa fedha: [TO FILL].\n\nTUSOME haiwezi kuhakikisha udahili, viza, ufadhili, ajira au matokeo yoyote ya uhamiaji.'),
  ('privacy', 'en', E'[TO FILL with legal adviser: privacy notice under the Personal Data Protection Act, 2022.]\n\nDraft points: who we are and how to contact us; what we collect and why; that we share your documents only with the universities you choose and only after you agree; how long we keep data; your rights to see, download, correct and ask us to delete your data; how to complain to the Personal Data Protection Commission.'),
  ('privacy', 'sw', E'[TO FILL pamoja na mshauri wa sheria: taarifa ya faragha chini ya Sheria ya Ulinzi wa Taarifa Binafsi, 2022.]'),
  ('faq', 'en', E'## Is this a sales agency?\nNo. We start with your career goal and look for the programme that fits you best, including options in Tanzania.\n\n## Do you guarantee admission or a visa?\nNo. Universities decide on admission and embassies decide on visas. We help you prepare a strong, complete application.\n\n## Are the fees on the results final?\nNo. They are indicative and are confirmed in writing before you apply.\n\n## How does TUSOME earn money?\nFrom the one-time file-opening fee and from commissions that partner universities pay when a student enrols. Commissions do not change your fees or our recommendations.'),
  ('faq', 'sw', E'## Je, hii ni wakala wa mauzo?\nHapana. Tunaanza na lengo lako la kazi na kutafuta programu inayokufaa zaidi, ikiwemo chaguo ndani ya Tanzania.\n\n## Je, mnahakikisha udahili au viza?\nHapana. Vyuo huamua udahili na balozi huamua viza. Tunakusaidia kuandaa maombi kamili na imara.\n\n## Je, ada zilizo kwenye matokeo ni za mwisho?\nHapana. Ni makadirio na huthibitishwa kwa maandishi kabla hujaomba.\n\n## TUSOME hupata mapato vipi?\nKutoka ada ya mara moja ya kufungua faili na kamisheni ambazo vyuo washirika hulipa mwanafunzi anapojiunga. Kamisheni haibadilishi ada zako wala mapendekezo yetu.'),
  ('regulated_notice', 'en', 'This profession requires registration in Tanzania after graduation. Your counsellor will explain the current requirements.'),
  ('regulated_notice', 'sw', 'Taaluma hii inahitaji usajili Tanzania baada ya kuhitimu. Mshauri wako atakueleza masharti ya sasa.'),
  -- Notification templates. {ref}, {file_number}, {receipt}, {amount}, {stage}, {link} are filled in by notify-dispatch.
  ('tpl.save_progress', 'en', 'TUSOME Pathways: continue your request {ref} here: {link}'),
  ('tpl.save_progress', 'sw', 'TUSOME Pathways: endelea na ombi lako {ref} hapa: {link}'),
  ('tpl.results_summary', 'en', 'TUSOME Pathways: your results for request {ref} are ready: {link}'),
  ('tpl.results_summary', 'sw', 'TUSOME Pathways: matokeo ya ombi lako {ref} yako tayari: {link}'),
  ('tpl.payment_receipt', 'en', 'TUSOME: payment of TZS {amount} received. Receipt {receipt}. Your file number is {file_number}.'),
  ('tpl.payment_receipt', 'sw', 'TUSOME: malipo ya TZS {amount} yamepokelewa. Risiti {receipt}. Namba ya faili lako ni {file_number}.'),
  ('tpl.consultation_booked', 'en', 'TUSOME: your consultation is booked. Details: {link}'),
  ('tpl.consultation_booked', 'sw', 'TUSOME: mashauriano yako yamepangwa. Maelezo: {link}'),
  ('tpl.consultation_reminder', 'en', 'TUSOME: reminder of your consultation tomorrow. {link}'),
  ('tpl.consultation_reminder', 'sw', 'TUSOME: kumbusho la mashauriano yako kesho. {link}'),
  ('tpl.document_missing', 'en', 'TUSOME: we still need a document for file {file_number}. Please upload it: {link}'),
  ('tpl.document_missing', 'sw', 'TUSOME: bado tunahitaji hati kwa faili {file_number}. Tafadhali ipakie: {link}'),
  ('tpl.stage_change', 'en', 'TUSOME: your file {file_number} has moved to a new stage. See details: {link}'),
  ('tpl.stage_change', 'sw', 'TUSOME: faili lako {file_number} limehamia hatua mpya. Angalia: {link}'),
  ('tpl.offer_received', 'en', 'TUSOME: good news, an offer letter has arrived for file {file_number}. {link}'),
  ('tpl.offer_received', 'sw', 'TUSOME: habari njema, barua ya udahili imefika kwa faili {file_number}. {link}');
