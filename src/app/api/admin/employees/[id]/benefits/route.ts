import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  assertAdminCompanyScope,
  requireApiAdmin,
  requireApiRoles,
  writeAuditLog,
} from "@/lib/auth/session";
import { employeeBenefitSchema } from "@/lib/validation/schemas";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRoles(["super_admin", "company_admin", "manager", "supervisor"]);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("profiles")
    .select("id, company_id")
    .eq("id", id)
    .single();
  if (!target) return NextResponse.json({ error: "Employee not found." }, { status: 404 });

  const scopeErr = assertAdminCompanyScope(auth.ctx, target.company_id);
  if (scopeErr) return scopeErr;

  const { data, error } = await admin
    .from("employee_benefits")
    .select("*")
    .eq("user_id", id)
    .order("allocation_after_months", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ benefits: data || [] });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const admin = createAdminClient();
  const { data: target } = await admin
    .from("profiles")
    .select("id, company_id, full_name")
    .eq("id", id)
    .single();
  if (!target || !target.company_id) {
    return NextResponse.json({ error: "Employee not found." }, { status: 404 });
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, target.company_id);
  if (scopeErr) return scopeErr;

  const body = await request.json();
  const parsed = employeeBenefitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid benefit details." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const { data: benefit, error } = await admin
    .from("employee_benefits")
    .insert({
      company_id: target.company_id,
      user_id: id,
      name: input.name,
      benefit_type: input.benefit_type,
      amount: input.amount,
      unit: input.unit,
      allocation_after_months: input.allocation_after_months,
      notes: input.notes || null,
      created_by: auth.ctx.userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await admin.from("notifications").insert({
    company_id: target.company_id,
    user_id: id,
    title: `Benefit Scheduled: ${input.name}`,
    message:
      input.allocation_after_months === 0
        ? `${input.name} (${input.amount} ${input.unit}) is now active in your benefits package.`
        : `${input.name} (${input.amount} ${input.unit}) is now visible on your portal and will automatically activate after ${input.allocation_after_months} month(s) from your joining date.`,
    type: "info",
    metadata: { benefit_id: benefit.id },
  });

  await writeAuditLog({
    companyId: target.company_id,
    actorId: auth.ctx.userId,
    action: "employee_benefit_added",
    entityType: "employee_benefit",
    entityId: benefit.id,
    details: { user_id: id, name: input.name, allocation_after_months: input.allocation_after_months },
  });

  return NextResponse.json({ benefit }, { status: 201 });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const benefitId = request.nextUrl.searchParams.get("benefitId");
  if (!benefitId) {
    return NextResponse.json({ error: "benefitId query parameter is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("employee_benefits")
    .select("*")
    .eq("id", benefitId)
    .eq("user_id", id)
    .single();
  if (!existing) return NextResponse.json({ error: "Benefit not found." }, { status: 404 });

  const scopeErr = assertAdminCompanyScope(auth.ctx, existing.company_id);
  if (scopeErr) return scopeErr;

  const { error } = await admin.from("employee_benefits").delete().eq("id", benefitId);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: existing.company_id,
    actorId: auth.ctx.userId,
    action: "employee_benefit_deleted",
    entityType: "employee_benefit",
    entityId: benefitId,
    details: { user_id: id, name: existing.name },
  });

  return NextResponse.json({ success: true });
}
