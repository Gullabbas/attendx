import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { syncAutoCheckouts } from "@/lib/attendance/auto-checkout";
import { CheckInDashboardClient } from "@/components/attendance/CheckInDashboardClient";
import type { AttendanceRecord, CompanyRules, Office, Shift } from "@/types/database";

export default async function EmployeeHomePage() {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();
  const companyId = ctx.profile.company_id;
  const tz = ctx.company?.timezone || "Asia/Karachi";

  // Ensure any past duty-off sessions are automatically checked out before rendering
  await syncAutoCheckouts({ userId: ctx.userId, companyId });

  const todayInZone = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const [{ data: rules }, { data: offices }, { data: details }, { data: records }] =
    await Promise.all([
      companyId
        ? supabase.from("company_rules").select("*").eq("company_id", companyId).single()
        : Promise.resolve({ data: null }),
      companyId
        ? supabase
            .from("offices")
            .select("*")
            .eq("company_id", companyId)
            .eq("is_active", true)
            .order("is_primary", { ascending: false })
        : Promise.resolve({ data: [] }),
      supabase
        .from("employee_details")
        .select("shift_id, office_id, break_minutes")
        .eq("user_id", ctx.userId)
        .single(),
      supabase
        .from("attendance_records")
        .select("*")
        .eq("user_id", ctx.userId)
        .eq("work_date", todayInZone)
        .order("session_number", { ascending: false }),
    ]);

  let shift: Shift | null = null;
  if (details?.shift_id) {
    const { data } = await supabase
      .from("shifts")
      .select("*")
      .eq("id", details.shift_id)
      .single();
    shift = (data as Shift) || null;
  } else if (companyId) {
    const { data } = await supabase
      .from("shifts")
      .select("*")
      .eq("company_id", companyId)
      .order("is_default", { ascending: false })
      .limit(1)
      .single();
    shift = (data as Shift) || null;
  }

  return (
    <CheckInDashboardClient
      company={ctx.company}
      rules={(rules as CompanyRules) || null}
      offices={(offices as Office[]) || []}
      shift={shift}
      todayRecords={(records as AttendanceRecord[]) || []}
      breakMinutes={details?.break_minutes ?? 0}
      serverNowIso={new Date().toISOString()}
    />
  );
}
