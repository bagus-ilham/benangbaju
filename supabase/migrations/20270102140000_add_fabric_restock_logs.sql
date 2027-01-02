-- Master Fabric Restock History Logs (supports Opsi A: 1 master card per fabric_type + color_name with weighted-average cost)
CREATE TABLE IF NOT EXISTS public.fabric_restock_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fabric_roll_id UUID NOT NULL REFERENCES public.fabric_rolls(id) ON DELETE CASCADE,
  supplier_name TEXT NOT NULL,
  purchase_unit TEXT NOT NULL CHECK (purchase_unit IN ('meter', 'yard', 'kg')),
  purchase_qty NUMERIC(10,2) NOT NULL,
  meters_per_kg NUMERIC(6,2),
  meters_added NUMERIC(10,2) NOT NULL,
  total_cost BIGINT NOT NULL DEFAULT 0,
  cost_per_meter BIGINT NOT NULL DEFAULT 0,
  wallet_id UUID REFERENCES public.cash_wallets(id) ON DELETE SET NULL,
  loan_id UUID REFERENCES public.investor_loans(id) ON DELETE SET NULL,
  purchased_at DATE NOT NULL,
  notes TEXT,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fabric_restock_logs_roll_id
  ON public.fabric_restock_logs(fabric_roll_id, purchased_at DESC);

ALTER TABLE public.fabric_restock_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins full access fabric_restock_logs" ON public.fabric_restock_logs;
CREATE POLICY "Admins full access fabric_restock_logs"
  ON public.fabric_restock_logs
  FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Backfill initial purchase log for existing fabric_rolls that don't have a log yet
INSERT INTO public.fabric_restock_logs (
  fabric_roll_id,
  supplier_name,
  purchase_unit,
  purchase_qty,
  meters_per_kg,
  meters_added,
  total_cost,
  cost_per_meter,
  wallet_id,
  loan_id,
  purchased_at,
  notes
)
SELECT
  fr.id,
  fr.supplier_name,
  fr.purchase_unit,
  fr.purchase_qty,
  fr.meters_per_kg,
  fr.total_meters,
  fr.total_cost,
  fr.cost_per_meter,
  fr.wallet_id,
  fr.loan_id,
  fr.purchased_at,
  COALESCE(fr.notes, 'Pembelian / saldo awal')
FROM public.fabric_rolls fr
WHERE NOT EXISTS (
  SELECT 1 FROM public.fabric_restock_logs l WHERE l.fabric_roll_id = fr.id
);
