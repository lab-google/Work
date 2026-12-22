-- PRD HR-ORG-03 / ORG-15 / ORG-16
-- Scheduled employment lifecycle events (hire, leave_of_absence, reinstate, resign, terminate)
-- with handover blocker checks and full retention of historical attendance records.

CREATE TABLE IF NOT EXISTS public.wm_employment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.wm_tenants(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.wm_members(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('hire', 'leave_of_absence', 'reinstate', 'resign', 'terminate')),
  effective_date date NOT NULL,
  expected_return_date date,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'applied', 'cancelled')),
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 500),
  handover_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid REFERENCES public.wm_members(id) ON DELETE SET NULL,
  applied_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expected_return_date IS NULL OR expected_return_date >= effective_date)
);

CREATE INDEX IF NOT EXISTS wm_employment_events_tenant_due_idx
  ON public.wm_employment_events (tenant_id, status, effective_date);

ALTER TABLE public.wm_employment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.wm_employment_events FROM anon, public;
GRANT SELECT ON public.wm_employment_events TO authenticated;

DROP POLICY IF EXISTS wm_employment_events_select ON public.wm_employment_events;
CREATE POLICY wm_employment_events_select ON public.wm_employment_events
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.wm_members m
      WHERE m.tenant_id = wm_employment_events.tenant_id
        AND m.user_id = auth.uid() AND m.status = 'active'
        AND (m.role IN ('owner', 'hr') OR m.id = wm_employment_events.member_id)
    )
  );

CREATE OR REPLACE FUNCTION public.wm_check_member_handover_blockers(
  p_tenant uuid,
  p_member uuid,
  p_effective_date date
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_subordinates integer := 0;
  v_future_shifts integer := 0;
  v_pending_requests integer := 0;
  v_cutoff timestamptz := (p_effective_date::text || ' 00:00:00+08')::timestamptz;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.wm_members m
    WHERE m.tenant_id = p_tenant AND m.user_id = auth.uid()
      AND m.status = 'active' AND m.role IN ('owner', 'hr')
  ) THEN
    RAISE EXCEPTION '只有企業擁有者或人資可檢查離職／留停交接項目';
  END IF;

  SELECT count(*) INTO v_subordinates
  FROM public.wm_members
  WHERE tenant_id = p_tenant AND reports_to = p_member AND status = 'active';

  SELECT count(*) INTO v_future_shifts
  FROM public.wm_shifts
  WHERE tenant_id = p_tenant AND member_id = p_member
    AND status = 'published' AND starts_at >= v_cutoff;

  SELECT count(*) INTO v_pending_requests
  FROM public.wm_requests
  WHERE tenant_id = p_tenant AND member_id = p_member AND status = 'pending';

  RETURN jsonb_build_object(
    'member_id', p_member,
    'effective_date', p_effective_date,
    'active_subordinates', v_subordinates,
    'future_published_shifts', v_future_shifts,
    'pending_requests', v_pending_requests,
    'has_blockers', (v_subordinates > 0 OR v_future_shifts > 0 OR v_pending_requests > 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.wm_schedule_employment_event(
  p_tenant uuid,
  p_member uuid,
  p_event_type text,
  p_effective_date date,
  p_expected_return_date date DEFAULT NULL,
  p_reason text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.wm_members%ROWTYPE;
  v_target public.wm_members%ROWTYPE;
  v_handover jsonb := '{}'::jsonb;
  v_id uuid;
BEGIN
  SELECT * INTO v_actor FROM public.wm_members
  WHERE tenant_id = p_tenant AND user_id = auth.uid()
    AND status = 'active' AND role IN ('owner', 'hr')
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION '只有企業擁有者或人資可排程人事異動';
  END IF;

  SELECT * INTO v_target FROM public.wm_members
  WHERE id = p_member AND tenant_id = p_tenant FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION '找不到指定的本企業員工';
  END IF;
  IF v_target.role = 'owner' AND p_event_type IN ('leave_of_absence', 'resign', 'terminate') THEN
    RAISE EXCEPTION '企業擁有者不可直接透過一般人事異動停權或離職';
  END IF;

  IF p_event_type IN ('leave_of_absence', 'resign', 'terminate') THEN
    v_handover := public.wm_check_member_handover_blockers(p_tenant, p_member, p_effective_date);
  END IF;

  INSERT INTO public.wm_employment_events (
    tenant_id, member_id, event_type, effective_date, expected_return_date,
    reason, handover_snapshot, created_by
  ) VALUES (
    p_tenant, p_member, p_event_type, p_effective_date, p_expected_return_date,
    left(COALESCE(p_reason, ''), 500), v_handover, v_actor.id
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.wm_check_member_handover_blockers(uuid, uuid, date) FROM anon, public;
REVOKE ALL ON FUNCTION public.wm_schedule_employment_event(uuid, uuid, text, date, date, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.wm_check_member_handover_blockers(uuid, uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_schedule_employment_event(uuid, uuid, text, date, date, text) TO authenticated;
