import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { manualCorrectionSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = manualCorrectionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid correction request." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const admin = createAdminClient();

  if (input.record_id) {
    const { data: existing } = await admin
      .from("attendance_records")
      .select("*")
      .eq("id", input.record_id)
      .single();
    if (!existing) {
      return NextResponse.json({ error: "Attendance record not found." }, { status: 404 });
    }
    const scopeErr = assertAdminCompanyScope(auth.ctx, existing.company_id);
    if (scopeErr) return scopeErr;

    const { data: updated, error } = await admin
      .from("attendance_records")
      .update({
        status: input.status,
        check_in_at: input.check_in_at !== undefined ? input.check_in_at : existing.check_in_at,
        check_out_at: input.check_out_at !== undefined ? input.check_out_at : existing.check_out_at,
        late_minutes: input.late_minutes ?? existing.late_minutes,
        worked_minutes: input.worked_minutes ?? existing.worked_minutes,
        missing_checkout: false,
        is_manual_correction: true,
        correction_reason: input.correction_reason,
        corrected_by: auth.ctx.userId,
      })
      .eq("id", input.record_id)
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAuditLog({
      companyId: existing.company_id,
      actorId: auth.ctx.userId,
      action: "attendance_manually_corrected",
      entityType: "attendance_record",
      entityId: input.record_id,
      details: {
        previous_status: existing.status,
        new_status: input.status,
        reason: input.correction_reason,
      },
    });

    await admin.from("notifications").insert({
      company_id: existing.company_id,
      user_id: existing.user_id,
      title: "Attendance record updated",
      message: `Admin adjusted your attendance for ${existing.work_date} to ${input.status.replace("_", " ")}. Reason: ${input.correction_reason}`,
      type: "info",
    });

    return NextResponse.json({ record: updated });
  }

  if (!input.user_id || !input.company_id || !input.work_date) {
    return NextResponse.json(
      { error: "Provide record_id or (user_id, company_id, work_date)." },
      { status: 400 }
    );
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, input.company_id);
  if (scopeErr) return scopeErr;

  let defaultPresentMinutes = 480;
  if (input.status === "present" && input.worked_minutes === undefined) {
    const { data: compRule } = await admin
      .from("company_rules")
      .select("min_full_day_hours")
      .eq("company_id", input.company_id)
      .single();
    defaultPresentMinutes = Math.round(Number(compRule?.min_full_day_hours || 8) * 60);
  }

  const resolvedWorkedMinutes =
    input.worked_minutes !== undefined
      ? input.worked_minutes
      : input.status === "present"
        ? defaultPresentMinutes
        : 0;

  const { data: upserted, error } = await admin
    .from("attendance_records")
    .upsert(
      {
        company_id: input.company_id,
        user_id: input.user_id,
        work_date: input.work_date,
        session_number: 1,
        status: input.status,
        check_in_at: input.check_in_at !== undefined ? input.check_in_at : null,
        check_out_at: input.check_out_at !== undefined ? input.check_out_at : null,
        late_minutes: input.late_minutes ?? 0,
        worked_minutes: resolvedWorkedMinutes,
        missing_checkout: false,
        is_manual_correction: true,
        correction_reason: input.correction_reason,
        corrected_by: auth.ctx.userId,
      },
      { onConflict: "user_id,work_date,session_number" }
    )
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await admin.from("notifications").insert({
    company_id: input.company_id,
    user_id: input.user_id,
    title: `Attendance marked ${input.status.replace("_", " ")}`,
    message: `Super Admin marked your attendance for ${input.work_date} as ${input.status.replace(
      "_",
      " "
    )}. Reason: ${input.correction_reason}`,
    type: input.status === "absent" ? "warning" : "info",
  });

  await writeAuditLog({
    companyId: input.company_id,
    actorId: auth.ctx.userId,
    action: "attendance_manually_created",
    entityType: "attendance_record",
    entityId: upserted.id,
    details: { status: input.status, work_date: input.work_date, reason: input.correction_reason },
  });

  return NextResponse.json({ record: upserted });
}
