import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmployeeAttendanceClient } from "@/components/attendance/EmployeeAttendanceClient";
import type { AttendanceRecord } from "@/types/database";

export default async function EmployeeAttendancePage() {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();

  const { data: records } = await supabase
    .from("attendance_records")
    .select("*")
    .eq("user_id", ctx.userId)
    .order("work_date", { ascending: false })
    .limit(180);

  return (
    <EmployeeAttendanceClient
      records={(records as AttendanceRecord[]) || []}
      timezone={ctx.company?.timezone || "Asia/Karachi"}
    />
  );
}
