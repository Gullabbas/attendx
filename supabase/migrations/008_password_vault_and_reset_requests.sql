-- ============================================================
-- Migration 008: Password Vault & Super Admin Reset Requests
-- ============================================================

-- 1. Store AES-256-GCM server-encrypted credentials for authorized Super Admin / Admin viewing
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS encrypted_password_vault TEXT;

-- 2. Password reset requests submitted from Manager/Supervisor/Employee login panels
CREATE TABLE IF NOT EXISTS public.password_reset_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role_panel TEXT NOT NULL CHECK (role_panel IN ('management', 'employee')),
  company_name TEXT,
  reason TEXT,
  matched_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_requests_status_created
  ON public.password_reset_requests(status, created_at DESC);

ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Only Super Admin can manage password reset requests" ON public.password_reset_requests;
CREATE POLICY "Only Super Admin can manage password reset requests"
  ON public.password_reset_requests FOR ALL
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());
