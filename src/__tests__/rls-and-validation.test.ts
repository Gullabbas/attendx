import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  manualCorrectionSchema,
  markAttendanceSchema,
  changePasswordSchema,
  createTeamMemberSchema,
  loginSchema,
  passwordResetRequestSchema,
  updateAdminAccountSchema,
} from "@/lib/validation/schemas";
import { encryptVaultPassword, decryptVaultPassword } from "@/lib/crypto/password-vault";
import { formatClockTime12h } from "@/lib/utils";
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
});
