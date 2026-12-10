import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies, resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { canManageEmployees, canViewEmployeeSalary } from "@/lib/auth/roles";
import { AdminEmployeesClient, type AdminEmployeeRow } from "@/components/admin/AdminEmployeesClient";
import type { AttendanceRecord, Company, CompanyRules, Holiday, Office, Shift } from "@/types/database";

export default async function AdminEmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/employees" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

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
    .select("company_id, min_full_day_hours, weekly_off_days, show_salary_to_manager, salary_currency");
  let holQuery = admin.from("holidays").select("company_id, holiday_date");
  let attQuery = admin
    .from("attendance_records")
    .select("*")
    .order("work_date", { ascending: false })
    .limit(1000);

  if (companyId) {
    offQuery = offQuery.eq("company_id", companyId);
    shiftQuery = shiftQuery.eq("company_id", companyId);
    rulesQuery = rulesQuery.eq("company_id", companyId);
    holQuery = holQuery.eq("company_id", companyId);
    attQuery = attQuery.eq("company_id", companyId);
  }

  const [
    { data: employees },
    { data: offices },
    { data: shifts },
    { data: companyRules },
    { data: holidays },
    { data: recentAttendance },
  ] = await Promise.all([empQuery, offQuery, shiftQuery, rulesQuery, holQuery, attQuery]);

  const rulesList = (companyRules || []) as Pick<
    CompanyRules,
    "company_id" | "min_full_day_hours" | "weekly_off_days" | "show_salary_to_manager" | "salary_currency"
  >[];
  const ruleMap = new Map(rulesList.map((r) => [r.company_id, r]));

  // Strip salary server-side if role is supervisor or manager when hidden by Admin
  const sanitizedEmployees = (employees || []).map((emp) => {
    const rule = emp.company_id ? ruleMap.get(emp.company_id) : undefined;
    const allowed = canViewEmployeeSalary(ctx.profile.role, rule?.show_salary_to_manager ?? true);
    if (allowed) return emp;

    if (Array.isArray(emp.employee_details)) {
      return {
        ...emp,
        employee_details: emp.employee_details.map((d: Record<string, unknown>) => ({
          ...d,
          monthly_salary: undefined,
        })),
      };
    }
    if (emp.employee_details) {
      return {
        ...emp,
        employee_details: { ...emp.employee_details, monthly_salary: undefined },
      };
    }
    return emp;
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
      canManage={canManageEmployees(ctx.profile.role)}
      userRole={ctx.profile.role}
    />
  );
}
