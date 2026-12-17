import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmployeeProfileClient } from "@/components/attendance/EmployeeProfileClient";
import type { EmployeeBenefit, EmployeeDetails } from "@/types/database";

export default async function EmployeeProfilePage() {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();

  const [{ data: details }, { data: benefits }] = await Promise.all([
    supabase
      .from("employee_details")
      .select("*")
      .eq("user_id", ctx.userId)
      .single(),
    supabase
      .from("employee_benefits")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("allocation_after_months", { ascending: true }),
  ]);

  return (
    <EmployeeProfileClient
      profile={ctx.profile}
      details={(details as EmployeeDetails) || null}
      company={ctx.company}
      benefits={(benefits as EmployeeBenefit[]) || []}
    />
  );
}
