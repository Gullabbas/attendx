import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";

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
