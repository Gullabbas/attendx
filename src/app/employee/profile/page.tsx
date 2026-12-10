import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmployeeProfileClient } from "@/components/attendance/EmployeeProfileClient";
import type { EmployeeDetails } from "@/types/database";

export default async function EmployeeProfilePage() {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();

  const { data: details } = await supabase
    .from("employee_details")
    .select("*")
    .eq("user_id", ctx.userId)
    .single();

  return (
    <EmployeeProfileClient
      profile={ctx.profile}
      details={(details as EmployeeDetails) || null}
      company={ctx.company}
    />
  );
}
