-- Private bucket for student documents. Supabase only (needs the storage
-- schema), so it is not part of the plain-Postgres access tests.
-- Paths: <request_id>/<doc_type>/<uuid>.<ext>. Files are encrypted at rest by
-- Supabase Storage [VERIFY against the hosting region and plan before launch].
-- Nobody downloads directly: the doc-url Edge Function checks access, logs
-- the view and returns a link that expires after 5 minutes.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-docs', 'student-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "students upload to their own request" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'student-docs'
    and (
      (public.owns_request(((storage.foldername(name))[1])::uuid) and (storage.foldername(name))[2] <> 'offer_letter')
      or public.is_request_staff(((storage.foldername(name))[1])::uuid)
    )
  );

create policy "students remove their own uploads" on storage.objects for delete to authenticated
  using (bucket_id = 'student-docs' and public.owns_request(((storage.foldername(name))[1])::uuid)
         and (storage.foldername(name))[2] <> 'offer_letter');

-- Scheduled jobs (pg_cron). Enable the extension in the dashboard first.
-- select cron.schedule('pathways-stale-payments', '*/10 * * * *', 'select public.alert_stale_payments()');
-- select cron.schedule('pathways-retention', '0 3 1 * *', 'select public.purge_abandoned()');
