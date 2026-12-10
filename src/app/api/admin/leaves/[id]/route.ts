import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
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

  const { data: updated, error } = await admin
    .from("leaves")
    .update({
      status: parsed.data.status,
      reviewed_by: auth.ctx.userId,
      reviewed_at: new Date().toISOString(),
      review_note: parsed.data.review_note || null,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await admin.from("notifications").insert({
    company_id: leave.company_id,
    user_id: leave.user_id,
    title: `Leave request ${parsed.data.status}`,
    message: `Your leave (${leave.start_date} to ${leave.end_date}) has been ${parsed.data.status}.${
      parsed.data.review_note ? ` Note: ${parsed.data.review_note}` : ""
    }`,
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
