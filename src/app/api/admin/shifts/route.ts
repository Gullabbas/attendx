import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { shiftSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = shiftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid shift data." },
      { status: 400 }
    );
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, parsed.data.company_id);
  if (scopeErr) return scopeErr;

  const admin = createAdminClient();
  if (parsed.data.is_default) {
    await admin.from("shifts").update({ is_default: false }).eq("company_id", parsed.data.company_id);
  }

  const { data, error } = await admin.from("shifts").insert(parsed.data).select().single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: parsed.data.company_id,
    actorId: auth.ctx.userId,
    action: "shift_created",
    entityType: "shift",
    entityId: data.id,
    details: { name: data.name },
  });

  return NextResponse.json({ shift: data }, { status: 201 });
}
