-- PRD HR-ORG-05 / ORG-14 / SCH-20
-- Employee skills, certifications with expiry dates, and shift qualification checks.
-- Additive migration only.

CREATE TABLE IF NOT EXISTS public.wm_skill_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.wm_tenants(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  category text NOT NULL DEFAULT 'skill' CHECK (category IN ('skill', 'certification', 'license', 'role_qualification')),
  requires_expiry boolean NOT NULL DEFAULT false,
  expiry_warn_days integer NOT NULL DEFAULT 30 CHECK (expiry_warn_days BETWEEN 0 AND 365),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, name)
);

CREATE TABLE IF NOT EXISTS public.wm_member_skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.wm_tenants(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES public.wm_members(id) ON DELETE CASCADE,
  skill_id uuid NOT NULL REFERENCES public.wm_skill_definitions(id) ON DELETE CASCADE,
  issued_on date,
  expires_on date,
  credential_ref text NOT NULL DEFAULT '' CHECK (char_length(credential_ref) <= 80),
  verified_by uuid REFERENCES public.wm_members(id) ON DELETE SET NULL,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, member_id, skill_id),
  CHECK (expires_on IS NULL OR issued_on IS NULL OR expires_on >= issued_on)
);

ALTER TABLE public.wm_shift_templates
  ADD COLUMN IF NOT EXISTS required_skill_ids uuid[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS wm_member_skills_tenant_member_idx
  ON public.wm_member_skills (tenant_id, member_id);

ALTER TABLE public.wm_skill_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wm_member_skills ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.wm_skill_definitions FROM anon, public;
REVOKE ALL ON public.wm_member_skills FROM anon, public;
GRANT SELECT ON public.wm_skill_definitions TO authenticated;
GRANT SELECT ON public.wm_member_skills TO authenticated;

DROP POLICY IF EXISTS wm_skill_definitions_select ON public.wm_skill_definitions;
CREATE POLICY wm_skill_definitions_select ON public.wm_skill_definitions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.wm_members m
      WHERE m.tenant_id = wm_skill_definitions.tenant_id
        AND m.user_id = auth.uid() AND m.status = 'active'
    )
  );

DROP POLICY IF EXISTS wm_member_skills_select ON public.wm_member_skills;
CREATE POLICY wm_member_skills_select ON public.wm_member_skills
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.wm_members m
      WHERE m.tenant_id = wm_member_skills.tenant_id
        AND m.user_id = auth.uid() AND m.status = 'active'
        AND (
          m.id = wm_member_skills.member_id
          OR m.role IN ('owner', 'hr')
          OR wm_private.member_visible(wm_member_skills.tenant_id, wm_member_skills.member_id)
        )
    )
  );

CREATE OR REPLACE FUNCTION public.wm_upsert_skill_definition(
  p_tenant uuid,
  p_name text,
  p_category text DEFAULT 'skill',
  p_requires_expiry boolean DEFAULT false,
  p_expiry_warn_days integer DEFAULT 30
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.wm_members m
    WHERE m.tenant_id = p_tenant AND m.user_id = auth.uid()
      AND m.status = 'active' AND m.role IN ('owner', 'hr')
  ) THEN
    RAISE EXCEPTION '只有企業擁有者或人資可設定技能與證照定義';
  END IF;

  INSERT INTO public.wm_skill_definitions (tenant_id, name, category, requires_expiry, expiry_warn_days)
  VALUES (p_tenant, trim(p_name), COALESCE(p_category, 'skill'), COALESCE(p_requires_expiry, false), COALESCE(p_expiry_warn_days, 30))
  ON CONFLICT (tenant_id, name) DO UPDATE
    SET category = EXCLUDED.category,
        requires_expiry = EXCLUDED.requires_expiry,
        expiry_warn_days = EXCLUDED.expiry_warn_days,
        active = true
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.wm_assign_member_skill(
  p_tenant uuid,
  p_member uuid,
  p_skill uuid,
  p_issued_on date DEFAULT NULL,
  p_expires_on date DEFAULT NULL,
  p_credential_ref text DEFAULT ''
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_actor public.wm_members%ROWTYPE;
  v_skill public.wm_skill_definitions%ROWTYPE;
  v_id uuid;
BEGIN
  SELECT * INTO v_actor FROM public.wm_members
  WHERE tenant_id = p_tenant AND user_id = auth.uid() AND status = 'active'
  LIMIT 1;
  IF NOT FOUND OR v_actor.role NOT IN ('owner', 'hr', 'manager') THEN
    RAISE EXCEPTION '沒有權限設定員工技能與證照';
  END IF;
  IF v_actor.role = 'manager' AND NOT wm_private.member_visible(p_tenant, p_member) THEN
    RAISE EXCEPTION '沒有權限設定非所轄員工的技能與證照';
  END IF;

  SELECT * INTO v_skill FROM public.wm_skill_definitions
  WHERE id = p_skill AND tenant_id = p_tenant AND active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION '找不到本企業的有效技能定義';
  END IF;
  IF v_skill.requires_expiry AND p_expires_on IS NULL THEN
    RAISE EXCEPTION '此證照必須填寫有效期限';
  END IF;

  INSERT INTO public.wm_member_skills (
    tenant_id, member_id, skill_id, issued_on, expires_on, credential_ref, verified_by, verified_at
  ) VALUES (
    p_tenant, p_member, p_skill, p_issued_on, p_expires_on,
    left(COALESCE(p_credential_ref, ''), 80), v_actor.id, now()
  )
  ON CONFLICT (tenant_id, member_id, skill_id) DO UPDATE
    SET issued_on = EXCLUDED.issued_on,
        expires_on = EXCLUDED.expires_on,
        credential_ref = EXCLUDED.credential_ref,
        verified_by = EXCLUDED.verified_by,
        verified_at = now(),
        updated_at = now()
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.wm_upsert_skill_definition(uuid, text, text, boolean, integer) FROM anon, public;
REVOKE ALL ON FUNCTION public.wm_assign_member_skill(uuid, uuid, uuid, date, date, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.wm_upsert_skill_definition(uuid, text, text, boolean, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.wm_assign_member_skill(uuid, uuid, uuid, date, date, text) TO authenticated;
