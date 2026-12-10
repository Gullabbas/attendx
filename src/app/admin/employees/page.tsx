import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies, resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { canManageEmployees } from "@/lib/auth/roles";
import { AdminEmployeesClient, type AdminEmployeeRow } from "@/components/admin/AdminEmployeesClient";
import type { AttendanceRecord, Company, Office, Shift } from "@/types/database";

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
  let attQuery = admin
    .from("attendance_records")
    .select("*")
    .order("work_date", { ascending: false })
    .limit(600);

  if (companyId) {
    offQuery = offQuery.eq("company_id", companyId);
    shiftQuery = shiftQuery.eq("company_id", companyId);
    attQuery = attQuery.eq("company_id", companyId);
  }

  const [{ data: employees }, { data: offices }, { data: shifts }, { data: recentAttendance }] =
    await Promise.all([empQuery, offQuery, shiftQuery, attQuery]);

  return (
    <AdminEmployeesClient
      employees={(employees as AdminEmployeeRow[]) || []}
      companies={companies as Company[]}
      offices={(offices as Office[]) || []}
      shifts={(shifts as Shift[]) || []}
      recentAttendance={(recentAttendance as AttendanceRecord[]) || []}
      canManage={canManageEmployees(ctx.profile.role)}
    />
  );
}
