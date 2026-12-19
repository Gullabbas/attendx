import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { bulkManualAttendanceSchema } from "@/lib/validation/schemas";

function enumerateDates(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  if (auth.ctx.profile.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only Super Admin can bulk mark employee attendance." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const parsed = bulkManualAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid bulk attendance payload." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const dateList = enumerateDates(input.start_date, input.end_date);
  if (dateList.length === 0 || dateList.length > 62) {
    return NextResponse.json(
      { error: "Date range must be between 1 and 62 days." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const uniqueUserIds = Array.from(new Set(input.user_ids));

  const { data: employees, error: empErr } = await admin
    .from("profiles")
    .select("id, full_name, company_id, role")
    .in("id", uniqueUserIds)
    .eq("role", "employee");

  if (empErr) {
    return NextResponse.json({ error: empErr.message }, { status: 400 });
  }
  if (!employees || employees.length === 0) {
    return NextResponse.json({ error: "No valid active employees found." }, { status: 404 });
  }

  const companyIds = Array.from(
    new Set(employees.map((e) => e.company_id).filter((id): id is string => Boolean(id)))
  );
  for (const cid of companyIds) {
    const scopeErr = assertAdminCompanyScope(auth.ctx, cid);
    if (scopeErr) return scopeErr;
  }

  const [{ data: rulesRows }, { data: holidayRows }] = await Promise.all([
    admin
      .from("company_rules")
      .select("company_id, min_full_day_hours, weekly_off_days")
      .in("company_id", companyIds),
    input.skip_off_days
      ? admin
          .from("holidays")
          .select("company_id, holiday_date")
          .in("company_id", companyIds)
          .gte("holiday_date", input.start_date)
          .lte("holiday_date", input.end_date)
      : Promise.resolve({ data: [] as { company_id: string; holiday_date: string }[] }),
  ]);

  const ruleMap = new Map(
    (rulesRows || []).map((r) => [
      r.company_id,
      {
        minFullDayHours: Number(r.min_full_day_hours || 8),
        weeklyOffDays: (r.weekly_off_days || [0]) as number[],
      },
    ])
  );

  const holidayMap = new Map<string, Set<string>>();
  for (const h of holidayRows || []) {
    const set = holidayMap.get(h.company_id) || new Set<string>();
    set.add(h.holiday_date);
    holidayMap.set(h.company_id, set);
  }

  const upsertRows: Array<{
    company_id: string;
    user_id: string;
    work_date: string;
    session_number: number;
    status: "present" | "absent";
    check_in_at: null;
    check_out_at: null;
    late_minutes: number;
    worked_minutes: number;
    missing_checkout: boolean;
    is_manual_correction: boolean;
    correction_reason: string;
    corrected_by: string;
  }> = [];

  const markedDatesByEmployee = new Map<string, string[]>();

  for (const emp of employees) {
    if (!emp.company_id) continue;
    const rule = ruleMap.get(emp.company_id) || { minFullDayHours: 8, weeklyOffDays: [0] };
    const holidays = holidayMap.get(emp.company_id);
    const workedMinutes =
      input.status === "present"
        ? input.worked_minutes !== undefined
          ? input.worked_minutes
          : Math.round(rule.minFullDayHours * 60)
        : 0;

    for (const dateStr of dateList) {
      if (input.skip_off_days) {
        const dow = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
        if (rule.weeklyOffDays.includes(dow) || holidays?.has(dateStr)) {
          continue;
        }
      }

      upsertRows.push({
        company_id: emp.company_id,
        user_id: emp.id,
        work_date: dateStr,
        session_number: 1,
        status: input.status,
        check_in_at: null,
        check_out_at: null,
        late_minutes: 0,
        worked_minutes: workedMinutes,
        missing_checkout: false,
        is_manual_correction: true,
        correction_reason: input.correction_reason,
        corrected_by: auth.ctx.userId,
      });

      const empDates = markedDatesByEmployee.get(emp.id) || [];
      empDates.push(dateStr);
      markedDatesByEmployee.set(emp.id, empDates);
    }
  }

  if (upsertRows.length === 0) {
    return NextResponse.json(
      {
        error:
          "No working dates matched in the selected range (all dates are weekly off days or holidays).",
      },
      { status: 400 }
    );
  }

  const chunkSize = 250;
  for (let i = 0; i < upsertRows.length; i += chunkSize) {
    const chunk = upsertRows.slice(i, i + chunkSize);
    const { error } = await admin
      .from("attendance_records")
      .upsert(chunk, { onConflict: "user_id,work_date,session_number" });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  }

  const statusLabel = input.status === "present" ? "Present" : "Absent";
  const rangeLabel =
    input.start_date === input.end_date
      ? input.start_date
      : `${input.start_date} to ${input.end_date}`;

  const notificationRows = employees
    .filter((emp) => emp.company_id && (markedDatesByEmployee.get(emp.id)?.length || 0) > 0)
    .map((emp) => {
      const count = markedDatesByEmployee.get(emp.id)?.length || 0;
      return {
        company_id: emp.company_id!,
        user_id: emp.id,
        title: `Attendance marked ${statusLabel}`,
        message:
          count === 1
            ? `Super Admin marked your attendance for ${markedDatesByEmployee.get(emp.id)![0]} as ${statusLabel}. Reason: ${input.correction_reason}`
            : `Super Admin marked your attendance as ${statusLabel} for ${count} day(s) (${rangeLabel}). Reason: ${input.correction_reason}`,
        type: input.status === "absent" ? "warning" : "info",
      };
    });

  if (notificationRows.length > 0) {
    await admin.from("notifications").insert(notificationRows);
  }

  for (const cid of companyIds) {
    const companyRecords = upsertRows.filter((r) => r.company_id === cid);
    if (companyRecords.length === 0) continue;
    await writeAuditLog({
      companyId: cid,
      actorId: auth.ctx.userId,
      action: "attendance_bulk_marked",
      entityType: "attendance_record",
      details: {
        status: input.status,
        start_date: input.start_date,
        end_date: input.end_date,
        skip_off_days: input.skip_off_days,
        employees_count: new Set(companyRecords.map((r) => r.user_id)).size,
        records_count: companyRecords.length,
        reason: input.correction_reason,
      },
    });
  }

  return NextResponse.json({
    count: upsertRows.length,
    employees_count: notificationRows.length,
    days_count: dateList.length,
    start_date: input.start_date,
    end_date: input.end_date,
  });
}
