import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { updateShiftSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const admin = createAdminClient();
  const { data: existing } = await admin.from("shifts").select("*").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Shift not found." }, { status: 404 });

  const scopeErr = assertAdminCompanyScope(auth.ctx, existing.company_id);
  if (scopeErr) return scopeErr;

  const body = await request.json();
  const parsed = updateShiftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid shift data." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (input.is_default) {
    await admin
      .from("shifts")
      .update({ is_default: false })
      .eq("company_id", existing.company_id)
      .neq("id", id);
  }

  const { data: shift, error } = await admin
    .from("shifts")
    .update(input)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: existing.company_id,
    actorId: auth.ctx.userId,
    action: "shift_updated",
    entityType: "shift",
    entityId: id,
    details: input,
  });

  return NextResponse.json({ shift });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const admin = createAdminClient();
  const { data: existing } = await admin.from("shifts").select("company_id, name").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Shift not found." }, { status: 404 });

  const scopeErr = assertAdminCompanyScope(auth.ctx, existing.company_id);
  if (scopeErr) return scopeErr;

  const { error } = await admin.from("shifts").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: existing.company_id,
    actorId: auth.ctx.userId,
    action: "shift_deleted",
    entityType: "shift",
    entityId: id,
    details: { name: existing.name },
  });

  return NextResponse.json({ success: true });
}
