import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  manualCorrectionSchema,
  markAttendanceSchema,
  changePasswordSchema,
} from "@/lib/validation/schemas";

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
});
