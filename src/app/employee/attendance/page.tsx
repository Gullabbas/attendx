import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmployeeAttendanceClient } from "@/components/attendance/EmployeeAttendanceClient";
import type { AttendanceRecord } from "@/types/database";

export default async function EmployeeAttendancePage() {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();

  const [{ data: records }, { data: details }] = await Promise.all([
    supabase
      .from("attendance_records")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("work_date", { ascending: false })
      .limit(180),
    supabase
      .from("employee_details")
      .select("break_minutes")
      .eq("user_id", ctx.userId)
      .single(),
  ]);

  return (
    <EmployeeAttendanceClient
      records={(records as AttendanceRecord[]) || []}
      timezone={ctx.company?.timezone || "Asia/Karachi"}
      breakMinutes={details?.break_minutes ?? 0}
      serverNowIso={new Date().toISOString()}
    />
  );
}
