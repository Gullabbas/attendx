import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";
import { companyRulesSchema } from "@/lib/validation/schemas";

export async function PUT(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = companyRulesSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path?.length ? `${issue.path.join(".")}: ` : "";
    return NextResponse.json(
      { error: `${field}${issue?.message || "Invalid company rules."}` },
      { status: 400 }
    );
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, parsed.data.company_id);
  if (scopeErr) return scopeErr;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("company_rules")
    .upsert(parsed.data, { onConflict: "company_id" })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: parsed.data.company_id,
    actorId: auth.ctx.userId,
    action: "rules_updated",
    entityType: "company_rules",
    entityId: data.id,
    details: parsed.data,
  });

  return NextResponse.json({ rules: data });
}
