import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  assertAdminCompanyScope,
  requireApiEmployeeManager,
  writeAuditLog,
} from "@/lib/auth/session";
import { encryptVaultPassword } from "@/lib/crypto/password-vault";
import { updateEmployeeSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiEmployeeManager();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("*").eq("id", id).single();
  if (!target) return NextResponse.json({ error: "Employee not found." }, { status: 404 });

  if (auth.ctx.profile.role === "manager" && target.role !== "employee") {
    return NextResponse.json(
      { error: "Managers can only edit employee accounts." },
      { status: 403 }
    );
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, target.company_id);
  if (scopeErr) return scopeErr;

  const body = await request.json();
  const parsed = updateEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update data." },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const profileUpdates: Record<string, unknown> = {};
  if (input.full_name !== undefined) profileUpdates.full_name = input.full_name;
  if (input.employee_code !== undefined) profileUpdates.employee_code = input.employee_code;
  if (input.status !== undefined) profileUpdates.status = input.status;
  if (
    input.company_id !== undefined &&
    (auth.ctx.profile.role === "super_admin" || auth.ctx.profile.role === "manager")
  ) {
    profileUpdates.company_id = input.company_id;
  }

  if (input.reset_password) {
    if (auth.ctx.profile.role !== "super_admin" && auth.ctx.profile.role !== "company_admin") {
      return NextResponse.json(
        { error: "Only Super Admin or Admin can reset passwords." },
        { status: 403 }
      );
    }
    const { error: pwErr } = await admin.auth.admin.updateUserById(id, {
      password: input.reset_password,
    });
    if (pwErr) return NextResponse.json({ error: pwErr.message }, { status: 400 });
    profileUpdates.must_change_password = true;
    profileUpdates.encrypted_password_vault = encryptVaultPassword(input.reset_password);
  }

  if (Object.keys(profileUpdates).length > 0) {
    const { error } = await admin.from("profiles").update(profileUpdates).eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const detailUpdates: Record<string, unknown> = {};
  if (input.department !== undefined) detailUpdates.department = input.department;
  if (input.designation !== undefined) detailUpdates.designation = input.designation;
  if (input.shift_id !== undefined) detailUpdates.shift_id = input.shift_id;
  if (input.office_id !== undefined) detailUpdates.office_id = input.office_id;
  if (input.phone !== undefined) detailUpdates.phone = input.phone;
  if (input.joining_date !== undefined) detailUpdates.joining_date = input.joining_date;
  if (input.break_minutes !== undefined) detailUpdates.break_minutes = input.break_minutes;
  if (input.probation_months !== undefined) detailUpdates.probation_months = input.probation_months;
  if (input.monthly_salary !== undefined) {
    let allowSalaryWrite =
      auth.ctx.profile.role === "super_admin" || auth.ctx.profile.role === "company_admin";
    if (!allowSalaryWrite && auth.ctx.profile.role === "manager") {
      const { data: compRule } = await admin
        .from("company_rules")
        .select("show_salary_to_manager")
        .eq("company_id", (profileUpdates.company_id as string) || target.company_id)
        .single();
      allowSalaryWrite = compRule?.show_salary_to_manager ?? true;
    }
    if (allowSalaryWrite) {
      detailUpdates.monthly_salary = input.monthly_salary;
    }
  }
  if (
    input.company_id !== undefined &&
    (auth.ctx.profile.role === "super_admin" ||
      (auth.ctx.profile.role === "manager" && !auth.ctx.profile.company_id))
  ) {
    detailUpdates.company_id = input.company_id;
  }

  if (Object.keys(detailUpdates).length > 0) {
    const { error } = await admin.from("employee_details").update(detailUpdates).eq("user_id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (input.reset_device_binding) {
    await admin.from("devices").update({ is_bound: false }).eq("user_id", id);
  }

  await writeAuditLog({
    companyId: (profileUpdates.company_id as string) || target.company_id,
    actorId: auth.ctx.userId,
    action: input.reset_password ? "employee_password_reset" : "employee_updated",
    entityType: "profile",
    entityId: id,
    details: { ...profileUpdates, ...detailUpdates, reset_device_binding: input.reset_device_binding },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiEmployeeManager();
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  if (id === auth.ctx.userId) {
    return NextResponse.json({ error: "You cannot delete your own account." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("*").eq("id", id).single();
  if (!target) return NextResponse.json({ error: "Employee not found." }, { status: 404 });

  if (auth.ctx.profile.role === "manager" && target.role !== "employee") {
    return NextResponse.json(
      { error: "Managers can only delete employee accounts." },
      { status: 403 }
    );
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, target.company_id);
  if (scopeErr) return scopeErr;

  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: target.company_id,
    actorId: auth.ctx.userId,
    action: "employee_deleted",
    entityType: "profile",
    entityId: id,
    details: { email: target.email, full_name: target.full_name },
  });

  return NextResponse.json({ success: true });
}
