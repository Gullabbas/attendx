-- ============================================================================
-- AttendX: Migration 006 - Role Permissions & Multi-Company RLS Updates
-- Roles:
--   super_admin : Complete access across all companies & team role management
--   manager     : See all companies + add/edit/remove employees
--   supervisor  : Assigned company only; view employee details & monthly graphs
--   employee    : Own company & own attendance/leaves only
-- ============================================================================

-- 1. Allow both super_admin and manager to span all companies (company_id NULL)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS chk_non_super_admin_has_company;
ALTER TABLE public.profiles
  ADD CONSTRAINT chk_non_super_admin_has_company CHECK (
    role IN ('super_admin', 'manager') OR company_id IS NOT NULL
  );

-- 2. Update RLS helper functions
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role = 'super_admin' FROM public.profiles WHERE id = auth.uid() LIMIT 1), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role IN ('super_admin', 'company_admin') FROM public.profiles WHERE id = auth.uid() LIMIT 1), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_manager_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role IN ('super_admin', 'company_admin', 'manager') FROM public.profiles WHERE id = auth.uid() LIMIT 1), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_portal_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT role IN ('super_admin', 'company_admin', 'manager', 'supervisor') FROM public.profiles WHERE id = auth.uid() LIMIT 1), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.can_access_company(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE((SELECT role IN ('super_admin', 'manager') FROM public.profiles WHERE id = auth.uid() LIMIT 1), FALSE)
    OR (
      target_company_id IS NOT NULL
      AND target_company_id = public.auth_company_id()
    );
$$;

-- 3. Update SELECT policies so manager sees all companies & supervisor sees own company
DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
CREATE POLICY "profiles_select_policy"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.auth_role() IN ('super_admin', 'manager')
    OR (public.auth_role() IN ('company_admin', 'supervisor') AND company_id = public.auth_company_id())
  );

DROP POLICY IF EXISTS "employee_details_select_policy" ON public.employee_details;
CREATE POLICY "employee_details_select_policy"
  ON public.employee_details FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.auth_role() IN ('super_admin', 'manager')
    OR (public.auth_role() IN ('company_admin', 'supervisor') AND company_id = public.auth_company_id())
  );

DROP POLICY IF EXISTS "attendance_records_select_policy" ON public.attendance_records;
CREATE POLICY "attendance_records_select_policy"
  ON public.attendance_records FOR SELECT
  TO authenticated
  USING (
    (user_id = auth.uid() AND company_id = public.auth_company_id())
    OR public.auth_role() IN ('super_admin', 'manager')
    OR (public.auth_role() IN ('company_admin', 'supervisor') AND company_id = public.auth_company_id())
  );

DROP POLICY IF EXISTS "attendance_attempts_select_policy" ON public.attendance_attempts;
CREATE POLICY "attendance_attempts_select_policy"
  ON public.attendance_attempts FOR SELECT
  TO authenticated
  USING (
    (user_id = auth.uid() AND company_id = public.auth_company_id())
    OR public.auth_role() IN ('super_admin', 'manager')
    OR (public.auth_role() IN ('company_admin', 'supervisor') AND company_id = public.auth_company_id())
  );

DROP POLICY IF EXISTS "leaves_select_policy" ON public.leaves;
CREATE POLICY "leaves_select_policy"
  ON public.leaves FOR SELECT
  TO authenticated
  USING (
    (user_id = auth.uid() AND company_id = public.auth_company_id())
    OR public.auth_role() IN ('super_admin', 'manager')
    OR (public.auth_role() IN ('company_admin', 'supervisor') AND company_id = public.auth_company_id())
  );
