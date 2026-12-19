import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(2, "Please enter your username, staff ID, or email.")
    .max(160),
  password: z.string().min(6, "Password must be at least 6 characters."),
  accessPanel: z.enum(["admin", "management", "employee"]).optional(),
});

export const changePasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const companySchema = z.object({
  name: z.string().trim().min(2, "Company name must be at least 2 characters.").max(120),
  address: z.string().trim().max(300).optional().nullable(),
  timezone: z.string().trim().min(3).max(60).default("Asia/Karachi"),
  logo_url: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^https?:\/\//i.test(v) || /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(v),
      "Logo must be a valid image URL or uploaded image."
    )
    .optional()
    .nullable(),
  is_active: z.boolean().optional().default(true),
});

export const officeSchema = z.object({
  company_id: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().max(300).optional().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radius_m: z.number().int().min(10).max(5000).default(50),
  is_primary: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
});

export const companyRulesSchema = z.object({
  company_id: z.string().uuid(),
  allowed_radius_m: z.number().int().min(10).max(5000),
  max_gps_accuracy_m: z.number().int().min(5).max(500),
  allow_checkout_anywhere: z.boolean(),
  allow_multiple_sessions: z.boolean(),
  require_device_binding: z.boolean(),
  grace_period_minutes: z.number().int().min(0).max(180),
  half_day_threshold_minutes: z.number().int().min(15).max(720),
  min_full_day_hours: z.number().min(1).max(24),
  min_half_day_hours: z.number().min(0.5).max(12),
  checkin_earliest_minutes_before: z.number().int().min(0).max(720),
  checkin_latest_minutes_after: z.number().int().min(15).max(720),
  weekly_off_days: z.array(z.number().int().min(0).max(6)),
  session_timeout_minutes: z.number().int().min(5).max(1440),
  max_jump_speed_kmh: z.number().min(20).max(1200).optional(),
  show_salary_to_manager: z.boolean().optional(),
  salary_currency: z.string().trim().min(3).max(6).optional(),
});

export const shiftSchema = z.object({
  company_id: z.string().uuid(),
  name: z.string().trim().min(2).max(100),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  is_overnight: z.boolean().default(false),
  grace_minutes: z.number().int().min(0).max(180).nullable().optional(),
  is_default: z.boolean().optional().default(false),
});

export const updateShiftSchema = shiftSchema
  .omit({ company_id: true })
  .partial()
  .refine((d) => Object.keys(d).length > 0, {
    message: "Provide at least one shift field to update.",
  });

export const createEmployeeSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  employee_code: z.string().trim().max(40).optional().nullable(),
  temporary_password: z.string().min(8, "Temporary password must be at least 8 characters."),
  company_id: z.string().uuid(),
  role: z.enum(["employee", "company_admin"]).default("employee"),
  department: z.string().trim().min(1).max(80).default("General"),
  designation: z.string().trim().min(1).max(80).default("Staff"),
  shift_id: z.string().uuid().optional().nullable(),
  office_id: z.string().uuid().optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  joining_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  monthly_salary: z.number().min(0).max(100000000).optional().default(0),
  break_minutes: z.number().int().min(0).max(180).optional().default(0),
  probation_months: z.number().int().min(0).max(60).optional().default(3),
  avatar_url: z.string().trim().url().optional().nullable().or(z.literal("")),
});

export const updateEmployeeSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  employee_code: z.string().trim().max(40).optional().nullable(),
  company_id: z.string().uuid().optional(),
  status: z.enum(["active", "inactive", "suspended"]).optional(),
  department: z.string().trim().min(1).max(80).optional(),
  designation: z.string().trim().min(1).max(80).optional(),
  shift_id: z.string().uuid().optional().nullable(),
  office_id: z.string().uuid().optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  joining_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  monthly_salary: z.number().min(0).max(100000000).optional(),
  break_minutes: z.number().int().min(0).max(180).optional(),
  probation_months: z.number().int().min(0).max(60).optional(),
  reset_password: z.string().min(8).optional(),
  reset_device_binding: z.boolean().optional(),
});

