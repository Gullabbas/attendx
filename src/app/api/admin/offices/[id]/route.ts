import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { officeSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const admin = createAdminClient();
  const { data: existing } = await admin.from("offices").select("company_id").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Office not found." }, { status: 404 });

  const scopeErr = assertAdminCompanyScope(auth.ctx, existing.company_id);
  if (scopeErr) return scopeErr;

  const body = await request.json();
  const parsed = officeSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid office update." },
      { status: 400 }
    );
  }

  if (parsed.data.is_primary) {
    await admin
      .from("offices")
      .update({ is_primary: false })
      .eq("company_id", existing.company_id);
  }

  const { data, error } = await admin.from("offices").update(parsed.data).eq("id", id).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: existing.company_id,
    actorId: auth.ctx.userId,
    action: "office_updated",
    entityType: "office",
    entityId: id,
    details: parsed.data,
  });

  return NextResponse.json({ office: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const admin = createAdminClient();
  const { data: existing } = await admin.from("offices").select("company_id, name").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Office not found." }, { status: 404 });

  const scopeErr = assertAdminCompanyScope(auth.ctx, existing.company_id);
  if (scopeErr) return scopeErr;

  const { error } = await admin.from("offices").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: existing.company_id,
    actorId: auth.ctx.userId,
    action: "office_deleted",
    entityType: "office",
    entityId: id,
    details: { name: existing.name },
  });

  return NextResponse.json({ success: true });
}
