-- ============================================================
-- Migration 009: Shift Editing, Employee Benefits (Probation),
-- Break Hours, Auto Check-Out at Duty Off Time, Short Leaves
-- ============================================================

-- 1. Employee Details: Optional break hours & probation months
ALTER TABLE public.employee_details
  ADD COLUMN IF NOT EXISTS break_minutes INTEGER NOT NULL DEFAULT 0
    CHECK (break_minutes BETWEEN 0 AND 180),
  ADD COLUMN IF NOT EXISTS probation_months INTEGER NOT NULL DEFAULT 3
    CHECK (probation_months BETWEEN 0 AND 60);

-- 2. Attendance Records: Break deduction & auto check-out marker
ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS break_minutes INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS auto_checked_out BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. Leaves: Support fractional short leaves (1 hour = 0.125 day) & probation unpaid flag
ALTER TABLE public.leaves
  ALTER COLUMN days_count TYPE NUMERIC(6,3);

ALTER TABLE public.leaves
  ADD COLUMN IF NOT EXISTS leave_mode TEXT NOT NULL DEFAULT 'full_day'
    CHECK (leave_mode IN ('full_day', 'short_leave')),
  ADD COLUMN IF NOT EXISTS short_leave_hours NUMERIC(4,2)
    CHECK (short_leave_hours IS NULL OR (short_leave_hours > 0 AND short_leave_hours <= 8)),
  ADD COLUMN IF NOT EXISTS short_leave_start_time TIME,
  ADD COLUMN IF NOT EXISTS short_leave_end_time TIME,
  ADD COLUMN IF NOT EXISTS is_probation_unpaid BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Employee Benefits Table (visible from Day 1, auto-allocated after probation)
CREATE TABLE IF NOT EXISTS public.employee_benefits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  benefit_type TEXT NOT NULL DEFAULT 'allowance' CHECK (benefit_type IN ('allowance', 'paid_leave', 'other')),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  unit TEXT NOT NULL DEFAULT 'PKR/month',
  allocation_after_months INTEGER NOT NULL DEFAULT 3 CHECK (allocation_after_months BETWEEN 0 AND 60),
  notes TEXT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_employee_benefits_user_id ON public.employee_benefits(user_id);
CREATE INDEX IF NOT EXISTS idx_employee_benefits_company_id ON public.employee_benefits(company_id);

DROP TRIGGER IF EXISTS trg_employee_benefits_updated_at ON public.employee_benefits;
CREATE TRIGGER trg_employee_benefits_updated_at
  BEFORE UPDATE ON public.employee_benefits
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.employee_benefits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins manage employee benefits" ON public.employee_benefits;
CREATE POLICY "Admins manage employee benefits"
  ON public.employee_benefits FOR ALL
  USING (
    public.is_super_admin()
    OR (
      public.auth_user_role() = 'company_admin'
      AND public.can_access_company(company_id)
    )
  )
  WITH CHECK (
    public.is_super_admin()
    OR (
      public.auth_user_role() = 'company_admin'
      AND public.can_access_company(company_id)
    )
  );

DROP POLICY IF EXISTS "Managers and supervisors read scoped benefits" ON public.employee_benefits;
CREATE POLICY "Managers and supervisors read scoped benefits"
  ON public.employee_benefits FOR SELECT
  USING (
    public.auth_user_role() IN ('manager', 'supervisor')
    AND public.can_access_company(company_id)
  );

DROP POLICY IF EXISTS "Employees read own benefits" ON public.employee_benefits;
CREATE POLICY "Employees read own benefits"
  ON public.employee_benefits FOR SELECT
  USING (
    user_id = auth.uid()
    AND company_id = public.auth_company_id()
  );

