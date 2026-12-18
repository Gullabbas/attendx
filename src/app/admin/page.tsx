import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { syncAutoCheckouts } from "@/lib/attendance/auto-checkout";
import { getPlatformSettings } from "@/lib/platform/settings";
import { getDateStringInZone } from "@/lib/utils";
import { AdminOverviewClient } from "@/components/admin/AdminOverviewClient";
import type { AttendanceStatus, PasswordResetRequest } from "@/types/database";

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

  await syncAutoCheckouts({ companyId });

  const admin = createAdminClient();
  const now = new Date();
  const todayStr = getDateStringInZone(now, "Asia/Karachi");
  const startDateStr = getDateStringInZone(new Date(now.getTime() - 29 * 86400000), "Asia/Karachi");

  let empQuery = admin
    .from("profiles")
    .select(
      "id, full_name, company_id, status, company:companies(id, name, timezone), employee_details(department)"
    )
    .eq("role", "employee")
    .eq("status", "active");
  if (companyId) empQuery = empQuery.eq("company_id", companyId);

  let recQuery = admin
    .from("attendance_records")
    .select(
      "id, user_id, company_id, work_date, check_in_at, check_in_distance_m, status, late_minutes, office:offices(name), company:companies(name, timezone)"
    )
    .gte("work_date", startDateStr)
    .order("check_in_at", { ascending: false });
  if (companyId) recQuery = recQuery.eq("company_id", companyId);

  let leaveQuery = admin
    .from("leaves")
    .select("user_id")
    .eq("status", "approved")
    .lte("start_date", todayStr)
    .gte("end_date", todayStr);
  if (companyId) leaveQuery = leaveQuery.eq("company_id", companyId);

  const isSuperAdmin = ctx.profile.role === "super_admin";
  const isSupervisor = ctx.profile.role === "supervisor";
  let suspQuery = isSupervisor
    ? Promise.resolve({ data: [] as never[] })
    : admin
        .from("attendance_attempts")
        .select(
          "id, punch_type, suspicious_flags, failure_reason, lat, lng, accuracy_m, distance_m, attempted_at, profile:profiles(full_name), company:companies(name)"
        )
        .eq("is_suspicious", true)
        .order("attempted_at", { ascending: false })
        .limit(15);

  if (!isSupervisor && companyId) {
    suspQuery = (suspQuery as unknown as { eq: (col: string, val: string) => typeof suspQuery }).eq(
      "company_id",
      companyId
    );
  }

  const resetReqQuery = isSuperAdmin
    ? admin
        .from("password_reset_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20)
    : Promise.resolve({ data: [] as PasswordResetRequest[] });

  const [
    { data: employees },
    { data: records },
    { data: leavesToday },
    { data: suspicious },
    { data: resetRequests },
    platformSettings,
  ] = await Promise.all([
    empQuery,
    recQuery,
    leaveQuery,
    suspQuery,
    resetReqQuery,
    getPlatformSettings(),
  ]);

  const empList = employees || [];
  const recList = records || [];
  const empMap = new Map(empList.map((e) => [e.id, e]));

  const todayRecords = recList.filter((r) => r.work_date === todayStr);
  const attendedIds = new Set(
    todayRecords
      .filter((r) => r.status === "present" || r.status === "late" || r.status === "half_day")
      .map((r) => r.user_id)
  );
  const manualAbsentIds = new Set(
    todayRecords.filter((r) => r.status === "absent").map((r) => r.user_id)
  );
  const leaveUserIds = new Set((leavesToday || []).map((l) => l.user_id));

  const present = todayRecords.filter((r) => r.status === "present").length;
  const late = todayRecords.filter((r) => r.status === "late" || r.status === "half_day").length;
  const onLeave = empList.filter((e) => leaveUserIds.has(e.id) && !attendedIds.has(e.id)).length;
  const absent = empList.filter(
    (e) => manualAbsentIds.has(e.id) || (!attendedIds.has(e.id) && !leaveUserIds.has(e.id))
  ).length;
  const totalEmployees = empList.length;
  const attendanceRate =
    totalEmployees > 0 ? Math.round(((present + late) / totalEmployees) * 100) : 0;

  const buildTrend = (days: number) => {
    const map = new Map<string, { date: string; present: number; late: number; absent: number }>();
    for (let i = days - 1; i >= 0; i--) {
      const key = getDateStringInZone(new Date(now.getTime() - i * 86400000), "Asia/Karachi");
      map.set(key, { date: key.slice(5), present: 0, late: 0, absent: 0 });
    }
    for (const r of recList) {
      const bucket = map.get(r.work_date);
      if (!bucket) continue;
      if (r.status === "present") bucket.present++;
      else if (r.status === "late" || r.status === "half_day") bucket.late++;
      else if (r.status === "absent") bucket.absent++;
    }
    return Array.from(map.values());
  };

  const trendData7d = buildTrend(7);
  const trendData30d = buildTrend(30);

  const companyMap = new Map<string, { name: string; present: number; late: number; absent: number }>();
  const deptMap = new Map<string, { name: string; present: number; late: number; absent: number }>();

  for (const r of recList) {
    const emp = empMap.get(r.user_id);
    const compObj = Array.isArray(r.company) ? r.company[0] : r.company;
    const compName = compObj?.name || "Company";
    const detailsObj =
      emp && (Array.isArray(emp.employee_details) ? emp.employee_details[0] : emp.employee_details);
    const deptName = detailsObj?.department || "General";

    const cBucket = companyMap.get(compName) || { name: compName, present: 0, late: 0, absent: 0 };
    const dBucket = deptMap.get(deptName) || { name: deptName, present: 0, late: 0, absent: 0 };
    if (r.status === "present") {
      cBucket.present++;
      dBucket.present++;
    } else if (r.status === "late") {
      cBucket.late++;
      dBucket.late++;
    } else if (r.status === "absent") {
      cBucket.absent++;
      dBucket.absent++;
    }
    companyMap.set(compName, cBucket);
    deptMap.set(deptName, dBucket);
  }

  const liveFeed = todayRecords
    .filter((r) => r.check_in_at)
    .slice(0, 20)
    .map((r) => {
      const emp = empMap.get(r.user_id);
      const compObj = Array.isArray(r.company) ? r.company[0] : r.company;
      const offObj = Array.isArray(r.office) ? r.office[0] : r.office;
      const detObj =
        emp && (Array.isArray(emp.employee_details) ? emp.employee_details[0] : emp.employee_details);
      return {
        id: r.id,
        userName: emp?.full_name || "Employee",
        companyName: compObj?.name || "—",
        department: detObj?.department || "General",
        officeName: offObj?.name || "Office",
        status: r.status as AttendanceStatus,
        checkInAt: r.check_in_at,
        lateMinutes: r.late_minutes,
        distanceM: r.check_in_distance_m,
        timezone: compObj?.timezone || "Asia/Karachi",
      };
    });

  const todayRoster = todayRecords.slice(0, 15).map((r) => {
    const emp = empMap.get(r.user_id);
    const compObj = Array.isArray(r.company) ? r.company[0] : r.company;
    const detObj =
      emp && (Array.isArray(emp.employee_details) ? emp.employee_details[0] : emp.employee_details);
    return {
      id: r.id,
      userName: emp?.full_name || "Employee",
      department: detObj?.department || "General",
      checkInAt: r.check_in_at,
      status: r.status as AttendanceStatus,
      timezone: compObj?.timezone || "Asia/Karachi",
    };
  });

  const lateAgg = new Map<
    string,
    { name: string; company: string; lateMinutes: number; lateCount: number }
  >();
  for (const r of recList) {
    if (r.late_minutes > 0) {
      const emp = empMap.get(r.user_id);
      const compObj = Array.isArray(r.company) ? r.company[0] : r.company;
      const prev = lateAgg.get(r.user_id) || {
        name: emp?.full_name || "Employee",
        company: compObj?.name || "—",
        lateMinutes: 0,
        lateCount: 0,
      };
      prev.lateMinutes += r.late_minutes;
      prev.lateCount += 1;
      lateAgg.set(r.user_id, prev);
    }
  }
  const topLateComers = Array.from(lateAgg.values())
    .sort((a, b) => b.lateMinutes - a.lateMinutes)
    .slice(0, 5);

  const absentees = empList
    .filter((e) => manualAbsentIds.has(e.id) || (!attendedIds.has(e.id) && !leaveUserIds.has(e.id)))
    .map((e) => {
      const compObj = Array.isArray(e.company) ? e.company[0] : e.company;
      const detObj = Array.isArray(e.employee_details)
        ? e.employee_details[0]
        : e.employee_details;
      return {
        id: e.id,
        name: e.full_name,
        companyId: e.company_id || "",
        company: compObj?.name || "—",
        department: detObj?.department || "General",
        workDate: todayStr,
        isMarkedAbsent: manualAbsentIds.has(e.id),
      };
    });

  const suspiciousAttempts = (
    (suspicious || []) as Array<{
      id: string;
      punch_type: string;
      suspicious_flags: string[];
      failure_reason: string | null;
      lat: number | null;
      lng: number | null;
      accuracy_m: number | null;
      distance_m: number | null;
      attempted_at: string;
      profile: { full_name: string } | { full_name: string }[] | null;
      company: { name: string } | { name: string }[] | null;
    }>
  ).map((s) => {
    const profObj = Array.isArray(s.profile) ? s.profile[0] : s.profile;
    const compObj = Array.isArray(s.company) ? s.company[0] : s.company;
    return {
      id: s.id,
      userName: profObj?.full_name || "Unknown",
      companyName: compObj?.name || "—",
      punchType: s.punch_type,
      flags: s.suspicious_flags || [],
      failureReason: s.failure_reason,
      lat: s.lat,
      lng: s.lng,
      accuracyM: s.accuracy_m,
      distanceM: s.distance_m,
      attemptedAt: s.attempted_at,
    };
  });

  return (
    <AdminOverviewClient
      adminName={ctx.profile.full_name}
      userRole={ctx.profile.role}
      dashboardStyle={platformSettings.dashboard_style || "crystal_gloss"}
      assignedCompanyName={ctx.company?.name || null}
      selectedCompanyId={companyId}
      totals={{ totalEmployees, present, late, absent, onLeave }}
      attendanceRate={attendanceRate}
      trendData7d={trendData7d}
      trendData30d={trendData30d}
      companyBreakdown={Array.from(companyMap.values())}
      departmentBreakdown={Array.from(deptMap.values())}
      liveFeed={liveFeed}
      todayRoster={todayRoster}
      topLateComers={topLateComers}
      absentees={absentees}
      suspiciousAttempts={suspiciousAttempts}
      resetRequests={(resetRequests as PasswordResetRequest[]) || []}
    />
  );
}
