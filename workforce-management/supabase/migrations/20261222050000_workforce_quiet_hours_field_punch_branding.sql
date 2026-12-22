-- PRD HR-ATT-08 / HR-ATT-09 / HR-OPS / OPS-08
-- Notification quiet hours, field-work exception punch annotation (immutable original punch),
-- and per-tenant branding & 5-year legal retention policy configuration.

ALTER TABLE public.wm_tenants
  ADD COLUMN IF NOT EXISTS brand_display_name text NOT NULL DEFAULT '' CHECK (char_length(brand_display_name) <= 80),
  ADD COLUMN IF NOT EXISTS brand_logo_url text NOT NULL DEFAULT '' CHECK (char_length(brand_logo_url) <= 300),
  ADD COLUMN IF NOT EXISTS brand_primary_color text NOT NULL DEFAULT '' CHECK (brand_primary_color = '' OR brand_primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  ADD COLUMN IF NOT EXISTS quiet_hours_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS quiet_hours_start text NOT NULL DEFAULT '22:00' CHECK (quiet_hours_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD COLUMN IF NOT EXISTS quiet_hours_end text NOT NULL DEFAULT '07:00' CHECK (quiet_hours_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  ADD COLUMN IF NOT EXISTS retention_policy_years integer NOT NULL DEFAULT 5 CHECK (retention_policy_years >= 5 AND retention_policy_years <= 20);

ALTER TABLE public.wm_punches
  ADD COLUMN IF NOT EXISTS work_mode text NOT NULL DEFAULT 'onsite' CHECK (work_mode IN ('onsite', 'field_exception')),
  ADD COLUMN IF NOT EXISTS field_site_note text NOT NULL DEFAULT '' CHECK (char_length(field_site_note) <= 200);

CREATE OR REPLACE FUNCTION public.wm_update_tenant_branding_and_quiet_hours(
  p_tenant uuid,
  p_brand_display_name text DEFAULT '',
  p_brand_logo_url text DEFAULT '',
  p_brand_primary_color text DEFAULT '',
  p_quiet_hours_enabled boolean DEFAULT false,
  p_quiet_hours_start text DEFAULT '22:00',
  p_quiet_hours_end text DEFAULT '07:00'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_logo text := trim(COALESCE(p_brand_logo_url, ''));
  v_color text := trim(COALESCE(p_brand_primary_color, ''));
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.wm_members m
    WHERE m.tenant_id = p_tenant AND m.user_id = auth.uid()
      AND m.status = 'active' AND m.role IN ('owner', 'hr')
  ) THEN
    RAISE EXCEPTION '只有企業擁有者或人資可修改品牌與靜音時段設定';
  END IF;

  IF v_logo <> '' AND v_logo !~ '^(https://|\./|/)' THEN
    RAISE EXCEPTION 'LOGO 網址僅接受 HTTPS 或站內相對路徑';
  END IF;
  IF v_color <> '' AND v_color !~ '^#[0-9A-Fa-f]{6}$' THEN
    RAISE EXCEPTION '主色必須為 6 碼十六進位色碼（例如 #1D4ED8）';
  END IF;

  UPDATE public.wm_tenants
  SET brand_display_name = left(trim(COALESCE(p_brand_display_name, '')), 80),
      brand_logo_url = left(v_logo, 300),
      brand_primary_color = v_color,
      quiet_hours_enabled = COALESCE(p_quiet_hours_enabled, false),
      quiet_hours_start = COALESCE(NULLIF(trim(p_quiet_hours_start), ''), '22:00'),
      quiet_hours_end = COALESCE(NULLIF(trim(p_quiet_hours_end), ''), '07:00')
  WHERE id = p_tenant;

  RETURN jsonb_build_object('ok', true, 'tenant_id', p_tenant);
END;
$$;

REVOKE ALL ON FUNCTION public.wm_update_tenant_branding_and_quiet_hours(uuid, text, text, text, boolean, text, text) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.wm_update_tenant_branding_and_quiet_hours(uuid, text, text, text, boolean, text, text) TO authenticated;
