-- Buat scheduled job untuk cleanup rate limit logs setiap 5 menit (idempoten)
-- Memerlukan pg_cron extension
CREATE EXTENSION IF NOT EXISTS pg_cron;

DO $$
BEGIN
  PERFORM cron.unschedule('cleanup-rate-limit-logs');
EXCEPTION WHEN OTHERS THEN
  -- ignore if not already scheduled
END $$;

SELECT cron.schedule(
  'cleanup-rate-limit-logs',
  '*/5 * * * *',
  $$DELETE FROM public.rate_limit_logs WHERE created_at < (now() - interval '2 minutes')$$
);
