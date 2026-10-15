-- Study Abroad Pathways: the remaining notifications from Section 9.
--   save_progress        when a request is created (link to continue)
--   results_summary      the first time screening is completed
--   document_missing     sent by staff from the file view
--   consultation_reminder  about 24 hours before a booked consultation (pg_cron, hourly)

create function public.requests_notify_insert() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.enqueue_notification(new.id, 'save_progress');
  return new;
end $$;
create trigger requests_notify_insert after insert on public.requests
  for each row execute function public.requests_notify_insert();

create function public.requests_notify_results() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.screening_completed_at is null and new.screening_completed_at is not null then
    perform public.enqueue_notification(new.id, 'results_summary');
  end if;
  return new;
end $$;
create trigger requests_notify_results after update of screening_completed_at on public.requests
  for each row execute function public.requests_notify_results();

-- Staff: remind the student about documents still missing.
create function public.notify_missing_documents(rid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_request_staff(rid) then raise exception 'Not allowed'; end if;
  perform public.enqueue_notification(rid, 'document_missing');
end $$;

alter table public.consultations add column reminded_at timestamptz;

create function public.queue_consultation_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare c record; n integer := 0;
begin
  for c in
    select k.id, k.request_id, s.starts_at from public.consultations k join public.consultation_slots s on s.id = k.slot_id
    where k.status = 'booked' and k.reminded_at is null
      and s.starts_at between now() + interval '20 hours' and now() + interval '28 hours'
  loop
    perform public.enqueue_notification(c.request_id, 'consultation_reminder', jsonb_build_object('starts_at', c.starts_at));
    update public.consultations set reminded_at = now() where id = c.id;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function public.queue_consultation_reminders() from public;

-- Schedule (pg_cron): select cron.schedule('pathways-reminders', '5 * * * *', 'select public.queue_consultation_reminders()');
