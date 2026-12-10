import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { companySchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const scopeErr = assertAdminCompanyScope(auth.ctx, id);
  if (scopeErr) return scopeErr;

  const body = await request.json();
  const parsed = companySchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("companies")
    .update({
      ...parsed.data,
      logo_url: parsed.data.logo_url === "" ? null : parsed.data.logo_url,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: id,
    actorId: auth.ctx.userId,
    action: "company_updated",
    entityType: "company",
    entityId: id,
    details: parsed.data,
  });

  return NextResponse.json({ company: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  if (auth.ctx.profile.role !== "super_admin") {
    return NextResponse.json({ error: "Only super admins can delete companies." }, { status: 403 });
  }

  const { id } = await context.params;
  const admin = createAdminClient();
  const { error } = await admin.from("companies").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: null,
    actorId: auth.ctx.userId,
    action: "company_deleted",
    entityType: "company",
    entityId: id,
  });

  return NextResponse.json({ success: true });
}
