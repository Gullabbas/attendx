import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { officeSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = officeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid office data." },
      { status: 400 }
    );
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, parsed.data.company_id);
  if (scopeErr) return scopeErr;

  const admin = createAdminClient();
  if (parsed.data.is_primary) {
    await admin
      .from("offices")
      .update({ is_primary: false })
      .eq("company_id", parsed.data.company_id);
  }

  const { data, error } = await admin.from("offices").insert(parsed.data).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: parsed.data.company_id,
    actorId: auth.ctx.userId,
    action: "office_created",
    entityType: "office",
    entityId: data.id,
    details: { name: data.name, lat: data.lat, lng: data.lng, radius_m: data.radius_m },
  });

  return NextResponse.json({ office: data }, { status: 201 });
}