export const employeeBenefitSchema = z.object({
  name: z.string().trim().min(2, "Benefit name is required.").max(120),
  benefit_type: z.enum(["allowance", "paid_leave", "other"]).default("allowance"),
  amount: z.number().min(0).max(100000000),
  unit: z.string().trim().min(1).max(40).default("PKR/month"),
  allocation_after_months: z.number().int().min(0).max(60).default(3),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const markAttendanceSchema = z.object({
  punch_type: z.enum(["check_in", "check_out"]),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy_m: z.number().min(0).max(10000),
  office_id: z.string().uuid().optional().nullable(),
  device_fingerprint: z.string().max(200).optional().nullable(),
  device_info: z
    .object({
      device_name: z.string().max(120).optional(),
      platform: z.string().max(80).optional(),
      user_agent: z.string().max(400).optional(),
      mock_location: z.boolean().optional(),
    })
    .optional()
    .default({}),
});

export const manualCorrectionSchema = z.object({
  record_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  company_id: z.string().uuid().optional(),
  work_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(["present", "late", "half_day", "absent", "on_leave", "holiday", "weekly_off"]),
  check_in_at: z.string().nullable().optional(),
  check_out_at: z.string().nullable().optional(),
  late_minutes: z.number().int().min(0).optional(),
  worked_minutes: z.number().int().min(0).optional(),
  correction_reason: z.string().trim().min(5, "Correction reason is mandatory (min 5 characters).").max(500),
});

export const leaveRequestSchema = z.object({
  leave_type_id: z.string().uuid(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  leave_mode: z.enum(["full_day", "short_leave"]).optional().default("full_day"),
  short_leave_hours: z.number().min(0.5).max(8).optional().nullable(),
  short_leave_start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().nullable(),
  short_leave_end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().nullable(),
  reason: z.string().trim().min(3, "Please provide a reason.").max(500),
});

export const leaveReviewSchema = z.object({
  status: z.enum(["approved", "rejected"]),
  review_note: z.string().trim().max(400).optional().nullable(),
});

export const holidaySchema = z.object({
  company_id: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  holiday_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  is_recurring: z.boolean().optional().default(false),
});

export const updateAdminAccountSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120).optional(),
    employee_code: z.string().trim().max(40).optional().nullable(),
    email: z.string().trim().email("Please enter a valid email address.").optional(),
    avatar_url: z
      .string()
      .trim()
      .refine(
        (v) => v === "" || /^https?:\/\//i.test(v) || /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(v),
        "Avatar must be a valid image URL or uploaded image."
      )
      .optional()
      .nullable(),
    new_password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .regex(/[A-Z]/, "Include at least one uppercase letter.")
      .regex(/[0-9]/, "Include at least one number.")
      .optional()
      .or(z.literal("")),
  })
  .refine(
    (d) =>
      Boolean(
        d.full_name ||
          d.employee_code !== undefined ||
          d.email ||
          d.avatar_url !== undefined ||
          (d.new_password && d.new_password.length > 0)
      ),
    { message: "Provide at least one field to update." }
  );

export const createTeamMemberSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120),
    email: z.string().trim().email(),
    temporary_password: z.string().min(8, "Password must be at least 8 characters."),
    role: z.enum(["super_admin", "company_admin", "manager", "supervisor"]),
    company_id: z.string().uuid().optional().nullable(),
  })
  .refine(
    (d) => (d.role !== "supervisor" && d.role !== "company_admin") || Boolean(d.company_id),
    {
      message: "Please select an assigned company for this role.",
      path: ["company_id"],
    }
  );

export const updateTeamMemberSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  role: z.enum(["super_admin", "company_admin", "manager", "supervisor"]).optional(),
  company_id: z.string().uuid().optional().nullable(),
  status: z.enum(["active", "inactive", "suspended"]).optional(),
  reset_password: z.string().min(8).optional().or(z.literal("")),
});

export const platformSettingsSchema = z.object({
  app_name: z.string().trim().min(2).max(60),
  tagline: z.string().trim().min(2).max(140),
  logo_url: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^https?:\/\//i.test(v) || /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/i.test(v),
      "Logo must be a valid image URL or uploaded image."
    )
    .optional()
    .nullable(),
  primary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color."),
  secondary_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color."),
  accent_color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid hex color."),
  default_theme: z.enum(["light", "dark", "system"]),
  card_radius: z.enum(["rounded-xl", "rounded-2xl", "rounded-3xl"]),
  glass_intensity: z.enum(["subtle", "balanced", "intense"]),
  enable_3d_effects: z.boolean(),
  enable_animations: z.boolean(),
  login_bg_style: z.enum(["mesh", "aurora", "minimal"]),
  dashboard_style: z.enum(["crystal_gloss", "classic_glass"]).optional().default("crystal_gloss"),
});

export const passwordResetRequestSchema = z.object({
  full_name: z.string().trim().min(2, "Please enter your full name.").max(120),
  identifier: z.string().trim().min(2, "Please enter your email or Staff ID.").max(160),
  role_panel: z.enum(["management", "employee"]),
  company_name: z.string().trim().max(120).optional().nullable(),
  reason: z.string().trim().max(400).optional().nullable(),
});

export const resolvePasswordResetRequestSchema = z.object({
  action: z.enum(["resolve", "dismiss"]),
  new_password: z.string().min(8, "Password must be at least 8 characters.").optional(),
});

export const bulkManualAttendanceSchema = z
  .object({
    user_ids: z.array(z.string().uuid()).min(1, "Select at least one employee.").max(500),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid start date."),
    end_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid end date."),
    status: z.enum(["present", "absent"]),
    worked_minutes: z.number().int().min(0).max(1440).optional(),
    skip_off_days: z.boolean().optional().default(false),
    correction_reason: z
      .string()
      .trim()
      .min(5, "Correction reason is mandatory (min 5 characters).")
      .max(500),
  })
  .refine((d) => d.start_date <= d.end_date, {
    message: "End date must be on or after start date.",
    path: ["end_date"],
  });
