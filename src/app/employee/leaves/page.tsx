import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmployeeLeavesClient } from "@/components/attendance/EmployeeLeavesClient";
import type { LeaveRequest, LeaveType } from "@/types/database";

export default async function EmployeeLeavesPage() {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();

  const [{ data: leaveTypes }, { data: leaves }] = await Promise.all([
    ctx.profile.company_id
      ? supabase.from("leave_types").select("*").eq("company_id", ctx.profile.company_id)
      : Promise.resolve({ data: [] }),
    supabase
      .from("leaves")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false }),
  ]);

  return (
    <EmployeeLeavesClient
      leaveTypes={(leaveTypes as LeaveType[]) || []}
      leaves={(leaves as LeaveRequest[]) || []}
    />
  );
}
