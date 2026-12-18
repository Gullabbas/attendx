export type UserRole = "super_admin" | "company_admin" | "manager" | "supervisor" | "employee";
export type EmployeeStatus = "active" | "inactive" | "suspended";
export type AttendanceStatus =
  | "present"
  | "late"
  | "half_day"
  | "absent"
  | "on_leave"
  | "holiday"
  | "weekly_off";
export type PunchType = "check_in" | "check_out";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface Company {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  address: string | null;
  timezone: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CompanyRules {
  id: string;
  company_id: string;
  allowed_radius_m: number;
  max_gps_accuracy_m: number;
  allow_checkout_anywhere: boolean;
  allow_multiple_sessions: boolean;
  require_device_binding: boolean;
  grace_period_minutes: number;
  half_day_threshold_minutes: number;
  min_full_day_hours: number;
  min_half_day_hours: number;
  checkin_earliest_minutes_before: number;
  checkin_latest_minutes_after: number;
  weekly_off_days: number[];
  session_timeout_minutes: number;
  max_jump_speed_kmh: number;
  show_salary_to_manager?: boolean;
  salary_currency?: string;
}

export interface PlatformSettings {
  id: string;
  app_name: string;
  tagline: string;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  default_theme: "light" | "dark" | "system";
  card_radius: "rounded-xl" | "rounded-2xl" | "rounded-3xl";
  glass_intensity: "subtle" | "balanced" | "intense";
  enable_3d_effects: boolean;
  enable_animations: boolean;
  login_bg_style: "mesh" | "aurora" | "minimal";
  dashboard_style?: "crystal_gloss" | "classic_glass";
}

export interface Office {
  id: string;
  company_id: string;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  radius_m: number;
  is_primary: boolean;
  is_active: boolean;
  created_at: string;
}

export interface Shift {
  id: string;
  company_id: string;
  name: string;
  start_time: string;
  end_time: string;
  is_overnight: boolean;
  grace_minutes: number | null;
  is_default: boolean;
}

export interface Profile {
  id: string;
  role: UserRole;
  company_id: string | null;
  full_name: string;
  email: string;
  employee_code: string | null;
  avatar_url: string | null;
  status: EmployeeStatus;
  must_change_password: boolean;
  is_primary_owner?: boolean;
  stored_password?: string | null;
  theme_preference: "light" | "dark" | "system";
  last_active_at: string | null;
  created_at: string;
}

export interface EmployeeDetails {
  user_id: string;
  company_id: string;
  department: string;
  designation: string;
  shift_id: string | null;
  office_id: string | null;
  phone: string | null;
  joining_date: string;
  monthly_salary?: number;
  break_minutes?: number;
  probation_months?: number;
}

export interface EmployeeBenefit {
  id: string;
  company_id: string;
  user_id: string;
  name: string;
  benefit_type: "allowance" | "paid_leave" | "other";
  amount: number;
  unit: string;
  allocation_after_months: number;
  notes: string | null;
  created_at: string;
}

export interface EmployeeWithDetails extends Profile {
  employee_details?: EmployeeDetails | null;
  company?: Pick<Company, "id" | "name" | "logo_url" | "timezone"> | null;
}

export interface AttendanceRecord {
  id: string;
  company_id: string;
  user_id: string;
  office_id: string | null;
  shift_id: string | null;
  work_date: string;
  session_number: number;
  check_in_at: string | null;
  check_out_at: string | null;
  check_in_lat: number | null;
  check_in_lng: number | null;
  check_in_distance_m: number | null;
  check_in_accuracy_m: number | null;
  check_out_lat: number | null;
  check_out_lng: number | null;
  check_out_distance_m: number | null;
  check_out_accuracy_m: number | null;
  status: AttendanceStatus;
  late_minutes: number;
  worked_minutes: number;
  break_minutes?: number;
  overtime_minutes: number;
  early_leave_minutes: number;
  auto_checked_out?: boolean;
  missing_checkout: boolean;
  is_manual_correction: boolean;
  correction_reason: string | null;
  corrected_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceAttempt {
  id: string;
  company_id: string;
  user_id: string;
  office_id: string | null;
  punch_type: PunchType;
  lat: number | null;
  lng: number | null;
  accuracy_m: number | null;
  distance_m: number | null;
  is_success: boolean;
  failure_reason: string | null;
  is_suspicious: boolean;
  suspicious_flags: string[];
  device_fingerprint: string | null;
  device_info: Record<string, unknown>;
  ip_address: string | null;
  attempted_at: string;
}

export interface LeaveType {
  id: string;
  company_id: string;
  name: string;
  code: string;
  annual_quota: number;
  is_paid: boolean;
  color: string;
}

export interface LeaveRequest {
  id: string;
  company_id: string;
  user_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  days_count: number;
  leave_mode?: "full_day" | "short_leave";
  short_leave_hours?: number | null;
  short_leave_start_time?: string | null;
  short_leave_end_time?: string | null;
  is_probation_unpaid?: boolean;
  reason: string;
  status: LeaveStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
}

export interface Holiday {
  id: string;
  company_id: string;
  name: string;
  holiday_date: string;
  is_recurring: boolean;
}

export interface NotificationItem {
  id: string;
  company_id: string | null;
  user_id: string | null;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AuditLog {
  id: string;
  company_id: string | null;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface PasswordResetRequest {
  id: string;
  identifier: string;
  full_name: string;
  role_panel: "management" | "employee";
  company_name: string | null;
  reason: string | null;
  matched_user_id: string | null;
  status: "pending" | "resolved" | "dismissed";
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}
