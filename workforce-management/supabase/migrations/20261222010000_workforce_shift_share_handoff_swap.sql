-- PRD HR-SCH-06 / SCH-16 / SCH-17 / SCH-18 / E2E-07
-- Formal three-party shift swap & shift handoff with explicit shift sharing.
-- Additive migration only: preserves all existing wm_* tables, data, and RPCs.

CREATE TABLE IF NOT EXISTS public.wm_shift_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.wm_tenants(id) ON DELETE CASCADE,
  shift_id uuid NOT NULL REFERENCES public.wm_shifts(id) ON DELETE CASCADE,
  owner_member_id uuid NOT NULL REFERENCES public.wm_members(id) ON DELETE CASCADE,
  share_mode text NOT NULL CHECK (share_mode IN ('swap', 'handoff')),
  target_member_id uuid REFERENCES public.wm_members(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wm_shift_shares_tenant_active_idx
  ON public.wm_shift_shares (tenant_id, shift_id)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.wm_shift_exchanges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.wm_tenants(id) ON DELETE CASCADE,
  exchange_mode text NOT NULL CHECK (exchange_mode IN ('swap', 'handoff')),
  requester_member_id uuid NOT NULL REFERENCES public.wm_members(id) ON DELETE CASCADE,
  target_member_id uuid NOT NULL REFERENCES public.wm_members(id) ON DELETE CASCADE,
  source_shift_id uuid NOT NULL REFERENCES public.wm_shifts(id) ON DELETE CASCADE,
  target_shift_id uuid REFERENCES public.wm_shifts(id) ON DELETE SET NULL,
  target_share_id uuid REFERENCES public.wm_shift_shares(id) ON DELETE SET NULL,
  reason text NOT NULL DEFAULT '' CHECK (char_length(reason) <= 500),
  status text NOT NULL DEFAULT 'pending_counterparty'
    CHECK (status IN ('pending_counterparty', 'pending_approval', 'approved', 'rejected', 'withdrawn', 'invalidated')),
  counterparty_decision text CHECK (counterparty_decision IN ('accepted', 'rejected')),
  counterparty_decided_at timestamptz,
  counterparty_note text NOT NULL DEFAULT '' CHECK (char_length(counterparty_note) <= 300),
  reviewer_member_id uuid REFERENCES public.wm_members(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_note text NOT NULL DEFAULT '' CHECK (char_length(review_note) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (requester_member_id <> target_member_id),
  CHECK (
    (exchange_mode = 'handoff' AND target_shift_id IS NULL)
    OR (exchange_mode = 'swap' AND target_shift_id IS NOT NULL AND target_share_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS wm_shift_exchanges_tenant_status_idx
  ON public.wm_shift_exchanges (tenant_id, status, created_at DESC);

ALTER TABLE public.wm_shift_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wm_shift_exchanges ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.wm_shift_shares FROM anon, public;
REVOKE ALL ON public.wm_shift_exchanges FROM anon, public;
GRANT SELECT ON public.wm_shift_shares TO authenticated;
GRANT SELECT ON public.wm_shift_exchanges TO authenticated;

DROP POLICY IF EXISTS wm_shift_shares_select ON public.wm_shift_shares;
CREATE POLICY wm_shift_shares_select ON public.wm_shift_shares
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.wm_members m
      WHERE m.tenant_id = wm_shift_shares.tenant_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
        AND (
          m.id = wm_shift_shares.owner_member_id
          OR m.id = wm_shift_shares.target_member_id
          OR (wm_shift_shares.target_member_id IS NULL AND wm_shift_shares.revoked_at IS NULL AND wm_shift_shares.expires_at > now())
          OR m.role IN ('owner', 'hr')
          OR wm_private.member_visible(wm_shift_shares.tenant_id, wm_shift_shares.owner_member_id)
        )
    )
  );

DROP POLICY IF EXISTS wm_shift_exchanges_select ON public.wm_shift_exchanges;
CREATE POLICY wm_shift_exchanges_select ON public.wm_shift_exchanges
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.wm_members m
      WHERE m.tenant_id = wm_shift_exchanges.tenant_id
        AND m.user_id = auth.uid()
        AND m.status = 'active'
        AND (
          m.id = wm_shift_exchanges.requester_member_id
          OR m.id = wm_shift_exchanges.target_member_id
          OR m.role IN ('owner', 'hr')
          OR wm_private.member_visible(wm_shift_exchanges.tenant_id, wm_shift_exchanges.requester_member_id)
          OR wm_private.member_visible(wm_shift_exchanges.tenant_id, wm_shift_exchanges.target_member_id)
        )
    )
  );

CREATE OR REPLACE FUNCTION public.wm_create_shift_share(
  p_shift uuid,
  p_mode text DEFAULT 'swap',
  p_target_member uuid DEFAULT NULL,
  p_note text DEFAULT '',
  p_hours_valid integer DEFAULT 72
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_shift public.wm_shifts%ROWTYPE;
  v_actor public.wm_members%ROWTYPE;
  v_id uuid;
  v_hours integer := GREATEST(1, LEAST(COALESCE(p_hours_valid, 72), 336));
BEGIN
  IF p_mode NOT IN ('swap', 'handoff') THEN
    RAISE EXCEPTION '無效的分享模式';
  END IF;

  SELECT * INTO v_shift FROM public.wm_shifts WHERE id = p_shift FOR UPDATE;
  IF NOT FOUND OR v_shift.status <> 'published' THEN
    RAISE EXCEPTION '只能分享已發布的班次';
  END IF;

  SELECT * INTO v_actor FROM public.wm_members
  WHERE id = v_shift.member_id AND tenant_id = v_shift.tenant_id
    AND user_id = auth.uid() AND status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION '只有班次本人可以建立分享';
  END IF;

  IF p_target_member IS NOT NULL THEN
    IF p_target_member = v_actor.id THEN
      RAISE EXCEPTION '不能分享給自己';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.wm_members t
      WHERE t.id = p_target_member AND t.tenant_id = v_shift.tenant_id AND t.status = 'active'
    ) THEN
      RAISE EXCEPTION '指定的同事不在本企業在職名單內';
    END IF;
  END IF;

  INSERT INTO public.wm_shift_shares (
    tenant_id, shift_id, owner_member_id, share_mode, target_member_id, note, expires_at
  ) VALUES (
    v_shift.tenant_id, v_shift.id, v_actor.id, p_mode, p_target_member,
    left(COALESCE(p_note, ''), 300), now() + make_interval(hours => v_hours)
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.wm_create_shift_exchange(
  p_source_shift uuid,
  p_mode text,
  p_target_member uuid,
  p_target_shift uuid DEFAULT NULL,
  p_target_share uuid DEFAULT NULL,
  p_reason text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_source public.wm_shifts%ROWTYPE;
  v_target public.wm_shifts%ROWTYPE;
  v_share public.wm_shift_shares%ROWTYPE;
  v_actor public.wm_members%ROWTYPE;
  v_id uuid;
BEGIN
  IF p_mode NOT IN ('swap', 'handoff') THEN
    RAISE EXCEPTION '無效的申請類型';
  END IF;

  SELECT * INTO v_source FROM public.wm_shifts WHERE id = p_source_shift FOR UPDATE;
  IF NOT FOUND OR v_source.status <> 'published' THEN
    RAISE EXCEPTION '只能對已發布班次提出換班或代班';
  END IF;

  SELECT * INTO v_actor FROM public.wm_members
  WHERE id = v_source.member_id AND tenant_id = v_source.tenant_id
    AND user_id = auth.uid() AND status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION '只能針對本人已發布的班次提出申請';
  END IF;

  IF p_target_member IS NULL OR p_target_member = v_actor.id THEN
    RAISE EXCEPTION '請選擇同企業的其他在職同事';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.wm_members t
    WHERE t.id = p_target_member AND t.tenant_id = v_source.tenant_id AND t.status = 'active'
  ) THEN
    RAISE EXCEPTION '對象不在本企業在職名單內';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.wm_shift_exchanges e
    WHERE e.tenant_id = v_source.tenant_id
      AND e.source_shift_id = v_source.id
      AND e.status IN ('pending_counterparty', 'pending_approval')
  ) THEN
    RAISE EXCEPTION '這個班次已有進行中的換班或代班申請';
  END IF;

  IF p_mode = 'swap' THEN
    IF p_target_shift IS NULL OR p_target_share IS NULL THEN
      RAISE EXCEPTION '換班必須使用對方顯式分享的班次';
    END IF;
    SELECT * INTO v_share FROM public.wm_shift_shares
    WHERE id = p_target_share AND tenant_id = v_source.tenant_id
      AND shift_id = p_target_shift AND owner_member_id = p_target_member
      AND share_mode = 'swap' AND revoked_at IS NULL AND expires_at > now()
      AND (target_member_id IS NULL OR target_member_id = v_actor.id);
    IF NOT FOUND THEN
      RAISE EXCEPTION '對方尚未分享該班次或分享已失效';
    END IF;
    SELECT * INTO v_target FROM public.wm_shifts WHERE id = p_target_shift FOR UPDATE;
    IF NOT FOUND OR v_target.status <> 'published' OR v_target.member_id <> p_target_member THEN
      RAISE EXCEPTION '對方的班次已異動或未發布';
    END IF;
  END IF;

  INSERT INTO public.wm_shift_exchanges (
    tenant_id, exchange_mode, requester_member_id, target_member_id,
    source_shift_id, target_shift_id, target_share_id, reason
  ) VALUES (
    v_source.tenant_id, p_mode, v_actor.id, p_target_member,
    v_source.id, CASE WHEN p_mode = 'swap' THEN v_target.id ELSE NULL END,
    CASE WHEN p_mode = 'swap' THEN v_share.id ELSE NULL END,
    left(COALESCE(p_reason, ''), 500)
  ) RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.wm_respond_shift_exchange(
  p_exchange uuid,
  p_accept boolean,
  p_note text DEFAULT ''
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ex public.wm_shift_exchanges%ROWTYPE;
BEGIN
  SELECT * INTO v_ex FROM public.wm_shift_exchanges WHERE id = p_exchange FOR UPDATE;
  IF NOT FOUND OR v_ex.status <> 'pending_counterparty' THEN
    RAISE EXCEPTION '此申請目前不可由受邀對象回覆';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.wm_members m
    WHERE m.id = v_ex.target_member_id AND m.tenant_id = v_ex.tenant_id
      AND m.user_id = auth.uid() AND m.status = 'active'
  ) THEN
    RAISE EXCEPTION '只有指定的同事可以同意或拒絕此申請';
  END IF;

  UPDATE public.wm_shift_exchanges
  SET status = CASE WHEN p_accept THEN 'pending_approval' ELSE 'rejected' END,
      counterparty_decision = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END,
      counterparty_decided_at = now(),
      counterparty_note = left(COALESCE(p_note, ''), 300),
      updated_at = now()
  WHERE id = v_ex.id;

  RETURN CASE WHEN p_accept THEN 'pending_approval' ELSE 'rejected' END;
END;
$$;

CREATE OR REPLACE FUNCTION public.wm_review_shift_exchange(
  p_exchange uuid,
  p_approved boolean,
  p_note text DEFAULT ''
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_ex public.wm_shift_exchanges%ROWTYPE;
  v_reviewer public.wm_members%ROWTYPE;
  v_source public.wm_shifts%ROWTYPE;
  v_target public.wm_shifts%ROWTYPE;
BEGIN
  SELECT * INTO v_ex FROM public.wm_shift_exchanges WHERE id = p_exchange FOR UPDATE;
  IF NOT FOUND OR v_ex.status <> 'pending_approval' OR v_ex.counterparty_decision <> 'accepted' THEN
    RAISE EXCEPTION '此申請尚未取得受邀同事同意，不可核准';
  END IF;

  SELECT * INTO v_reviewer FROM public.wm_members
  WHERE tenant_id = v_ex.tenant_id AND user_id = auth.uid() AND status = 'active'
  LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION '找不到有效的審核者身分';
  END IF;

  IF v_reviewer.id IN (v_ex.requester_member_id, v_ex.target_member_id) THEN
    RAISE EXCEPTION '申請人或受邀對象不得自行核准換班／代班';
  END IF;

  IF NOT (
    v_reviewer.role IN ('owner', 'hr')
    OR wm_private.actor_can_review(v_ex.tenant_id, v_reviewer.id, v_ex.requester_member_id, 'swap', true)
  ) THEN
    RAISE EXCEPTION '沒有權限核准此換班／代班申請';
  END IF;

  IF p_approved THEN
    SELECT * INTO v_source FROM public.wm_shifts WHERE id = v_ex.source_shift_id FOR UPDATE;
    IF NOT FOUND OR v_source.status <> 'published' OR v_source.member_id <> v_ex.requester_member_id THEN
      RAISE EXCEPTION '原班次狀態已異動，請重新確認';
    END IF;

    IF v_ex.exchange_mode = 'handoff' THEN
      UPDATE public.wm_shifts
      SET member_id = v_ex.target_member_id, updated_at = now()
      WHERE id = v_source.id;
    ELSE
      SELECT * INTO v_target FROM public.wm_shifts WHERE id = v_ex.target_shift_id FOR UPDATE;
      IF NOT FOUND OR v_target.status <> 'published' OR v_target.member_id <> v_ex.target_member_id THEN
        RAISE EXCEPTION '對方班次狀態已異動，請重新確認';
      END IF;
      PERFORM set_config('wm.swap_source', v_source.id::text, true);
      PERFORM set_config('wm.swap_target', v_target.id::text, true);
      UPDATE public.wm_shifts SET member_id = v_ex.target_member_id, updated_at = now() WHERE id = v_source.id;
      UPDATE public.wm_shifts SET member_id = v_ex.requester_member_id, updated_at = now() WHERE id = v_target.id;
    END IF;
  END IF;

  UPDATE public.wm_shift_exchanges
  SET status = CASE WHEN p_approved THEN 'approved' ELSE 'rejected' END,
      reviewer_member_id = v_reviewer.id,
      reviewed_at = now(),
      review_note = left(COALESCE(p_note, ''), 300),
      updated_at = now()
  WHERE id = v_ex.id;

  RETURN CASE WHEN p_approved THEN 'approved' ELSE 'rejected' END;
END;
$$;

REVOKE ALL ON FUNCTION public.wm_create_shift_share(uuid, text, uuid, text, integer) FROM anon, public;
REVOKE ALL ON FUNCTION public.wm_create_shift_exchange(uuid, text, uuid, uuid, uuid, text) FROM anon, public;
REVOKE ALL ON FUNCTION public.wm_respond_shift_exchange(uuid, boolean, text) FROM anon, public;
REVOKE ALL ON FUNCTION public.wm_review_shift_exchange(uuid, boolean, text) FROM anon, public;

GRANT EXECUTE ON FUNCTION public.wm_create_shift_share(uuid, text, uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_create_shift_exchange(uuid, text, uuid, uuid, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_respond_shift_exchange(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_review_shift_exchange(uuid, boolean, text) TO authenticated;