-- 5. Update mark_attendance() to deduct optional employee break_minutes on check-out
CREATE OR REPLACE FUNCTION public.mark_attendance(
  p_punch_type TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_accuracy_m DOUBLE PRECISION,
  p_device_fingerprint TEXT DEFAULT NULL,
  p_device_info JSONB DEFAULT '{}'::JSONB,
  p_office_id UUID DEFAULT NULL,
  p_ip_address TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_now TIMESTAMPTZ := NOW();
  v_profile public.profiles%ROWTYPE;
  v_details public.employee_details%ROWTYPE;
  v_company public.companies%ROWTYPE;
  v_rules public.company_rules%ROWTYPE;
  v_office public.offices%ROWTYPE;
  v_shift public.shifts%ROWTYPE;

  v_distance_m DOUBLE PRECISION := NULL;
  v_effective_radius_m INTEGER := 50;
  v_suspicious_flags TEXT[] := ARRAY[]::TEXT[];
  v_is_suspicious BOOLEAN := FALSE;

  v_prev_attempt public.attendance_attempts%ROWTYPE;
  v_jump_dist_m DOUBLE PRECISION;
  v_elapsed_hours DOUBLE PRECISION;
  v_jump_speed_kmh DOUBLE PRECISION;
  v_shared_device_count INTEGER := 0;
  v_bound_device public.devices%ROWTYPE;

  v_local_now TIMESTAMP;
  v_work_date DATE;
  v_shift_start TIMESTAMPTZ;
  v_shift_end TIMESTAMPTZ;
  v_earliest_checkin TIMESTAMPTZ;
  v_latest_checkin TIMESTAMPTZ;
  v_grace_minutes INTEGER := 15;

  v_open_record public.attendance_records%ROWTYPE;
  v_last_session INTEGER := 0;
  v_late_minutes INTEGER := 0;
  v_gross_minutes INTEGER := 0;
  v_break_applied INTEGER := 0;
  v_worked_minutes INTEGER := 0;
  v_overtime_minutes INTEGER := 0;
  v_early_leave_minutes INTEGER := 0;
  v_status public.attendance_status := 'present';
  v_record_id UUID;
  v_failure_reason TEXT := NULL;
  v_mock_flag BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
  END IF;

  IF p_punch_type NOT IN ('check_in', 'check_out') THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid punch type.');
  END IF;

  IF p_lat IS NULL OR p_lng IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lng < -180 OR p_lng > 180 THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid GPS coordinates.');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Employee profile not found.');
  END IF;

  IF v_profile.company_id IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'No company assigned to this account.');
  END IF;

  SELECT * INTO v_company FROM public.companies WHERE id = v_profile.company_id;
  IF NOT FOUND OR NOT v_company.is_active THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Company is inactive.');
  END IF;

  SELECT * INTO v_rules FROM public.company_rules WHERE company_id = v_company.id;
  IF NOT FOUND THEN
    v_rules.allowed_radius_m := 50;
    v_rules.max_gps_accuracy_m := 30;
    v_rules.allow_checkout_anywhere := FALSE;
    v_rules.allow_multiple_sessions := FALSE;
    v_rules.require_device_binding := FALSE;
    v_rules.grace_period_minutes := 15;
    v_rules.half_day_threshold_minutes := 120;
    v_rules.min_full_day_hours := 8.00;
    v_rules.min_half_day_hours := 4.00;
    v_rules.checkin_earliest_minutes_before := 120;
    v_rules.checkin_latest_minutes_after := 360;
    v_rules.max_jump_speed_kmh := 120.00;
  END IF;

  SELECT * INTO v_details FROM public.employee_details WHERE user_id = v_uid;

  IF p_office_id IS NOT NULL THEN
    SELECT * INTO v_office
    FROM public.offices
    WHERE id = p_office_id AND company_id = v_company.id AND is_active = TRUE;
  ELSIF v_details.office_id IS NOT NULL THEN
    SELECT * INTO v_office
    FROM public.offices
    WHERE id = v_details.office_id AND company_id = v_company.id AND is_active = TRUE;
  END IF;

  IF v_office.id IS NULL THEN
    SELECT o.* INTO v_office
    FROM public.offices o
    WHERE o.company_id = v_company.id AND o.is_active = TRUE
    ORDER BY public.haversine_distance_m(p_lat, p_lng, o.lat, o.lng) ASC
    LIMIT 1;
  END IF;

  IF v_office.id IS NULL THEN
    v_failure_reason := 'No active office configured for your company.';
    INSERT INTO public.attendance_attempts (
      company_id, user_id, punch_type, lat, lng, accuracy_m, is_success, failure_reason,
      device_fingerprint, device_info, ip_address, attempted_at
    ) VALUES (
      v_company.id, v_uid, p_punch_type::public.punch_type, p_lat, p_lng, p_accuracy_m,
      FALSE, v_failure_reason, p_device_fingerprint, COALESCE(p_device_info, '{}'::JSONB), p_ip_address, v_now
    );
    RETURN jsonb_build_object('success', FALSE, 'error', v_failure_reason);
  END IF;

  v_distance_m := ROUND(public.haversine_distance_m(p_lat, p_lng, v_office.lat, v_office.lng)::NUMERIC, 2);
  v_effective_radius_m := COALESCE(v_office.radius_m, v_rules.allowed_radius_m, 50);

  v_mock_flag := COALESCE((p_device_info->>'mock_location')::BOOLEAN, FALSE);
  IF v_mock_flag THEN
    v_suspicious_flags := array_append(v_suspicious_flags, 'mock_location_indicator');
  END IF;

  SELECT * INTO v_prev_attempt
  FROM public.attendance_attempts
  WHERE user_id = v_uid
  ORDER BY attempted_at DESC
  LIMIT 1;

  IF FOUND THEN
    IF p_accuracy_m = 0 AND v_prev_attempt.accuracy_m = 0
       AND v_prev_attempt.lat = p_lat AND v_prev_attempt.lng = p_lng THEN
      v_suspicious_flags := array_append(v_suspicious_flags, 'identical_zero_accuracy_coords');
    END IF;

    v_elapsed_hours := EXTRACT(EPOCH FROM (v_now - v_prev_attempt.attempted_at)) / 3600.0;
    IF v_elapsed_hours > 0 AND v_elapsed_hours <= 4.0
       AND v_prev_attempt.lat IS NOT NULL AND v_prev_attempt.lng IS NOT NULL THEN
      v_jump_dist_m := public.haversine_distance_m(v_prev_attempt.lat, v_prev_attempt.lng, p_lat, p_lng);
      v_jump_speed_kmh := (v_jump_dist_m / 1000.0) / GREATEST(v_elapsed_hours, 0.001);
      IF v_jump_dist_m > 1000 AND v_jump_speed_kmh > v_rules.max_jump_speed_kmh THEN
        v_suspicious_flags := array_append(v_suspicious_flags, 'impossible_location_jump');
      END IF;
    END IF;
  END IF;

  IF p_device_fingerprint IS NOT NULL AND length(trim(p_device_fingerprint)) > 0 THEN
    SELECT COUNT(DISTINCT user_id) INTO v_shared_device_count
    FROM public.devices
    WHERE company_id = v_company.id
      AND fingerprint = p_device_fingerprint
      AND user_id <> v_uid;

    IF v_shared_device_count > 0 THEN
      v_suspicious_flags := array_append(v_suspicious_flags, 'shared_device_fingerprint');
    END IF;

    IF v_rules.require_device_binding THEN
      SELECT * INTO v_bound_device
      FROM public.devices
      WHERE user_id = v_uid AND is_bound = TRUE
      LIMIT 1;

      IF FOUND AND v_bound_device.fingerprint <> p_device_fingerprint THEN
        v_suspicious_flags := array_append(v_suspicious_flags, 'unbound_device_mismatch');
        v_is_suspicious := TRUE;
        v_failure_reason := 'This account is bound to another device. Ask your admin to reset device binding.';
        INSERT INTO public.attendance_attempts (
          company_id, user_id, office_id, punch_type, lat, lng, accuracy_m, distance_m,
          is_success, failure_reason, is_suspicious, suspicious_flags,
          device_fingerprint, device_info, ip_address, attempted_at
        ) VALUES (
          v_company.id, v_uid, v_office.id, p_punch_type::public.punch_type, p_lat, p_lng, p_accuracy_m, v_distance_m,
          FALSE, v_failure_reason, TRUE, v_suspicious_flags,
          p_device_fingerprint, COALESCE(p_device_info, '{}'::JSONB), p_ip_address, v_now
        );
        RETURN jsonb_build_object(
          'success', FALSE,
          'error', v_failure_reason,
          'distance_m', v_distance_m,
          'allowed_radius_m', v_effective_radius_m
        );
      END IF;
    END IF;

    INSERT INTO public.devices (
      user_id, company_id, fingerprint, device_name, platform, user_agent, is_bound, last_seen_at
    ) VALUES (
      v_uid,
      v_company.id,
      p_device_fingerprint,
      p_device_info->>'device_name',
      p_device_info->>'platform',
      p_device_info->>'user_agent',
      v_rules.require_device_binding,
      v_now
    )
    ON CONFLICT (user_id, fingerprint) DO UPDATE
      SET last_seen_at = v_now,
          device_name = COALESCE(EXCLUDED.device_name, public.devices.device_name),
          platform = COALESCE(EXCLUDED.platform, public.devices.platform),
          user_agent = COALESCE(EXCLUDED.user_agent, public.devices.user_agent);
  END IF;

  v_is_suspicious := array_length(v_suspicious_flags, 1) IS NOT NULL AND array_length(v_suspicious_flags, 1) > 0;

  IF v_profile.status <> 'active' THEN
    v_failure_reason := 'Your account is ' || v_profile.status::TEXT || '. Contact your administrator.';
  ELSIF v_mock_flag THEN
    v_failure_reason := 'Mock location detected. Disable mock GPS apps and try again.';
  ELSIF 'impossible_location_jump' = ANY(v_suspicious_flags) THEN
    v_failure_reason := 'Impossible location jump detected since last punch. Request rejected.';
  ELSIF p_accuracy_m IS NULL OR p_accuracy_m < 0 OR p_accuracy_m > v_rules.max_gps_accuracy_m THEN
    v_failure_reason := format(
      'GPS accuracy too low (%s m). Maximum allowed accuracy is %s m. Move to an open area and retry.',
      COALESCE(ROUND(p_accuracy_m::NUMERIC, 1)::TEXT, 'unknown'),
      v_rules.max_gps_accuracy_m
    );
  END IF;

  IF v_failure_reason IS NOT NULL THEN
    INSERT INTO public.attendance_attempts (
      company_id, user_id, office_id, punch_type, lat, lng, accuracy_m, distance_m,
      is_success, failure_reason, is_suspicious, suspicious_flags,
      device_fingerprint, device_info, ip_address, attempted_at
    ) VALUES (
      v_company.id, v_uid, v_office.id, p_punch_type::public.punch_type, p_lat, p_lng, p_accuracy_m, v_distance_m,
      FALSE, v_failure_reason, v_is_suspicious, v_suspicious_flags,
      p_device_fingerprint, COALESCE(p_device_info, '{}'::JSONB), p_ip_address, v_now
    );
    RETURN jsonb_build_object(
      'success', FALSE,
      'error', v_failure_reason,
      'distance_m', v_distance_m,
      'allowed_radius_m', v_effective_radius_m,
      'accuracy_m', p_accuracy_m
    );
  END IF;

  IF v_details.shift_id IS NOT NULL THEN
    SELECT * INTO v_shift FROM public.shifts WHERE id = v_details.shift_id AND company_id = v_company.id;
  END IF;
  IF v_shift.id IS NULL THEN
    SELECT * INTO v_shift FROM public.shifts WHERE company_id = v_company.id ORDER BY is_default DESC, created_at ASC LIMIT 1;
  END IF;
  IF v_shift.id IS NULL THEN
    v_shift.start_time := '09:00:00'::TIME;
    v_shift.end_time := '18:00:00'::TIME;
    v_shift.is_overnight := FALSE;
    v_shift.grace_minutes := NULL;
  END IF;

  v_grace_minutes := COALESCE(v_shift.grace_minutes, v_rules.grace_period_minutes, 15);
  v_local_now := v_now AT TIME ZONE COALESCE(v_company.timezone, 'Asia/Karachi');
  v_work_date := v_local_now::DATE;

  IF (v_shift.is_overnight OR v_shift.end_time < v_shift.start_time) AND v_local_now::TIME <= v_shift.end_time THEN
    v_work_date := v_work_date - 1;
  END IF;

  v_shift_start := (v_work_date::TIMESTAMP + v_shift.start_time) AT TIME ZONE COALESCE(v_company.timezone, 'Asia/Karachi');
  IF v_shift.is_overnight OR v_shift.end_time < v_shift.start_time THEN
    v_shift_end := ((v_work_date + 1)::TIMESTAMP + v_shift.end_time) AT TIME ZONE COALESCE(v_company.timezone, 'Asia/Karachi');
  ELSE
    v_shift_end := (v_work_date::TIMESTAMP + v_shift.end_time) AT TIME ZONE COALESCE(v_company.timezone, 'Asia/Karachi');
  END IF;

  v_earliest_checkin := v_shift_start - make_interval(mins => v_rules.checkin_earliest_minutes_before);
  v_latest_checkin := v_shift_start + make_interval(mins => v_rules.checkin_latest_minutes_after);

  IF p_punch_type = 'check_in' THEN
    IF v_distance_m > v_effective_radius_m THEN
      v_failure_reason := format(
        'You are %s m away from %s (allowed radius: %s m).',
        ROUND(v_distance_m)::INTEGER,
        v_office.name,
        v_effective_radius_m
      );
    ELSIF v_now < v_earliest_checkin THEN
      v_failure_reason := format(
        'Check-in window has not opened yet. Earliest check-in is %s minutes before shift start.',
        v_rules.checkin_earliest_minutes_before
      );
    ELSIF v_now > v_latest_checkin THEN
      v_failure_reason := format(
        'Check-in window has closed (%s minutes after shift start). Contact your admin.',
        v_rules.checkin_latest_minutes_after
      );
    ELSE
      SELECT * INTO v_open_record
      FROM public.attendance_records
      WHERE user_id = v_uid AND work_date = v_work_date AND check_out_at IS NULL
      ORDER BY session_number DESC
      LIMIT 1;

      IF FOUND THEN
        v_failure_reason := 'You are already checked in. Please check out first.';
      ELSE
        SELECT COALESCE(MAX(session_number), 0) INTO v_last_session
        FROM public.attendance_records
        WHERE user_id = v_uid AND work_date = v_work_date;

        IF v_last_session > 0 AND NOT v_rules.allow_multiple_sessions THEN
          v_failure_reason := 'Duplicate check-in rejected. Multiple daily sessions are disabled for your company.';
        END IF;
      END IF;
    END IF;

    IF v_failure_reason IS NOT NULL THEN
      INSERT INTO public.attendance_attempts (
        company_id, user_id, office_id, punch_type, lat, lng, accuracy_m, distance_m,
        is_success, failure_reason, is_suspicious, suspicious_flags,
        device_fingerprint, device_info, ip_address, attempted_at
      ) VALUES (
        v_company.id, v_uid, v_office.id, 'check_in', p_lat, p_lng, p_accuracy_m, v_distance_m,
        FALSE, v_failure_reason, v_is_suspicious, v_suspicious_flags,
        p_device_fingerprint, COALESCE(p_device_info, '{}'::JSONB), p_ip_address, v_now
      );
      RETURN jsonb_build_object(
        'success', FALSE,
        'error', v_failure_reason,
        'distance_m', v_distance_m,
        'allowed_radius_m', v_effective_radius_m,
        'office_name', v_office.name
      );
    END IF;

    IF v_last_session = 0 THEN
      v_late_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_shift_start)) / 60.0)::INTEGER);
      IF v_late_minutes > v_rules.half_day_threshold_minutes THEN
        v_status := 'half_day';
      ELSIF v_late_minutes > v_grace_minutes THEN
        v_status := 'late';
      ELSE
        v_status := 'present';
      END IF;
    ELSE
      v_late_minutes := 0;
      v_status := 'present';
    END IF;

    INSERT INTO public.attendance_records (
      company_id, user_id, office_id, shift_id, work_date, session_number,
      check_in_at, check_in_lat, check_in_lng, check_in_distance_m, check_in_accuracy_m,
      status, late_minutes, break_minutes
    ) VALUES (
      v_company.id, v_uid, v_office.id, v_shift.id, v_work_date, v_last_session + 1,
      v_now, p_lat, p_lng, v_distance_m, p_accuracy_m,
      v_status, v_late_minutes, COALESCE(v_details.break_minutes, 0)
    )
    RETURNING id INTO v_record_id;

    INSERT INTO public.attendance_attempts (
      company_id, user_id, office_id, punch_type, lat, lng, accuracy_m, distance_m,
      is_success, is_suspicious, suspicious_flags,
      device_fingerprint, device_info, ip_address, attempted_at
    ) VALUES (
      v_company.id, v_uid, v_office.id, 'check_in', p_lat, p_lng, p_accuracy_m, v_distance_m,
      TRUE, v_is_suspicious, v_suspicious_flags,
      p_device_fingerprint, COALESCE(p_device_info, '{}'::JSONB), p_ip_address, v_now
    );

    IF v_status IN ('late', 'half_day') THEN
      INSERT INTO public.notifications (company_id, user_id, title, message, type, metadata)
      VALUES (
        v_company.id,
        v_uid,
        CASE WHEN v_status = 'half_day' THEN 'Half-day arrival recorded' ELSE 'Late check-in recorded' END,
        format('You checked in %s minutes after shift start at %s.', v_late_minutes, v_office.name),
        'warning',
        jsonb_build_object('attendance_id', v_record_id, 'late_minutes', v_late_minutes)
      );
    END IF;

    RETURN jsonb_build_object(
      'success', TRUE,
      'punch_type', 'check_in',
      'record_id', v_record_id,
      'status', v_status,
      'late_minutes', v_late_minutes,
      'distance_m', v_distance_m,
      'allowed_radius_m', v_effective_radius_m,
      'office_name', v_office.name,
      'timestamp', v_now,
      'work_date', v_work_date
    );

  ELSE
    IF NOT v_rules.allow_checkout_anywhere AND v_distance_m > v_effective_radius_m THEN
      v_failure_reason := format(
        'Check-out must be inside geofence. You are %s m away from %s (allowed: %s m).',
        ROUND(v_distance_m)::INTEGER,
        v_office.name,
        v_effective_radius_m
      );
    ELSE
      SELECT * INTO v_open_record
      FROM public.attendance_records
      WHERE user_id = v_uid
        AND work_date IN (v_work_date, v_work_date - 1)
        AND check_in_at IS NOT NULL
        AND check_out_at IS NULL
      ORDER BY check_in_at DESC
      LIMIT 1;

      IF NOT FOUND THEN
        v_failure_reason := 'No active check-in found to check out from.';
      END IF;
    END IF;

    IF v_failure_reason IS NOT NULL THEN
      INSERT INTO public.attendance_attempts (
        company_id, user_id, office_id, punch_type, lat, lng, accuracy_m, distance_m,
        is_success, failure_reason, is_suspicious, suspicious_flags,
        device_fingerprint, device_info, ip_address, attempted_at
      ) VALUES (
        v_company.id, v_uid, v_office.id, 'check_out', p_lat, p_lng, p_accuracy_m, v_distance_m,
        FALSE, v_failure_reason, v_is_suspicious, v_suspicious_flags,
        p_device_fingerprint, COALESCE(p_device_info, '{}'::JSONB), p_ip_address, v_now
      );
      RETURN jsonb_build_object(
        'success', FALSE,
        'error', v_failure_reason,
        'distance_m', v_distance_m,
        'allowed_radius_m', v_effective_radius_m,
        'office_name', v_office.name
      );
    END IF;

    v_gross_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_open_record.check_in_at)) / 60.0)::INTEGER);
    v_break_applied := CASE WHEN v_gross_minutes >= 240 THEN COALESCE(v_details.break_minutes, 0) ELSE 0 END;
    v_worked_minutes := GREATEST(0, v_gross_minutes - v_break_applied);
    v_overtime_minutes := GREATEST(0, v_worked_minutes - ROUND(v_rules.min_full_day_hours * 60)::INTEGER);
    v_early_leave_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_shift_end - v_now)) / 60.0)::INTEGER);

    v_status := v_open_record.status;
    IF v_worked_minutes < ROUND(v_rules.min_half_day_hours * 60)::INTEGER THEN
      v_status := 'half_day';
    ELSIF v_worked_minutes < ROUND(v_rules.min_full_day_hours * 60)::INTEGER AND v_status = 'present' THEN
      v_status := 'half_day';
    END IF;

    UPDATE public.attendance_records
    SET
      check_out_at = v_now,
      check_out_lat = p_lat,
      check_out_lng = p_lng,
      check_out_distance_m = v_distance_m,
      check_out_accuracy_m = p_accuracy_m,
      break_minutes = v_break_applied,
      worked_minutes = v_worked_minutes,
      overtime_minutes = v_overtime_minutes,
      early_leave_minutes = v_early_leave_minutes,
      status = v_status,
      auto_checked_out = FALSE,
      missing_checkout = FALSE
    WHERE id = v_open_record.id;

    INSERT INTO public.attendance_attempts (
      company_id, user_id, office_id, punch_type, lat, lng, accuracy_m, distance_m,
      is_success, is_suspicious, suspicious_flags,
      device_fingerprint, device_info, ip_address, attempted_at
    ) VALUES (
      v_company.id, v_uid, v_office.id, 'check_out', p_lat, p_lng, p_accuracy_m, v_distance_m,
      TRUE, v_is_suspicious, v_suspicious_flags,
      p_device_fingerprint, COALESCE(p_device_info, '{}'::JSONB), p_ip_address, v_now
    );

    RETURN jsonb_build_object(
      'success', TRUE,
      'punch_type', 'check_out',
      'record_id', v_open_record.id,
      'status', v_status,
      'worked_minutes', v_worked_minutes,
      'break_minutes', v_break_applied,
      'overtime_minutes', v_overtime_minutes,
      'early_leave_minutes', v_early_leave_minutes,
      'distance_m', v_distance_m,
      'allowed_radius_m', v_effective_radius_m,
      'office_name', v_office.name,
      'timestamp', v_now,
      'work_date', v_open_record.work_date
    );
  END IF;
