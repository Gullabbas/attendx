-- ============================================================================
-- AttendX: Migration 007 - Product SaaS Multi-Tenancy, Salary & UI Branding
-- ============================================================================

-- 1. Primary Super Admin lock flag on profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_primary_owner BOOLEAN NOT NULL DEFAULT FALSE;

-- Mark the earliest existing super_admin as the immutable primary owner
WITH first_owner AS (
  SELECT id FROM public.profiles
  WHERE role = 'super_admin'
  ORDER BY created_at ASC
  LIMIT 1
)
UPDATE public.profiles
SET is_primary_owner = TRUE
WHERE id IN (SELECT id FROM first_owner)
  AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE is_primary_owner = TRUE);

-- Trigger to guarantee the primary Super Admin can NEVER be deleted, deactivated, or demoted
CREATE OR REPLACE FUNCTION public.protect_primary_super_admin()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_primary_owner THEN
      RAISE EXCEPTION 'Primary Super Admin cannot be removed from the system.';
    END IF;
    RETURN OLD;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.is_primary_owner THEN
      IF NEW.is_primary_owner IS DISTINCT FROM TRUE THEN
        RAISE EXCEPTION 'Primary Super Admin flag cannot be revoked.';
      END IF;
      IF NEW.role <> 'super_admin' THEN
        RAISE EXCEPTION 'Primary Super Admin role cannot be changed.';
      END IF;
      IF NEW.status <> 'active' THEN
        RAISE EXCEPTION 'Primary Super Admin cannot be deactivated or suspended.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_primary_super_admin ON public.profiles;
CREATE TRIGGER trg_protect_primary_super_admin
  BEFORE UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_primary_super_admin();

-- 2. Employee Salary & Company Salary Visibility Toggle
ALTER TABLE public.employee_details
  ADD COLUMN IF NOT EXISTS monthly_salary NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (monthly_salary >= 0);

ALTER TABLE public.company_rules
  ADD COLUMN IF NOT EXISTS show_salary_to_manager BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS salary_currency TEXT NOT NULL DEFAULT 'PKR';

-- 3. Platform Branding, Theme & Graphic UI Studio (Super Admin controlled)
CREATE TABLE IF NOT EXISTS public.platform_settings (
  id TEXT PRIMARY KEY DEFAULT 'global' CHECK (id = 'global'),
  app_name TEXT NOT NULL DEFAULT 'AttendX',
  tagline TEXT NOT NULL DEFAULT 'Smart Geofenced Workforce Attendance',
  logo_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#4f46e5',
  secondary_color TEXT NOT NULL DEFAULT '#7c3aed',
  accent_color TEXT NOT NULL DEFAULT '#06b6d4',
  default_theme TEXT NOT NULL DEFAULT 'dark' CHECK (default_theme IN ('light', 'dark', 'system')),
  card_radius TEXT NOT NULL DEFAULT 'rounded-3xl' CHECK (card_radius IN ('rounded-xl', 'rounded-2xl', 'rounded-3xl')),
  glass_intensity TEXT NOT NULL DEFAULT 'balanced' CHECK (glass_intensity IN ('subtle', 'balanced', 'intense')),
  enable_3d_effects BOOLEAN NOT NULL DEFAULT TRUE,
  enable_animations BOOLEAN NOT NULL DEFAULT TRUE,
  login_bg_style TEXT NOT NULL DEFAULT 'mesh' CHECK (login_bg_style IN ('mesh', 'aurora', 'minimal')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

INSERT INTO public.platform_settings (id) VALUES ('global')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

-- Everyone (including login page anon/authenticated) can read branding settings
DROP POLICY IF EXISTS "platform_settings_select_all" ON public.platform_settings;
CREATE POLICY "platform_settings_select_all"
  ON public.platform_settings FOR SELECT
  TO anon, authenticated
  USING (TRUE);

-- Only Super Admin can modify global platform UI/branding settings
DROP POLICY IF EXISTS "platform_settings_update_super" ON public.platform_settings;
CREATE POLICY "platform_settings_update_super"
  ON public.platform_settings FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

-- 4. Update can_access_company & policies so company-scoped managers stay inside their company
CREATE OR REPLACE FUNCTION public.can_access_company(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE((SELECT role = 'super_admin' FROM public.profiles WHERE id = auth.uid() LIMIT 1), FALSE)
    OR (
      COALESCE((SELECT role = 'manager' AND company_id IS NULL FROM public.profiles WHERE id = auth.uid() LIMIT 1), FALSE)
    )
    OR (
      target_company_id IS NOT NULL
      AND target_company_id = public.auth_company_id()
    );
$$;

DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
CREATE POLICY "profiles_select_policy"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.auth_role() = 'super_admin'
    OR (public.auth_role() = 'manager' AND (public.auth_company_id() IS NULL OR company_id = public.auth_company_id()))
    OR (public.auth_role() IN ('company_admin', 'supervisor') AND company_id = public.auth_company_id())
  );

DROP POLICY IF EXISTS "employee_details_select_policy" ON public.employee_details;
CREATE POLICY "employee_details_select_policy"
  ON public.employee_details FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.auth_role() = 'super_admin'
    OR (public.auth_role() = 'manager' AND (public.auth_company_id() IS NULL OR company_id = public.auth_company_id()))
    OR (public.auth_role() IN ('company_admin', 'supervisor') AND company_id = public.auth_company_id())
  );

DROP POLICY IF EXISTS "attendance_records_select_policy" ON public.attendance_records;
CREATE POLICY "attendance_records_select_policy"
  ON public.attendance_records FOR SELECT
  TO authenticated
  USING (
    (user_id = auth.uid() AND company_id = public.auth_company_id())
    OR public.auth_role() = 'super_admin'
    OR (public.auth_role() = 'manager' AND (public.auth_company_id() IS NULL OR company_id = public.auth_company_id()))
    OR (public.auth_role() IN ('company_admin', 'supervisor') AND company_id = public.auth_company_id())
  );
