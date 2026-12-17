import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireApiAuth } from "@/lib/auth/session";
import { isEmployeeInProbation } from "@/lib/attendance/benefits";
import { leaveRequestSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  if (!auth.ctx.profile.company_id) {
    return NextResponse.json({ error: "No company assigned." }, { status: 400 });
  }

  const body = await request.json();
  const parsed = leaveRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid leave request." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const start = new Date(`${input.start_date}T00:00:00Z`);
  const endDateStr = input.leave_mode === "short_leave" ? input.start_date : input.end_date;
  const end = new Date(`${endDateStr}T00:00:00Z`);
  if (end < start) {
    return NextResponse.json(
      { error: "End date must be on or after start date." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const [{ data: rules }, { data: details }, { data: leaveType }, { data: existingLeaves }] =
    await Promise.all([
      supabase
        .from("company_rules")
        .select("min_full_day_hours")
        .eq("company_id", auth.ctx.profile.company_id)
        .single(),
      supabase
        .from("employee_details")
        .select("joining_date, probation_months")
        .eq("user_id", auth.ctx.userId)
        .single(),
      supabase
        .from("leave_types")
        .select("annual_quota, is_paid")
        .eq("id", input.leave_type_id)
        .single(),
      supabase
        .from("leaves")
        .select("days_count")
        .eq("user_id", auth.ctx.userId)
        .eq("leave_type_id", input.leave_type_id)
        .eq("status", "approved"),
    ]);

  const fullDayHours = Math.max(1, Number(rules?.min_full_day_hours || 8));
  const shortHours =
    input.leave_mode === "short_leave" ? Number(input.short_leave_hours || 1) : null;

  const daysCount =
    input.leave_mode === "short_leave" && shortHours
      ? Number((shortHours / fullDayHours).toFixed(3))
      : Math.round((end.getTime() - start.getTime()) / 86400000) + 1;

  const probation = isEmployeeInProbation(
    details?.joining_date,
    details?.probation_months ?? 3,
    input.start_date
  );
  const usedDays = (existingLeaves || []).reduce((sum, l) => sum + Number(l.days_count || 0), 0);
  const remainingDays = Math.max(0, Number(leaveType?.annual_quota || 0) - usedDays);
  const isProbationUnpaid =
    probation.inProbation || !(leaveType?.is_paid ?? true) || remainingDays < daysCount;

  const { data, error } = await supabase
    .from("leaves")
    .insert({
      company_id: auth.ctx.profile.company_id,
      user_id: auth.ctx.userId,
      leave_type_id: input.leave_type_id,
      start_date: input.start_date,
      end_date: endDateStr,
      days_count: daysCount,
      leave_mode: input.leave_mode || "full_day",
      short_leave_hours: shortHours,
      short_leave_start_time:
        input.leave_mode === "short_leave" ? input.short_leave_start_time || null : null,
      short_leave_end_time:
        input.leave_mode === "short_leave" ? input.short_leave_end_time || null : null,
      is_probation_unpaid: isProbationUnpaid,
      reason: input.reason,
      status: "pending",
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ leave: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  if (!body?.id || typeof body.id !== "string") {
    return NextResponse.json({ error: "Leave id is required." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leaves")
    .update({ status: "cancelled" })
    .eq("id", body.id)
    .eq("user_id", auth.ctx.userId)
    .eq("status", "pending")
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ leave: data });
}
