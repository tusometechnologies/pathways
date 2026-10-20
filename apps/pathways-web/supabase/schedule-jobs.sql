-- Scheduled jobs for a hosted Supabase project. Run once in the SQL editor
-- after enabling the pg_cron and pg_net extensions (Database → Extensions).
-- Replace <project-ref> and store the service-role key in Vault first:
--   select vault.create_secret('<service-role key>', 'pathways_service_key');

select cron.schedule('pathways-notify', '* * * * *', $$
  select net.http_post(
    url := 'https://<project-ref>.supabase.co/functions/v1/notify-dispatch',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'pathways_service_key'))
  )
$$);
select cron.schedule('pathways-stale-payments', '*/10 * * * *', 'select public.alert_stale_payments()');
select cron.schedule('pathways-consultation-reminders', '5 * * * *', 'select public.queue_consultation_reminders()');
select cron.schedule('pathways-scholarship-recheck', '0 6 * * *', 'select public.scholarship_recheck_alerts()');
select cron.schedule('pathways-retention', '0 3 1 * *', 'select public.purge_abandoned()');

-- Check: select jobname, schedule, active from cron.job;