END;
$$;

-- 6. Automatic Check-Out at Shift Duty Off Time (respecting Break Hours & Short Leaves)
CREATE OR REPLACE FUNCTION public.process_auto_checkouts(
  p_target_user_id UUID DEFAULT NULL,
  p_target_company_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rec RECORD;
  v_tz TEXT;
  v_shift public.shifts%ROWTYPE;
  v_rules public.company_rules%ROWTYPE;
  v_short_start TIME;
  v_duty_end TIMESTAMPTZ;
  v_gross_minutes INTEGER;
  v_break_applied INTEGER;
  v_worked_minutes INTEGER;
  v_overtime_minutes INTEGER;
  v_next_status public.attendance_status;
  v_closed_count INTEGER := 0;
BEGIN
  FOR v_rec IN
    SELECT
      ar.id,
      ar.company_id,
      ar.user_id,
      ar.shift_id,
      ar.work_date,
      ar.check_in_at,
      ar.status,
      c.timezone,
      COALESCE(ed.break_minutes, 0) AS emp_break_minutes,
      ed.shift_id AS emp_shift_id
    FROM public.attendance_records ar
    JOIN public.companies c ON c.id = ar.company_id
    LEFT JOIN public.employee_details ed ON ed.user_id = ar.user_id
    WHERE ar.check_in_at IS NOT NULL
      AND ar.check_out_at IS NULL
      AND (p_target_user_id IS NULL OR ar.user_id = p_target_user_id)
      AND (p_target_company_id IS NULL OR ar.company_id = p_target_company_id)
  LOOP
    v_tz := COALESCE(v_rec.timezone, 'Asia/Karachi');

    v_shift.id := NULL;
    IF COALESCE(v_rec.shift_id, v_rec.emp_shift_id) IS NOT NULL THEN
      SELECT * INTO v_shift FROM public.shifts WHERE id = COALESCE(v_rec.shift_id, v_rec.emp_shift_id);
    END IF;
    IF v_shift.id IS NULL THEN
      SELECT * INTO v_shift FROM public.shifts WHERE company_id = v_rec.company_id ORDER BY is_default DESC, created_at ASC LIMIT 1;
    END IF;
    IF v_shift.id IS NULL THEN
      v_shift.start_time := '09:00:00'::TIME;
      v_shift.end_time := '18:00:00'::TIME;
      v_shift.is_overnight := FALSE;
    END IF;

    IF v_shift.is_overnight OR v_shift.end_time < v_shift.start_time THEN
      v_duty_end := ((v_rec.work_date + 1)::TIMESTAMP + v_shift.end_time) AT TIME ZONE v_tz;
    ELSE
      v_duty_end := (v_rec.work_date::TIMESTAMP + v_shift.end_time) AT TIME ZONE v_tz;
    END IF;

    -- Check approved early-departure short leave on that work_date
    SELECT l.short_leave_start_time INTO v_short_start
    FROM public.leaves l
    WHERE l.user_id = v_rec.user_id
      AND l.status = 'approved'
      AND l.leave_mode = 'short_leave'
      AND v_rec.work_date BETWEEN l.start_date AND l.end_date
      AND l.short_leave_start_time IS NOT NULL
    ORDER BY l.short_leave_start_time ASC
    LIMIT 1;

    IF v_short_start IS NOT NULL THEN
      IF v_shift.is_overnight OR v_shift.end_time < v_shift.start_time THEN
        IF v_short_start <= v_shift.end_time THEN
          v_duty_end := LEAST(v_duty_end, ((v_rec.work_date + 1)::TIMESTAMP + v_short_start) AT TIME ZONE v_tz);
        END IF;
      ELSE
        v_duty_end := LEAST(v_duty_end, (v_rec.work_date::TIMESTAMP + v_short_start) AT TIME ZONE v_tz);
      END IF;
    END IF;

    IF v_duty_end < v_rec.check_in_at THEN
      v_duty_end := v_rec.check_in_at;
    END IF;

    IF NOW() >= v_duty_end THEN
      SELECT * INTO v_rules FROM public.company_rules WHERE company_id = v_rec.company_id;
      IF NOT FOUND THEN
        v_rules.min_full_day_hours := 8.00;
        v_rules.min_half_day_hours := 4.00;
      END IF;

      v_gross_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_duty_end - v_rec.check_in_at)) / 60.0)::INTEGER);
      v_break_applied := CASE WHEN v_gross_minutes >= 240 THEN v_rec.emp_break_minutes ELSE 0 END;
      v_worked_minutes := GREATEST(0, v_gross_minutes - v_break_applied);
      v_overtime_minutes := GREATEST(0, v_worked_minutes - ROUND(v_rules.min_full_day_hours * 60)::INTEGER);

      v_next_status := v_rec.status;
      IF v_worked_minutes < ROUND(v_rules.min_half_day_hours * 60)::INTEGER AND v_short_start IS NULL THEN
        v_next_status := 'half_day';
      ELSIF v_worked_minutes < ROUND(v_rules.min_full_day_hours * 60)::INTEGER AND v_next_status = 'present' AND v_short_start IS NULL THEN
        v_next_status := 'half_day';
      END IF;

      UPDATE public.attendance_records
      SET
        check_out_at = v_duty_end,
        break_minutes = v_break_applied,
        worked_minutes = v_worked_minutes,
        overtime_minutes = v_overtime_minutes,
        early_leave_minutes = 0,
        status = v_next_status,
        auto_checked_out = TRUE,
        missing_checkout = FALSE,
        updated_at = NOW()
      WHERE id = v_rec.id;

      INSERT INTO public.notifications (company_id, user_id, title, message, type, metadata)
      VALUES (
        v_rec.company_id,
        v_rec.user_id,
        'Auto Check-Out Completed',
        format(
          'Your attendance day was automatically closed at duty off time (%s).',
          to_char(v_duty_end AT TIME ZONE v_tz, 'HH12:MI AM')
        ),
        'info',
        jsonb_build_object('attendance_id', v_rec.id, 'auto_checked_out', TRUE)
      );

      v_closed_count := v_closed_count + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', TRUE,
    'auto_checked_out', v_closed_count,
    'processed_at', NOW()
  );
