import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmployeeLeavesClient } from "@/components/attendance/EmployeeLeavesClient";
import type { LeaveRequest, LeaveType } from "@/types/database";

export default async function EmployeeLeavesPage() {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();

  const [{ data: leaveTypes }, { data: leaves }, { data: details }, { data: rules }] =
    await Promise.all([
      ctx.profile.company_id
        ? supabase.from("leave_types").select("*").eq("company_id", ctx.profile.company_id)
        : Promise.resolve({ data: [] }),
      supabase
        .from("leaves")
        .select("*")
        .eq("user_id", ctx.userId)
        .order("created_at", { ascending: false }),
      supabase
        .from("employee_details")
        .select("joining_date, probation_months")
        .eq("user_id", ctx.userId)
        .single(),
      ctx.profile.company_id
        ? supabase
            .from("company_rules")
            .select("min_full_day_hours")
            .eq("company_id", ctx.profile.company_id)
            .single()
        : Promise.resolve({ data: null }),
    ]);

  return (
    <EmployeeLeavesClient
      leaveTypes={(leaveTypes as LeaveType[]) || []}
      leaves={(leaves as LeaveRequest[]) || []}
      joiningDate={details?.joining_date || null}
      probationMonths={details?.probation_months ?? 3}
      minFullDayHours={Number(rules?.min_full_day_hours || 8)}
    />
  );
}
