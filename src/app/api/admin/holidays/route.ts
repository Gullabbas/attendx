import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { holidaySchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = holidaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid holiday data." },
      { status: 400 }
    );
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, parsed.data.company_id);
  if (scopeErr) return scopeErr;

  const admin = createAdminClient();
  const { data, error } = await admin.from("holidays").insert(parsed.data).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: parsed.data.company_id,
    actorId: auth.ctx.userId,
    action: "holiday_created",
    entityType: "holiday",
    entityId: data.id,
    details: parsed.data,
  });

  return NextResponse.json({ holiday: data }, { status: 201 });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  const id = request.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Holiday id required." }, { status: 400 });

  const admin = createAdminClient();
  const { data: existing } = await admin.from("holidays").select("*").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Holiday not found." }, { status: 404 });

  const scopeErr = assertAdminCompanyScope(auth.ctx, existing.company_id);
  if (scopeErr) return scopeErr;

  const { error } = await admin.from("holidays").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: existing.company_id,
    actorId: auth.ctx.userId,
    action: "holiday_deleted",
    entityType: "holiday",
    entityId: id,
  });

  return NextResponse.json({ success: true });
}
