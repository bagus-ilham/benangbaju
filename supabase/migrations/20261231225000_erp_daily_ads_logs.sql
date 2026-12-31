-- ============================================================================
-- Benangbaju Mini-ERP 2027 — Daily / Weekly / Monthly DM Ads Performance Logs
-- Tracks daily spend, direct ad revenue, total channel revenue & CTR per channel
-- Auto-rolls up into Weekly (W1-W4) & Monthly actuals vs DM Targets & BEP ROAS
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.daily_ads_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  log_date DATE NOT NULL,
  period_ym TEXT NOT NULL, -- YYYY-MM
  channel TEXT NOT NULL CHECK (channel IN ('shopee_ads', 'tiktok_gmv', 'meta_cpas', 'meta_web')),
  spend_amount BIGINT NOT NULL DEFAULT 0,
  ad_revenue BIGINT NOT NULL DEFAULT 0, -- Direct revenue from Ad Dashboard
  total_channel_revenue BIGINT NOT NULL DEFAULT 0, -- Optional total store revenue for Blended ROAS
  ctr_pct NUMERIC(6,2),
  notes TEXT,
  updated_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (log_date, channel)
);

CREATE INDEX IF NOT EXISTS idx_daily_ads_logs_ym ON public.daily_ads_logs(period_ym, log_date);

ALTER TABLE public.daily_ads_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admin full access on daily_ads_logs" ON public.daily_ads_logs;
CREATE POLICY "Admin full access on daily_ads_logs"
  ON public.daily_ads_logs FOR ALL
  USING (public.is_erp_admin())
  WITH CHECK (public.is_erp_admin());
