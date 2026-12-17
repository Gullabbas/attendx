import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { isEmployeeInProbation } from "@/lib/attendance/benefits";
import { syncAutoCheckouts } from "@/lib/attendance/auto-checkout";
import { formatClockTime12h } from "@/lib/utils";
import { leaveReviewSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const body = await request.json();
  const parsed = leaveReviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid leave decision." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: leave } = await admin.from("leaves").select("*").eq("id", id).single();
  if (!leave) return NextResponse.json({ error: "Leave request not found." }, { status: 404 });

  const scopeErr = assertAdminCompanyScope(auth.ctx, leave.company_id);
  if (scopeErr) return scopeErr;

  let isProbationUnpaid = Boolean(leave.is_probation_unpaid);
  if (parsed.data.status === "approved") {
    const [{ data: details }, { data: leaveType }, { data: approvedSoFar }] = await Promise.all([
      admin
        .from("employee_details")
        .select("joining_date, probation_months")
        .eq("user_id", leave.user_id)
        .single(),
      admin
        .from("leave_types")
        .select("annual_quota, is_paid")
        .eq("id", leave.leave_type_id)
        .single(),
      admin
        .from("leaves")
        .select("days_count")
        .eq("user_id", leave.user_id)
        .eq("leave_type_id", leave.leave_type_id)
        .eq("status", "approved")
        .neq("id", id),
    ]);

    const probation = isEmployeeInProbation(
      details?.joining_date,
      details?.probation_months ?? 3,
      leave.start_date
    );
    const usedDays = (approvedSoFar || []).reduce((sum, r) => sum + Number(r.days_count || 0), 0);
    const remainingDays = Math.max(0, Number(leaveType?.annual_quota || 0) - usedDays);
    isProbationUnpaid =
      probation.inProbation ||
      !(leaveType?.is_paid ?? true) ||
      remainingDays < Number(leave.days_count || 0);
  }

  const { data: updated, error } = await admin
    .from("leaves")
    .update({
      status: parsed.data.status,
      is_probation_unpaid: isProbationUnpaid,
      reviewed_by: auth.ctx.userId,
      reviewed_at: new Date().toISOString(),
      review_note: parsed.data.review_note || null,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  if (parsed.data.status === "approved" && leave.leave_mode === "short_leave") {
    await syncAutoCheckouts({ userId: leave.user_id, companyId: leave.company_id });
  }

  const summaryText =
    leave.leave_mode === "short_leave"
      ? `short leave (${leave.short_leave_hours || 1}h on ${leave.start_date}${
          leave.short_leave_start_time ? ` at ${formatClockTime12h(leave.short_leave_start_time)}` : ""
        })`
      : `leave (${leave.start_date} to ${leave.end_date})`;

  await admin.from("notifications").insert({
    company_id: leave.company_id,
    user_id: leave.user_id,
    title: `Leave request ${parsed.data.status}`,
    message: `Your ${summaryText} has been ${parsed.data.status}.${
      parsed.data.status === "approved" && leave.leave_mode === "short_leave"
        ? isProbationUnpaid
          ? " Unpaid/probation hours will adjust from salary."
          : ` ${leave.short_leave_hours || 1}h deducted from your paid leave balance.`
        : ""
    }${parsed.data.review_note ? ` Note: ${parsed.data.review_note}` : ""}`,
    type: parsed.data.status === "approved" ? "success" : "warning",
    metadata: { leave_id: id },
  });

  await writeAuditLog({
    companyId: leave.company_id,
    actorId: auth.ctx.userId,
    action: `leave_${parsed.data.status}`,
    entityType: "leave",
    entityId: id,
    details: { review_note: parsed.data.review_note },
  });

  return NextResponse.json({ leave: updated });
}
