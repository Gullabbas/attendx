import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertAdminCompanyScope, requireApiAdmin, writeAuditLog } from "@/lib/auth/session";

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json().catch(() => ({}));
  const companyId = typeof body?.company_id === "string" && body.company_id !== "all"
    ? body.company_id
    : null;

  if (auth.ctx.profile.role === "company_admin") {
    const scopeErr = assertAdminCompanyScope(auth.ctx, companyId || auth.ctx.profile.company_id);
    if (scopeErr) return scopeErr;
  }

  const admin = createAdminClient();
  const targetCompany =
    auth.ctx.profile.role === "company_admin" ? auth.ctx.profile.company_id : companyId;

  const { data, error } = await admin.rpc("process_daily_attendance_eod", {
    p_target_company_id: targetCompany,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    companyId: targetCompany,
    actorId: auth.ctx.userId,
    action: "eod_job_triggered",
    entityType: "attendance_record",
    details: (data as Record<string, unknown>) || {},
  });

  return NextResponse.json({ result: data });
}
