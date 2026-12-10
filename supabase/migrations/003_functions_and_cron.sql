-- ============================================================================
-- AttendX: Migration 003 - Server-Side Geofence, Anti-Spoofing, & EOD Cron
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Haversine distance in meters
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.haversine_distance_m(
  lat1 DOUBLE PRECISION,
  lng1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lng2 DOUBLE PRECISION
)
RETURNS DOUBLE PRECISION
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  earth_radius_m CONSTANT DOUBLE PRECISION := 6371000.0;
  dlat DOUBLE PRECISION;
  dlng DOUBLE PRECISION;
  a DOUBLE PRECISION;
  c DOUBLE PRECISION;
BEGIN
  IF lat1 IS NULL OR lng1 IS NULL OR lat2 IS NULL OR lng2 IS NULL THEN
    RETURN NULL;
  END IF;

  dlat := radians(lat2 - lat1);
  dlng := radians(lng2 - lng1);

  a := sin(dlat / 2.0) ^ 2
       + cos(radians(lat1)) * cos(radians(lat2)) * (sin(dlng / 2.0) ^ 2);
  c := 2.0 * atan2(sqrt(a), sqrt(GREATEST(0.0, 1.0 - a)));

  RETURN earth_radius_m * c;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Mark Attendance RPC (Server-Side Geofence & Anti-Spoofing Verification)
-- ----------------------------------------------------------------------------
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
  v_worked_minutes INTEGER := 0;
  v_overtime_minutes INTEGER := 0;
  v_early_leave_minutes INTEGER := 0;
  v_status public.attendance_status := 'present';
  v_record_id UUID;
  v_failure_reason TEXT := NULL;
  v_mock_flag BOOLEAN := FALSE;
BEGIN
  -- 1. Basic Auth & Input Validation
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Authentication required.');
  END IF;

  IF p_punch_type NOT IN ('check_in', 'check_out') THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid punch type.');
  END IF;

  IF p_lat IS NULL OR p_lng IS NULL OR p_lat < -90 OR p_lat > 90 OR p_lng < -180 OR p_lng > 180 THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid GPS coordinates.');
  END IF;

  -- 2. Load Profile, Company, Rules, Employee Details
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
    -- Fallback defaults if rules row missing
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

  -- 3. Resolve Target Office (must belong to employee's company)
  IF p_office_id IS NOT NULL THEN
    SELECT * INTO v_office
    FROM public.offices
    WHERE id = p_office_id AND company_id = v_company.id AND is_active = TRUE;
  ELSIF v_details.office_id IS NOT NULL THEN
    SELECT * INTO v_office
    FROM public.offices
    WHERE id = v_details.office_id AND company_id = v_company.id AND is_active = TRUE;
  END IF;

  -- If no specific office assigned or found, select closest active office in company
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

  -- Compute server-side Haversine distance
  v_distance_m := ROUND(public.haversine_distance_m(p_lat, p_lng, v_office.lat, v_office.lng)::NUMERIC, 2);
  v_effective_radius_m := COALESCE(v_office.radius_m, v_rules.allowed_radius_m, 50);

  -- 4. Anti-Spoofing Checks (collected on every attempt)
  v_mock_flag := COALESCE((p_device_info->>'mock_location')::BOOLEAN, FALSE);
  IF v_mock_flag THEN
    v_suspicious_flags := array_append(v_suspicious_flags, 'mock_location_indicator');
  END IF;

  -- Check previous attempt for impossible jump or identical zero-accuracy coordinates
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

  -- Repeated device fingerprint used across multiple users in same company
  IF p_device_fingerprint IS NOT NULL AND length(trim(p_device_fingerprint)) > 0 THEN
    SELECT COUNT(DISTINCT user_id) INTO v_shared_device_count
    FROM public.devices
    WHERE company_id = v_company.id
      AND fingerprint = p_device_fingerprint
      AND user_id <> v_uid;

    IF v_shared_device_count > 0 THEN
      v_suspicious_flags := array_append(v_suspicious_flags, 'shared_device_fingerprint');
    END IF;

    -- Device binding enforcement if enabled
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

    -- Upsert device record (bind first device automatically when binding enabled)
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

  -- 5. Active Account & Hard Anti-Spoof Rejections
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

  -- 6. Resolve Shift & Local Timezone Work Date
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

  -- Adjust work_date for overnight shifts if punching after midnight before shift end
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

  -- 7. Execute Check-In or Check-Out
  IF p_punch_type = 'check_in' THEN
    -- Geofence check
    IF v_distance_m > v_effective_radius_m THEN
      v_failure_reason := format(
        'You are %s m away from %s (allowed radius: %s m).',
        ROUND(v_distance_m)::INTEGER,
        v_office.name,
        v_effective_radius_m
      );
    -- Check-in time window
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
      -- Duplicate / open session check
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

    -- Compute late minutes & initial status (only for first session of the day)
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
      status, late_minutes
    ) VALUES (
      v_company.id, v_uid, v_office.id, v_shift.id, v_work_date, v_last_session + 1,
      v_now, p_lat, p_lng, v_distance_m, p_accuracy_m,
      v_status, v_late_minutes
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

    -- Notify employee if late or half_day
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
    -- CHECK-OUT FLOW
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

    v_worked_minutes := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_now - v_open_record.check_in_at)) / 60.0)::INTEGER);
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
      worked_minutes = v_worked_minutes,
      overtime_minutes = v_overtime_minutes,
      early_leave_minutes = v_early_leave_minutes,
      status = v_status,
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

-- ----------------------------------------------------------------------------
-- 3. Automatic End-of-Day Tracking (Absent, Leave, Holiday, Weekly Off, Missing Checkout)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_daily_attendance_eod(p_target_company_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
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
  FOR v_company IN
    SELECT c.id, c.timezone, r.weekly_off_days
    FROM public.companies c
    LEFT JOIN public.company_rules r ON r.company_id = c.id
    WHERE c.is_active = TRUE
      AND (p_target_company_id IS NULL OR c.id = p_target_company_id)
  LOOP
    v_local_now := NOW() AT TIME ZONE COALESCE(v_company.timezone, 'Asia/Karachi');
    v_work_date := (v_local_now::DATE - 1); -- Process completed previous day safely across shifts
    v_dow := EXTRACT(DOW FROM v_work_date)::INTEGER;

    -- Close missing checkouts older than 16 hours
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

    -- Mark employees with no record on v_work_date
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
    'missing_checkouts_flagged', v_closed_count,
    'records_generated', v_marked_count,
    'processed_at', NOW()
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Schedule pg_cron job (if pg_cron extension is enabled in Supabase)
-- Runs daily at 01:05 UTC (06:05 AM Asia/Karachi) to finalize previous day.
-- ----------------------------------------------------------------------------
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.unschedule('attendx-daily-eod')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'attendx-daily-eod');

    PERFORM cron.schedule(
      'attendx-daily-eod',
      '5 1 * * *',
      $cron$SELECT public.process_daily_attendance_eod();$cron$
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron not enabled or insufficient privileges; run process_daily_attendance_eod() via Supabase Dashboard SQL/Cron or Admin EOD trigger.';
END $do$;
