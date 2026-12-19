import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { canCorrectAttendanceOrLeaves } from "@/lib/auth/roles";
import { syncAutoCheckouts } from "@/lib/attendance/auto-checkout";
import { getDateStringInZone } from "@/lib/utils";
import {
  AdminAttendanceClient,
  type AttendanceRecordRow,
  type AttemptRow,
} from "@/components/admin/AdminAttendanceClient";

export default async function AdminAttendancePage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/attendance" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

  await syncAutoCheckouts({ companyId });

  const admin = createAdminClient();
  let recQuery = admin
    .from("attendance_records")
    .select("*, profile:profiles!user_id(full_name, email), company:companies(name, timezone), office:offices(name)")
    .order("work_date", { ascending: false })
    .limit(500);

  let attQuery = admin
    .from("attendance_attempts")
    .select("*, profile:profiles(full_name), company:companies(name)")
    .order("attempted_at", { ascending: false })
    .limit(150);

  let empQuery = admin
    .from("profiles")
    .select("id, full_name, email, company_id")
    .eq("role", "employee")
    .eq("status", "active")
    .order("full_name", { ascending: true });

  if (companyId) {
    recQuery = recQuery.eq("company_id", companyId);
    attQuery = attQuery.eq("company_id", companyId);
    empQuery = empQuery.eq("company_id", companyId);
  }

  const [{ data: records }, { data: attempts }, { data: employees }] = await Promise.all([
    recQuery,
    attQuery,
    empQuery,
  ]);

  return (
    <AdminAttendanceClient
      records={(records as AttendanceRecordRow[]) || []}
      attempts={(attempts as AttemptRow[]) || []}
      employees={
        (employees as { id: string; full_name: string; email: string; company_id: string }[]) || []
      }
      canCorrect={canCorrectAttendanceOrLeaves(ctx.profile.role)}
      isSuperAdmin={ctx.profile.role === "super_admin"}
      serverNowIso={new Date().toISOString()}
      todayDate={getDateStringInZone(new Date(), "Asia/Karachi")}
    />
  );
}
