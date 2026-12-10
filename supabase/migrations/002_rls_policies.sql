-- ============================================================================
-- AttendX: Migration 002 - Row Level Security (RLS) Policies
-- Enforces strict multi-company separation and role-based access control.
-- ============================================================================

-- Helper functions (SECURITY DEFINER to avoid infinite recursion on profiles)
CREATE OR REPLACE FUNCTION public.auth_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.auth_company_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT company_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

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

CREATE OR REPLACE FUNCTION public.can_access_company(target_company_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.is_super_admin()
    OR (
      target_company_id IS NOT NULL
      AND target_company_id = public.auth_company_id()
    );
$$;

-- Enable RLS on ALL tables
ALTER TABLE public.companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.company_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shifts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_details ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leave_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_rate_limits ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- companies
-- ----------------------------------------------------------------------------
CREATE POLICY "companies_select_own_or_super"
  ON public.companies FOR SELECT
  TO authenticated
  USING (public.can_access_company(id));

CREATE POLICY "companies_insert_super"
  ON public.companies FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

CREATE POLICY "companies_update_admin"
  ON public.companies FOR UPDATE
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND id = public.auth_company_id()));

CREATE POLICY "companies_delete_super"
  ON public.companies FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- company_rules
-- ----------------------------------------------------------------------------
CREATE POLICY "company_rules_select_own_or_super"
  ON public.company_rules FOR SELECT
  TO authenticated
  USING (public.can_access_company(company_id));

CREATE POLICY "company_rules_manage_admin"
  ON public.company_rules FOR ALL
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- offices
-- ----------------------------------------------------------------------------
CREATE POLICY "offices_select_own_or_super"
  ON public.offices FOR SELECT
  TO authenticated
  USING (public.can_access_company(company_id));

CREATE POLICY "offices_manage_admin"
  ON public.offices FOR ALL
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- shifts
-- ----------------------------------------------------------------------------
CREATE POLICY "shifts_select_own_or_super"
  ON public.shifts FOR SELECT
  TO authenticated
  USING (public.can_access_company(company_id));

CREATE POLICY "shifts_manage_admin"
  ON public.shifts FOR ALL
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- profiles (Employee sees ONLY own profile; Admin sees own company or all if super_admin)
-- ----------------------------------------------------------------------------
CREATE POLICY "profiles_select_policy"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
  );

CREATE POLICY "profiles_update_own_safe"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (
    public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
    OR (
      id = auth.uid()
      AND role = public.auth_role()
      AND company_id IS NOT DISTINCT FROM public.auth_company_id()
    )
  );

-- Note: profile inserts/deletes are performed server-side via service_role when admin creates/deletes employees.
CREATE POLICY "profiles_insert_super"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

CREATE POLICY "profiles_delete_super"
  ON public.profiles FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- ----------------------------------------------------------------------------
-- employee_details
-- ----------------------------------------------------------------------------
CREATE POLICY "employee_details_select_policy"
  ON public.employee_details FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
  );

CREATE POLICY "employee_details_manage_admin"
  ON public.employee_details FOR ALL
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- devices
-- ----------------------------------------------------------------------------
CREATE POLICY "devices_select_policy"
  ON public.devices FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
  );

CREATE POLICY "devices_manage_admin"
  ON public.devices FOR ALL
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- attendance_records (Employees can ONLY SELECT their own records; writes go through mark_attendance RPC or admin)
-- ----------------------------------------------------------------------------
CREATE POLICY "attendance_records_select_policy"
  ON public.attendance_records FOR SELECT
  TO authenticated
  USING (
    (user_id = auth.uid() AND company_id = public.auth_company_id())
    OR public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
  );

CREATE POLICY "attendance_records_manage_admin"
  ON public.attendance_records FOR ALL
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- attendance_attempts (Employees see only own attempts; Admins see own company or all)
-- ----------------------------------------------------------------------------
CREATE POLICY "attendance_attempts_select_policy"
  ON public.attendance_attempts FOR SELECT
  TO authenticated
  USING (
    (user_id = auth.uid() AND company_id = public.auth_company_id())
    OR public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
  );

-- ----------------------------------------------------------------------------
-- leave_types
-- ----------------------------------------------------------------------------
CREATE POLICY "leave_types_select_own_or_super"
  ON public.leave_types FOR SELECT
  TO authenticated
  USING (public.can_access_company(company_id));

CREATE POLICY "leave_types_manage_admin"
  ON public.leave_types FOR ALL
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- leaves
-- ----------------------------------------------------------------------------
CREATE POLICY "leaves_select_policy"
  ON public.leaves FOR SELECT
  TO authenticated
  USING (
    (user_id = auth.uid() AND company_id = public.auth_company_id())
    OR public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
  );

CREATE POLICY "leaves_insert_own"
  ON public.leaves FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND company_id = public.auth_company_id()
    AND status = 'pending'
  );

CREATE POLICY "leaves_update_policy"
  ON public.leaves FOR UPDATE
  TO authenticated
  USING (
    public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
    OR (user_id = auth.uid() AND company_id = public.auth_company_id() AND status = 'pending')
  )
  WITH CHECK (
    public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
    OR (user_id = auth.uid() AND company_id = public.auth_company_id() AND status IN ('pending', 'cancelled'))
  );

-- ----------------------------------------------------------------------------
-- holidays
-- ----------------------------------------------------------------------------
CREATE POLICY "holidays_select_own_or_super"
  ON public.holidays FOR SELECT
  TO authenticated
  USING (public.can_access_company(company_id));

CREATE POLICY "holidays_manage_admin"
  ON public.holidays FOR ALL
  TO authenticated
  USING (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- notifications
-- ----------------------------------------------------------------------------
CREATE POLICY "notifications_select_policy"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
  );

CREATE POLICY "notifications_update_read"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()))
  WITH CHECK (user_id = auth.uid() OR public.is_super_admin() OR (public.is_admin() AND company_id = public.auth_company_id()));

-- ----------------------------------------------------------------------------
-- audit_logs (Admin only)
-- ----------------------------------------------------------------------------
CREATE POLICY "audit_logs_select_admin"
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR (public.is_admin() AND company_id = public.auth_company_id())
  );

-- login_rate_limits has NO authenticated/anon policies; only service_role can read/write it.