END;
$$;

-- 7. Update EOD function to invoke process_auto_checkouts first
CREATE OR REPLACE FUNCTION public.process_daily_attendance_eod(p_target_company_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_auto_res JSONB;
  v_company RECORD;
  v_emp RECORD;
  v_local_now TIMESTAMP;
  v_work_date DATE;
  v_dow INTEGER;
  v_is_holiday BOOLEAN;
  v_is_weekly_off BOOLEAN;
  v_on_leave BOOLEAN;
  v_new_status public.attendance_status;
  v_closed_count INTEGER := 0;
  v_marked_count INTEGER := 0;
BEGIN
  v_auto_res := public.process_auto_checkouts(NULL, p_target_company_id);

  FOR v_company IN
    SELECT c.id, c.timezone, r.weekly_off_days
    FROM public.companies c
    LEFT JOIN public.company_rules r ON r.company_id = c.id
    WHERE c.is_active = TRUE
      AND (p_target_company_id IS NULL OR c.id = p_target_company_id)
  LOOP
    v_local_now := NOW() AT TIME ZONE COALESCE(v_company.timezone, 'Asia/Karachi');
    v_work_date := (v_local_now::DATE - 1);
    v_dow := EXTRACT(DOW FROM v_work_date)::INTEGER;

    UPDATE public.attendance_records
    SET
      missing_checkout = TRUE,
      updated_at = NOW()
    WHERE company_id = v_company.id
      AND work_date <= v_work_date
      AND check_in_at IS NOT NULL
      AND check_out_at IS NULL
      AND missing_checkout = FALSE;

    GET DIAGNOSTICS v_closed_count = ROW_COUNT;

    SELECT EXISTS(
      SELECT 1 FROM public.holidays
      WHERE company_id = v_company.id AND holiday_date = v_work_date
    ) INTO v_is_holiday;

    v_is_weekly_off := v_dow = ANY(COALESCE(v_company.weekly_off_days, ARRAY[0]));

    FOR v_emp IN
      SELECT p.id AS user_id, ed.shift_id
      FROM public.profiles p
      LEFT JOIN public.employee_details ed ON ed.user_id = p.id
      WHERE p.company_id = v_company.id
        AND p.role = 'employee'
        AND p.status = 'active'
        AND COALESCE(ed.joining_date, p.created_at::DATE) <= v_work_date
        AND NOT EXISTS (
          SELECT 1 FROM public.attendance_records ar
          WHERE ar.user_id = p.id AND ar.work_date = v_work_date
        )
    LOOP
      SELECT EXISTS(
        SELECT 1 FROM public.leaves l
        WHERE l.user_id = v_emp.user_id
          AND l.status = 'approved'
          AND l.leave_mode = 'full_day'
          AND v_work_date BETWEEN l.start_date AND l.end_date
      ) INTO v_on_leave;

      IF v_is_holiday THEN
        v_new_status := 'holiday';
      ELSIF v_is_weekly_off THEN
        v_new_status := 'weekly_off';
      ELSIF v_on_leave THEN
        v_new_status := 'on_leave';
      ELSE
        v_new_status := 'absent';
      END IF;

      INSERT INTO public.attendance_records (
        company_id, user_id, shift_id, work_date, session_number, status
      ) VALUES (
        v_company.id, v_emp.user_id, v_emp.shift_id, v_work_date, 1, v_new_status
      )
      ON CONFLICT (user_id, work_date, session_number) DO NOTHING;

      v_marked_count := v_marked_count + 1;
    END LOOP;
  END LOOP;

  RETURN jsonb_build_object(
    'success', TRUE,
    'auto_checked_out', COALESCE((v_auto_res->>'auto_checked_out')::INTEGER, 0),
    'missing_checkouts_flagged', v_closed_count,
    'records_generated', v_marked_count,
    'processed_at', NOW()
  );
END;
$$;

-- 8. Schedule frequent pg_cron auto-checkout sweep (every 15 mins if enabled)
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.unschedule('attendx-auto-checkout')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'attendx-auto-checkout');

    PERFORM cron.schedule(
      'attendx-auto-checkout',
      '*/15 * * * *',
      $cron$SELECT public.process_auto_checkouts();$cron$
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron auto-checkout schedule skipped; server on-demand sync remains active.';
END $do$;
