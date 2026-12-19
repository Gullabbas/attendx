import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  bulkManualAttendanceSchema,
  manualCorrectionSchema,
  markAttendanceSchema,
  changePasswordSchema,
  createTeamMemberSchema,
  employeeBenefitSchema,
  loginSchema,
  passwordResetRequestSchema,
  platformSettingsSchema,
  updateAdminAccountSchema,
  updateShiftSchema,
} from "@/lib/validation/schemas";
import { evaluateEmployeeBenefit, isEmployeeInProbation } from "@/lib/attendance/benefits";
import { encryptVaultPassword, decryptVaultPassword } from "@/lib/crypto/password-vault";
import { formatClockTime12h, getEffectiveWorkedMinutes } from "@/lib/utils";
import {
  canAccessAdminPath,
  canEditPlatformDesign,
  canManageEmployees,
  canManageTeamRoles,
  canViewAllCompanies,
  canViewEmployeeSalary,
  doesRoleMatchAccessPanel,
} from "@/lib/auth/roles";
import { calculateMonthlySalary } from "@/lib/attendance/salary";

describe("RLS SQL Migrations & Zod Validation", () => {
  const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");
  const schemaSql = fs.readFileSync(path.join(migrationsDir, "001_schema.sql"), "utf8");
  const rlsSql = fs.readFileSync(path.join(migrationsDir, "002_rls_policies.sql"), "utf8");
  const fnSql = fs.readFileSync(path.join(migrationsDir, "003_functions_and_cron.sql"), "utf8");

  it("enables RLS on every table created in 001_schema.sql", () => {
    const tableMatches = Array.from(
      schemaSql.matchAll(/CREATE TABLE IF NOT EXISTS public\.([a-z_]+)/g)
    ).map((m) => m[1]);

    expect(tableMatches.length).toBeGreaterThanOrEqual(14);

    for (const table of tableMatches) {
      expect(rlsSql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
    }
  });

  it("enforces company_id isolation in RLS policies", () => {
    expect(rlsSql).toContain("can_access_company");
    expect(rlsSql).toContain("company_id = public.auth_company_id()");
    expect(rlsSql).toContain("user_id = auth.uid() AND company_id = public.auth_company_id()");
  });

  it("defines server-side Haversine, mark_attendance, and EOD pg_cron functions", () => {
    expect(fnSql).toContain("CREATE OR REPLACE FUNCTION public.haversine_distance_m");
    expect(fnSql).toContain("CREATE OR REPLACE FUNCTION public.mark_attendance");
    expect(fnSql).toContain("CREATE OR REPLACE FUNCTION public.process_daily_attendance_eod");
    expect(fnSql).toContain("cron.schedule");
  });

  it("validates attendance punch, manual correction, and password schemas", () => {
    expect(
      markAttendanceSchema.safeParse({
        punch_type: "check_in",
        lat: 31.5043,
        lng: 74.3306,
        accuracy_m: 12,
      }).success
    ).toBe(true);

    expect(
      markAttendanceSchema.safeParse({
        punch_type: "check_in",
        lat: 200,
        lng: 74.3306,
        accuracy_m: 12,
      }).success
    ).toBe(false);

    expect(
      manualCorrectionSchema.safeParse({
        status: "present",
        correction_reason: "ok",
      }).success
    ).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        newPassword: "StrongPassword1",
        confirmPassword: "StrongPassword1",
      }).success
    ).toBe(true);
  });

  it("enforces Admin, Manager, Supervisor, and Employee role permissions", () => {
    expect(canViewAllCompanies("super_admin")).toBe(true);
    expect(canViewAllCompanies("manager")).toBe(true);
    expect(canViewAllCompanies("supervisor")).toBe(false);

    expect(canManageEmployees("super_admin")).toBe(true);
    expect(canManageEmployees("manager")).toBe(true);
    expect(canManageEmployees("supervisor")).toBe(false);

    expect(canManageTeamRoles("super_admin")).toBe(true);
    expect(canManageTeamRoles("manager")).toBe(false);
    expect(canManageTeamRoles("supervisor")).toBe(false);

    expect(canAccessAdminPath("manager", "/admin/employees")).toBe(true);
    expect(canAccessAdminPath("manager", "/admin/companies")).toBe(false);
    expect(canAccessAdminPath("supervisor", "/admin")).toBe(true);
    expect(canAccessAdminPath("supervisor", "/admin/employees")).toBe(true);
    expect(canAccessAdminPath("supervisor", "/admin/leaves")).toBe(false);
    expect(canAccessAdminPath("employee", "/admin")).toBe(false);

    expect(
      createTeamMemberSchema.safeParse({
        full_name: "Supervisor One",
        email: "sup@aaa.pk",
        temporary_password: "Password123",
        role: "supervisor",
        company_id: null,
      }).success
    ).toBe(false);

    expect(
      updateAdminAccountSchema.safeParse({
        email: "newadmin@attendx.app",
        new_password: "NewPassword1",
      }).success
    ).toBe(true);
  });

  it("calculates working-hours salary and enforces manager salary visibility", () => {
    // Dec 2026 has 31 days; Sundays (0) = Dec 6, 13, 20, 27 (4 days) -> 27 working days
    // 27 * 8h = 216 expected hours. Base 108,000 => 500/hr. 180h worked => 90,000.
    const sal = calculateMonthlySalary({
      monthlySalary: 108000,
      workedMinutes: 180 * 60,
      year: 2026,
      monthOneIndexed: 12,
      minFullDayHours: 8,
      weeklyOffDays: [0],
    });
    expect(sal.workingDaysInMonth).toBe(27);
    expect(sal.expectedMonthlyHours).toBe(216);
    expect(sal.hourlyRate).toBe(500);
    expect(sal.calculatedSalary).toBe(90000);

    expect(canEditPlatformDesign("super_admin")).toBe(true);
    expect(canEditPlatformDesign("company_admin")).toBe(false);
    expect(canViewEmployeeSalary("super_admin", false)).toBe(true);
    expect(canViewEmployeeSalary("company_admin", false)).toBe(true);
    expect(canViewEmployeeSalary("manager", true)).toBe(true);
    expect(canViewEmployeeSalary("manager", false)).toBe(false);
    expect(canViewEmployeeSalary("supervisor", true)).toBe(false);
  });

  it("validates access-panel login rules and staff ID/email identifiers", () => {
    expect(doesRoleMatchAccessPanel("super_admin", "admin")).toBe(true);
    expect(doesRoleMatchAccessPanel("company_admin", "admin")).toBe(true);
    expect(doesRoleMatchAccessPanel("employee", "admin")).toBe(false);

    expect(doesRoleMatchAccessPanel("manager", "management")).toBe(true);
    expect(doesRoleMatchAccessPanel("supervisor", "management")).toBe(true);
    expect(doesRoleMatchAccessPanel("super_admin", "management")).toBe(false);

    expect(doesRoleMatchAccessPanel("employee", "employee")).toBe(true);
    expect(doesRoleMatchAccessPanel("manager", "employee")).toBe(false);

    expect(
      loginSchema.safeParse({
        email: "ADMIN-001",
        password: "Password123",
        accessPanel: "admin",
      }).success
    ).toBe(true);

    expect(
      loginSchema.safeParse({
        email: "emp@aaa.pk",
        password: "Password123",
        accessPanel: "employee",
      }).success
    ).toBe(true);
  });

  it("formats 24h clock strings to 12-hour AM/PM, validates reset requests, and encrypts vault passwords", () => {
    expect(formatClockTime12h("14:00:00")).toBe("02:00 PM");
    expect(formatClockTime12h("09:00")).toBe("09:00 AM");
    expect(formatClockTime12h("00:15")).toBe("12:15 AM");
    expect(formatClockTime12h("12:30")).toBe("12:30 PM");

    const cipher = encryptVaultPassword("SecretPass@99");
    expect(cipher).toBeTruthy();
    expect(cipher).not.toContain("SecretPass@99");
    expect(decryptVaultPassword(cipher)).toBe("SecretPass@99");

    expect(
      passwordResetRequestSchema.safeParse({
        full_name: "Ali Raza",
        identifier: "AAA-101",
        role_panel: "employee",
      }).success
    ).toBe(true);

    expect(
      passwordResetRequestSchema.safeParse({
        full_name: "Admin User",
        identifier: "admin@attendx.app",
        role_panel: "admin",
      }).success
    ).toBe(false);
  });

  it("evaluates employee benefits probation auto-allocation, daily per-hour salary deductions, and shift updates", () => {
    const probationCheck = isEmployeeInProbation("2026-11-01", 3, "2026-12-17");
    expect(probationCheck.inProbation).toBe(true);
    expect(probationCheck.completionDate).toBe("2027-02-01");

    const postProbation = isEmployeeInProbation("2026-08-01", 3, "2026-12-17");
    expect(postProbation.inProbation).toBe(false);

    const medicalPending = evaluateEmployeeBenefit(
      {
        id: "b1",
        company_id: "c1",
        user_id: "u1",
        name: "Medical Allowance",
        benefit_type: "allowance",
        amount: 15000,
        unit: "PKR/month",
        allocation_after_months: 3,
        notes: null,
        created_at: "2026-11-01T00:00:00Z",
      },
      "2026-11-01",
      "2026-12-17"
    );
    expect(medicalPending.isAllocated).toBe(false);
    expect(medicalPending.unlockDate).toBe("2027-02-01");

    const fuelActive = evaluateEmployeeBenefit(
      {
        ...medicalPending,
        name: "Fuel Allowance",
      },
      "2026-08-01",
      "2026-12-17"
    );
    expect(fuelActive.isAllocated).toBe(true);

    // Daily salary & deductions test:
    // Dec 2026 (27 working days) * 8h = 216h; Base 108,000 => 500/hr, 4,000/day
    // Day 1: 7h worked, 1h late => 8h scheduled - 1h late = 7h (3,500), Late deduction 500
    // Day 2: 7h worked, 1h probation unpaid short leave => 8h - 1h unpaid = 7h (3,500), Unpaid deduction 500
    // Day 3: 7h worked, 1h paid short leave (post-probation) => 8h (4,000), 0 deduction
    const detailed = calculateMonthlySalary({
      monthlySalary: 108000,
      workedMinutes: 21 * 60,
      year: 2026,
      monthOneIndexed: 12,
      minFullDayHours: 8,
      weeklyOffDays: [0],
      gracePeriodMinutes: 15,
      attendanceRecords: [
        {
          id: "r1",
          company_id: "c1",
          user_id: "u1",
          office_id: null,
          shift_id: null,
          work_date: "2026-12-01",
          session_number: 1,
          check_in_at: null,
          check_out_at: null,
          check_in_lat: null,
          check_in_lng: null,
          check_in_distance_m: null,
          check_in_accuracy_m: null,
          check_out_lat: null,
          check_out_lng: null,
          check_out_distance_m: null,
          check_out_accuracy_m: null,
          status: "late",
          late_minutes: 60,
          worked_minutes: 420,
          break_minutes: 60,
          overtime_minutes: 0,
          early_leave_minutes: 0,
          missing_checkout: false,
          is_manual_correction: false,
          correction_reason: null,
          corrected_by: null,
          created_at: "",
          updated_at: "",
        },
        {
          id: "r2",
          company_id: "c1",
          user_id: "u1",
          office_id: null,
          shift_id: null,
          work_date: "2026-12-02",
          session_number: 1,
          check_in_at: null,
          check_out_at: null,
          check_in_lat: null,
          check_in_lng: null,
          check_in_distance_m: null,
          check_in_accuracy_m: null,
          check_out_lat: null,
          check_out_lng: null,
          check_out_distance_m: null,
          check_out_accuracy_m: null,
          status: "present",
          late_minutes: 0,
          worked_minutes: 420,
          break_minutes: 0,
          overtime_minutes: 0,
          early_leave_minutes: 60,
          missing_checkout: false,
          is_manual_correction: false,
          correction_reason: null,
          corrected_by: null,
          created_at: "",
          updated_at: "",
        },
        {
          id: "r3",
          company_id: "c1",
          user_id: "u1",
          office_id: null,
          shift_id: null,
          work_date: "2026-12-03",
          session_number: 1,
          check_in_at: null,
          check_out_at: null,
          check_in_lat: null,
          check_in_lng: null,
          check_in_distance_m: null,
          check_in_accuracy_m: null,
          check_out_lat: null,
          check_out_lng: null,
          check_out_distance_m: null,
          check_out_accuracy_m: null,
          status: "present",
          late_minutes: 0,
          worked_minutes: 420,
          break_minutes: 0,
          overtime_minutes: 0,
          early_leave_minutes: 60,
          missing_checkout: false,
          is_manual_correction: false,
          correction_reason: null,
          corrected_by: null,
          created_at: "",
          updated_at: "",
        },
      ],
      approvedLeaves: [
        {
          id: "l1",
          company_id: "c1",
          user_id: "u1",
          leave_type_id: "lt1",
          start_date: "2026-12-02",
          end_date: "2026-12-02",
          days_count: 0.125,
          leave_mode: "short_leave",
          short_leave_hours: 1,
          is_probation_unpaid: true,
          is_paid: true,
          reason: "Early out in probation",
          status: "approved",
          reviewed_by: null,
          reviewed_at: null,
          review_note: null,
          created_at: "",
        },
        {
          id: "l2",
          company_id: "c1",
          user_id: "u1",
          leave_type_id: "lt1",
          start_date: "2026-12-03",
          end_date: "2026-12-03",
          days_count: 0.125,
          leave_mode: "short_leave",
          short_leave_hours: 1,
          is_probation_unpaid: false,
          is_paid: true,
          reason: "Paid short leave",
          status: "approved",
          reviewed_by: null,
          reviewed_at: null,
          review_note: null,
          created_at: "",
        },
      ],
    });

    expect(detailed.lateHours).toBe(1);
    expect(detailed.lateDeduction).toBe(500);
    expect(detailed.unpaidLeaveHours).toBe(1);
    expect(detailed.unpaidLeaveDeduction).toBe(500);
    expect(detailed.paidLeaveHours).toBe(1);
    expect(detailed.calculatedSalary).toBe(11000); // 3,500 + 3,500 + 4,000

    expect(updateShiftSchema.safeParse({ name: "Updated Day Shift", end_time: "20:00" }).success).toBe(true);
    expect(
      employeeBenefitSchema.safeParse({
        name: "Fuel Allowance",
        benefit_type: "allowance",
        amount: 8000,
        unit: "PKR/month",
        allocation_after_months: 3,
      }).success
    ).toBe(true);

    // Live active checked-in worked minutes calculation (prevents 0h 00m glitch while on seat)
    const liveShortSpan = getEffectiveWorkedMinutes(
      {
        check_in_at: "2026-12-18T06:05:00.000Z", // 11:05 AM PKT
        check_out_at: null,
        worked_minutes: 0,
        break_minutes: 60,
      },
      Date.parse("2026-12-18T08:51:00.000Z"), // 01:51 PM PKT (166 mins elapsed)
      60
    );
    expect(liveShortSpan).toBe(166);

    const liveFiveHourSpan = getEffectiveWorkedMinutes(
      {
        check_in_at: "2026-12-18T06:05:00.000Z", // 11:05 AM PKT
        check_out_at: null,
        worked_minutes: 0,
        break_minutes: 60,
      },
      Date.parse("2026-12-18T11:20:00.000Z"), // 04:20 PM PKT (5h 15m elapsed -> exact 315m live, no mid-shift break deduction)
      60
    );
    expect(liveFiveHourSpan).toBe(315);

    expect(
      platformSettingsSchema.safeParse({
        app_name: "AttendX",
        tagline: "Smart Attendance",
        primary_color: "#4f46e5",
        secondary_color: "#7c3aed",
        accent_color: "#06b6d4",
        default_theme: "light",
        card_radius: "rounded-3xl",
        glass_intensity: "balanced",
        enable_3d_effects: true,
        enable_animations: true,
        login_bg_style: "mesh",
        dashboard_style: "crystal_gloss",
      }).success
    ).toBe(true);

    expect(
      bulkManualAttendanceSchema.safeParse({
        user_ids: [
          "11111111-1111-4111-8111-111111111111",
          "22222222-2222-4222-8222-222222222222",
        ],
        start_date: "2026-12-01",
        end_date: "2026-12-15",
        status: "present",
        worked_minutes: 480,
        skip_off_days: true,
        correction_reason: "Bulk attendance backfill for last 15 days",
      }).success
    ).toBe(true);

    expect(
      bulkManualAttendanceSchema.safeParse({
        user_ids: ["11111111-1111-4111-8111-111111111111"],
        start_date: "2026-12-15",
        end_date: "2026-12-01",
        status: "absent",
        correction_reason: "Reversed date range check",
      }).success
    ).toBe(false);
  });
});
