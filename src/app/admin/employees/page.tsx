import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies, resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { canManageEmployees, canViewEmployeeSalary } from "@/lib/auth/roles";
import { syncAutoCheckouts } from "@/lib/attendance/auto-checkout";
import { decryptVaultPassword } from "@/lib/crypto/password-vault";
import type { LeaveWithPaidFlag } from "@/lib/attendance/salary";
import { AdminEmployeesClient, type AdminEmployeeRow } from "@/components/admin/AdminEmployeesClient";
import type { AttendanceRecord, Company, CompanyRules, EmployeeBenefit, Holiday, Office, Shift } from "@/types/database";

export default async function AdminEmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/employees" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

  await syncAutoCheckouts({ companyId });

  const admin = createAdminClient();
  const companies = await getScopedCompanies(ctx);

  let empQuery = admin
    .from("profiles")
    .select("*, employee_details(*), company:companies(id, name, timezone)")
    .eq("role", "employee")
    .order("created_at", { ascending: false });
  if (companyId) empQuery = empQuery.eq("company_id", companyId);

  let offQuery = admin.from("offices").select("*").eq("is_active", true);
  let shiftQuery = admin.from("shifts").select("*");
  let rulesQuery = admin
    .from("company_rules")
    .select(
      "company_id, min_full_day_hours, grace_period_minutes, weekly_off_days, show_salary_to_manager, salary_currency"
    );
  let holQuery = admin.from("holidays").select("company_id, holiday_date");
  let attQuery = admin
    .from("attendance_records")
    .select("*")
    .order("work_date", { ascending: false })
    .limit(1000);
  let leaveQuery = admin
    .from("leaves")
    .select("*, leave_type:leave_types(is_paid)")
    .eq("status", "approved")
    .order("start_date", { ascending: false })
    .limit(500);
  let benefitQuery = admin
    .from("employee_benefits")
    .select("*")
    .order("allocation_after_months", { ascending: true });

  if (companyId) {
    offQuery = offQuery.eq("company_id", companyId);
    shiftQuery = shiftQuery.eq("company_id", companyId);
    rulesQuery = rulesQuery.eq("company_id", companyId);
    holQuery = holQuery.eq("company_id", companyId);
    attQuery = attQuery.eq("company_id", companyId);
    leaveQuery = leaveQuery.eq("company_id", companyId);
    benefitQuery = benefitQuery.eq("company_id", companyId);
  }

  const [
    { data: employees },
    { data: offices },
    { data: shifts },
    { data: companyRules },
    { data: holidays },
    { data: recentAttendance },
    { data: approvedLeavesRaw },
    { data: employeeBenefits },
  ] = await Promise.all([
    empQuery,
    offQuery,
    shiftQuery,
    rulesQuery,
    holQuery,
    attQuery,
    leaveQuery,
    benefitQuery,
  ]);

  const approvedLeaves: LeaveWithPaidFlag[] = ((approvedLeavesRaw as Array<Record<string, unknown>>) || []).map(
    (lv) => {
      const ltRaw = lv.leave_type as { is_paid?: boolean } | { is_paid?: boolean }[] | null;
      const lt = Array.isArray(ltRaw) ? ltRaw[0] : ltRaw;
      const clean = { ...lv };
      delete clean.leave_type;
      return {
        ...(clean as unknown as LeaveWithPaidFlag),
        is_paid: lt?.is_paid ?? true,
      };
    }
  );

  const rulesList = (companyRules || []) as Pick<
    CompanyRules,
    | "company_id"
    | "min_full_day_hours"
    | "grace_period_minutes"
    | "weekly_off_days"
    | "show_salary_to_manager"
    | "salary_currency"
  >[];
  const ruleMap = new Map(rulesList.map((r) => [r.company_id, r]));

  const canViewPasswords =
    ctx.profile.role === "super_admin" || ctx.profile.role === "company_admin";

  // Strip salary & password ciphertext server-side unless explicitly permitted by role
  const sanitizedEmployees = (employees || []).map((emp) => {
    const rawEmp = emp as typeof emp & { encrypted_password_vault?: string | null };
    const { encrypted_password_vault, ...empRest } = rawEmp;
    const storedPassword = canViewPasswords ? decryptVaultPassword(encrypted_password_vault) : null;

    const rule = emp.company_id ? ruleMap.get(emp.company_id) : undefined;
    const allowed = canViewEmployeeSalary(ctx.profile.role, rule?.show_salary_to_manager ?? true);
    const baseEmp = { ...empRest, stored_password: storedPassword };
    if (allowed) return baseEmp;

    if (Array.isArray(emp.employee_details)) {
      return {
        ...baseEmp,
        employee_details: emp.employee_details.map((d: Record<string, unknown>) => ({
          ...d,
          monthly_salary: undefined,
        })),
      };
    }
    if (emp.employee_details) {
      return {
        ...baseEmp,
        employee_details: { ...emp.employee_details, monthly_salary: undefined },
      };
    }
    return baseEmp;
  });

  return (
    <AdminEmployeesClient
      employees={sanitizedEmployees as AdminEmployeeRow[]}
      companies={companies as Company[]}
      offices={(offices as Office[]) || []}
      shifts={(shifts as Shift[]) || []}
      companyRules={rulesList}
      holidays={(holidays as Pick<Holiday, "company_id" | "holiday_date">[]) || []}
      recentAttendance={(recentAttendance as AttendanceRecord[]) || []}
      approvedLeaves={approvedLeaves}
      employeeBenefits={(employeeBenefits as EmployeeBenefit[]) || []}
      canManage={canManageEmployees(ctx.profile.role)}
      userRole={ctx.profile.role}
      serverNowIso={new Date().toISOString()}
    />
  );
}
