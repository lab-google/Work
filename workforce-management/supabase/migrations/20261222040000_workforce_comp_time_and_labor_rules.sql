-- PRD HR-LVE-05 / HR-SCH-05 / HR-RPT-06
-- Immutable overtime comp-time ledger, versioned labor compliance rule settings,
-- and standardized administrative payroll handoff export metadata.

CREATE TABLE IF NOT EXISTS public.wm_comp_time_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.wm_tenants(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.wm_members(id) ON DELETE CASCADE,
  entry_type text NOT NULL CHECK (entry_type IN ('accrual', 'usage', 'expiry', 'payout_transfer', 'adjustment')),
  hours numeric(6,2) NOT NULL CHECK (hours <> 0),
  source_request_id uuid REFERENCES public.wm_requests(id) ON DELETE SET NULL,
  effective_date date NOT NULL,
  expires_on date,
  policy_version text NOT NULL DEFAULT 'v1',
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  created_by uuid REFERENCES public.wm_members(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wm_comp_time_ledger_tenant_member_idx
  ON public.wm_comp_time_ledger (tenant_id, member_id, effective_date DESC);

ALTER TABLE public.wm_attendance_rules
  ADD COLUMN IF NOT EXISTS labor_regime text NOT NULL DEFAULT 'standard'
    CHECK (labor_regime IN ('standard', 'two_week_flex', 'four_week_flex', 'eight_week_flex', 'custom')),
  ADD COLUMN IF NOT EXISTS max_consecutive_days integer NOT NULL DEFAULT 6
    CHECK (max_consecutive_days BETWEEN 1 AND 14),
  ADD COLUMN IF NOT EXISTS max_weekly_hours numeric(5,2) NOT NULL DEFAULT 40
    CHECK (max_weekly_hours BETWEEN 1 AND 84),
  ADD COLUMN IF NOT EXISTS max_monthly_overtime_hours numeric(5,2) NOT NULL DEFAULT 46
    CHECK (max_monthly_overtime_hours BETWEEN 0 AND 120),
  ADD COLUMN IF NOT EXISTS rule_effective_from date NOT NULL DEFAULT CURRENT_DATE;

ALTER TABLE public.wm_comp_time_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wm_comp_time_ledger FROM anon, public;
GRANT SELECT ON public.wm_comp_time_ledger TO authenticated;

DROP POLICY IF EXISTS wm_comp_time_ledger_select ON public.wm_comp_time_ledger;
CREATE POLICY wm_comp_time_ledger_select ON public.wm_comp_time_ledger
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.wm_members m
      WHERE m.tenant_id = wm_comp_time_ledger.tenant_id
        AND m.user_id = auth.uid() AND m.status = 'active'
        AND (
          m.id = wm_comp_time_ledger.member_id
          OR m.role IN ('owner', 'hr')
          OR wm_private.member_visible(wm_comp_time_ledger.tenant_id, wm_comp_time_ledger.member_id)
        )
    )
  );

CREATE OR REPLACE FUNCTION public.wm_record_comp_time_entry(
  p_tenant uuid,
  p_member uuid,
  p_entry_type text,
  p_hours numeric,
  p_effective_date date,
  p_expires_on date DEFAULT NULL,
  p_source_request uuid DEFAULT NULL,
  p_policy_version text DEFAULT 'v1',
  p_note text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.wm_members%ROWTYPE;
  v_id uuid;
BEGIN
  SELECT * INTO v_actor FROM public.wm_members
  WHERE tenant_id = p_tenant AND user_id = auth.uid()
    AND status = 'active' AND role IN ('owner', 'hr')
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION '只有企業擁有者或人資可登錄補休帳本異動';
  END IF;

  IF p_entry_type NOT IN ('accrual', 'usage', 'expiry', 'payout_transfer', 'adjustment') THEN
    RAISE EXCEPTION '無效的補休帳本類型';
  END IF;

  INSERT INTO public.wm_comp_time_ledger (
    tenant_id, member_id, entry_type, hours, source_request_id,
    effective_date, expires_on, policy_version, note, created_by
  ) VALUES (
    p_tenant, p_member, p_entry_type, p_hours, p_source_request,
    p_effective_date, p_expires_on, COALESCE(NULLIF(trim(p_policy_version), ''), 'v1'),
    left(COALESCE(p_note, ''), 300), v_actor.id
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.wm_record_comp_time_entry(uuid, uuid, text, numeric, date, date, uuid, text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.wm_record_comp_time_entry(uuid, uuid, text, numeric, date, date, uuid, text, text) TO authenticated;
