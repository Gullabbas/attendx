-- ============================================================================
-- AttendX: Migration 004 - Seed Companies, Offices, Rules, Shifts & Holidays
-- Sample companies: AAA Company (Kalma Chowk, Lahore) & BBB Company (Islamabad)
-- Run scripts/seed.mjs afterward to create auth users (1 super_admin + 10 employees).
-- ============================================================================

-- 1. Companies
INSERT INTO public.companies (id, name, slug, address, timezone, is_active)
VALUES
  (
    '11111111-1111-4111-8111-111111111111',
    'AAA Company',
    'aaa-company',
    'Kalma Chowk, Main Boulevard Gulberg, Lahore, Pakistan',
    'Asia/Karachi',
    TRUE
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    'BBB Company',
    'bbb-company',
    'Jinnah Avenue, Blue Area, Islamabad, Pakistan',
    'Asia/Karachi',
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- 2. Company Rules
INSERT INTO public.company_rules (
  company_id, allowed_radius_m, max_gps_accuracy_m, allow_checkout_anywhere,
  allow_multiple_sessions, require_device_binding, grace_period_minutes,
  half_day_threshold_minutes, min_full_day_hours, min_half_day_hours,
  checkin_earliest_minutes_before, checkin_latest_minutes_after,
  weekly_off_days, session_timeout_minutes
)
VALUES
  (
    '11111111-1111-4111-8111-111111111111',
    50, 30, FALSE, FALSE, FALSE, 15, 120, 8.00, 4.00, 120, 360, ARRAY[0], 60
  ),
  (
    '22222222-2222-4222-8222-222222222222',
    60, 30, TRUE, TRUE, FALSE, 10, 120, 8.00, 4.00, 120, 360, ARRAY[0, 6], 60
  )
ON CONFLICT (company_id) DO NOTHING;

-- 3. Offices (Kalma Chowk, Lahore + Gulberg + Blue Area, Islamabad)
INSERT INTO public.offices (id, company_id, name, address, lat, lng, radius_m, is_primary, is_active)
VALUES
  (
    'aaaa1111-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    'Kalma Chowk HQ',
    'Kalma Chowk Flyover, Garden Town / Gulberg III, Lahore',
    31.5043,
    74.3306,
    50,
    TRUE,
    TRUE
  ),
  (
    'aaaa2222-2222-4222-8222-222222222222',
    '11111111-1111-4111-8111-111111111111',
    'Gulberg Tech Hub',
    'MM Alam Road, Gulberg III, Lahore',
    31.5112,
    74.3504,
    75,
    FALSE,
    TRUE
  ),
  (
    'bbbb1111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
    'Blue Area Tower',
    'Plot 18, Jinnah Avenue, Blue Area, Islamabad',
    33.7115,
    73.0613,
    60,
    TRUE,
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Shifts
INSERT INTO public.shifts (id, company_id, name, start_time, end_time, is_overnight, grace_minutes, is_default)
VALUES
  (
    'aaaa9001-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    'Morning Shift (9 AM - 6 PM)',
    '09:00:00',
    '18:00:00',
    FALSE,
    15,
    TRUE
  ),
  (
    'aaaa9002-1111-4111-8111-111111111111',
    '11111111-1111-4111-8111-111111111111',
    'Evening Shift (2 PM - 11 PM)',
    '14:00:00',
    '23:00:00',
    FALSE,
    15,
    FALSE
  ),
  (
    'bbbb9001-2222-4222-8222-222222222222',
    '22222222-2222-4222-8222-222222222222',
    'Standard Shift (9 AM - 5 PM)',
    '09:00:00',
    '17:00:00',
    FALSE,
    10,
    TRUE
  )
ON CONFLICT (id) DO NOTHING;

-- 5. Leave Types
INSERT INTO public.leave_types (company_id, name, code, annual_quota, is_paid, color)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'Annual Leave', 'ANNUAL', 14, TRUE, '#6366f1'),
  ('11111111-1111-4111-8111-111111111111', 'Sick Leave', 'SICK', 10, TRUE, '#06b6d4'),
  ('11111111-1111-4111-8111-111111111111', 'Casual Leave', 'CASUAL', 8, TRUE, '#8b5cf6'),
  ('22222222-2222-4222-8222-222222222222', 'Annual Leave', 'ANNUAL', 15, TRUE, '#6366f1'),
  ('22222222-2222-4222-8222-222222222222', 'Medical Leave', 'SICK', 12, TRUE, '#06b6d4'),
  ('22222222-2222-4222-8222-222222222222', 'Emergency Leave', 'CASUAL', 6, TRUE, '#ec4899')
ON CONFLICT (company_id, code) DO NOTHING;

-- 6. Public Holidays (Sample 2026 dates)
INSERT INTO public.holidays (company_id, name, holiday_date, is_recurring)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'Pakistan Day', '2026-03-23', TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Labour Day', '2026-05-01', TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Independence Day', '2026-08-14', TRUE),
  ('11111111-1111-4111-8111-111111111111', 'Quaid-e-Azam Day', '2026-12-25', TRUE),
  ('22222222-2222-4222-8222-222222222222', 'Pakistan Day', '2026-03-23', TRUE),
  ('22222222-2222-4222-8222-222222222222', 'Independence Day', '2026-08-14', TRUE),
  ('22222222-2222-4222-8222-222222222222', 'Quaid-e-Azam Day', '2026-12-25', TRUE)
ON CONFLICT (company_id, holiday_date) DO NOTHING;
