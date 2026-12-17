import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  assertAdminCompanyScope,
  requireApiEmployeeManager,
  requireApiRoles,
  writeAuditLog,
} from "@/lib/auth/session";
import { canViewEmployeeSalary } from "@/lib/auth/roles";
import { decryptVaultPassword, encryptVaultPassword } from "@/lib/crypto/password-vault";
import { createEmployeeSchema } from "@/lib/validation/schemas";

export async function GET(request: NextRequest) {
  const auth = await requireApiRoles(["super_admin", "company_admin", "manager", "supervisor"]);
  if (auth.errorResponse) return auth.errorResponse;

  const companyId = request.nextUrl.searchParams.get("companyId");
  const admin = createAdminClient();

  let query = admin
    .from("profiles")
    .select("*, employee_details(*), company:companies(id, name, logo_url, timezone)")
    .eq("role", "employee")
    .order("created_at", { ascending: false });

  if (
    (auth.ctx.profile.role === "company_admin" ||
      auth.ctx.profile.role === "supervisor" ||
      (auth.ctx.profile.role === "manager" && auth.ctx.profile.company_id)) &&
    auth.ctx.profile.company_id
  ) {
    query = query.eq("company_id", auth.ctx.profile.company_id);
  } else if (companyId && companyId !== "all") {
    query = query.eq("company_id", companyId);
  }

  const [{ data, error }, { data: rulesRows }] = await Promise.all([
    query,
    admin.from("company_rules").select("company_id, show_salary_to_manager"),
  ]);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const salaryVisibleMap = new Map(
    (rulesRows || []).map((r) => [r.company_id, r.show_salary_to_manager ?? true])
  );

  const canViewPasswords =
    auth.ctx.profile.role === "super_admin" || auth.ctx.profile.role === "company_admin";

  const sanitized = (data || []).map((emp) => {
    const rawEmp = emp as typeof emp & { encrypted_password_vault?: string | null };
    const { encrypted_password_vault, ...empRest } = rawEmp;
    const storedPassword = canViewPasswords ? decryptVaultPassword(encrypted_password_vault) : null;

    const allowed = canViewEmployeeSalary(
      auth.ctx.profile.role,
      salaryVisibleMap.get(emp.company_id) ?? true
    );
    const baseEmp = { ...empRest, stored_password: storedPassword };
    if (allowed) return baseEmp;
    if (Array.isArray(emp.employee_details)) {
      return {
        ...baseEmp,
        employee_details: emp.employee_details.map((d: Record<string, unknown>) => ({
          ...d,
          monthly_salary: undefined,
        })),
      };
    }
    if (emp.employee_details) {
      return {
        ...baseEmp,
        employee_details: { ...emp.employee_details, monthly_salary: undefined },
      };
    }
    return baseEmp;
  });

  return NextResponse.json({ employees: sanitized });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiEmployeeManager();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = createEmployeeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid employee data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const scopeErr = assertAdminCompanyScope(auth.ctx, input.company_id);
    if (scopeErr) return scopeErr;

    if (auth.ctx.profile.role !== "super_admin" && input.role !== "employee") {
      return NextResponse.json(
        { error: "Only Super Admins can create non-employee accounts." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();
    const email = input.email.toLowerCase();

    const { data: createdAuth, error: authError } = await admin.auth.admin.createUser({
      email,
      password: input.temporary_password,
      email_confirm: true,
      user_metadata: { full_name: input.full_name },
    });

    if (authError || !createdAuth.user) {
      return NextResponse.json(
        { error: authError?.message || "Failed to create auth account." },
        { status: 400 }
      );
    }

    const userId = createdAuth.user.id;

    const { error: profileError } = await admin.from("profiles").insert({
      id: userId,
      role: input.role,
      company_id: input.company_id,
      full_name: input.full_name,
      email,
      employee_code: input.employee_code || null,
      avatar_url: input.avatar_url || null,
      status: "active",
      must_change_password: true,
      encrypted_password_vault: encryptVaultPassword(input.temporary_password),
    });

    if (profileError) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json({ error: profileError.message }, { status: 400 });
    }

    let allowSalaryWrite =
      auth.ctx.profile.role === "super_admin" || auth.ctx.profile.role === "company_admin";
    if (!allowSalaryWrite && auth.ctx.profile.role === "manager") {
      const { data: compRule } = await admin
        .from("company_rules")
        .select("show_salary_to_manager")
        .eq("company_id", input.company_id)
        .single();
      allowSalaryWrite = compRule?.show_salary_to_manager ?? true;
    }

    const { error: detailsError } = await admin.from("employee_details").insert({
      user_id: userId,
      company_id: input.company_id,
      department: input.department,
      designation: input.designation,
      shift_id: input.shift_id || null,
      office_id: input.office_id || null,
      phone: input.phone || null,
      joining_date: input.joining_date || new Date().toISOString().slice(0, 10),
      monthly_salary: allowSalaryWrite ? input.monthly_salary ?? 0 : 0,
      break_minutes: input.break_minutes ?? 0,
      probation_months: input.probation_months ?? 3,
    });

    if (detailsError) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json({ error: detailsError.message }, { status: 400 });
    }

    await writeAuditLog({
      companyId: input.company_id,
      actorId: auth.ctx.userId,
      action: "employee_created",
      entityType: "profile",
      entityId: userId,
      details: { email, full_name: input.full_name, department: input.department },
    });

    return NextResponse.json({ success: true, userId }, { status: 201 });
  } catch (err) {
    console.error("Create employee error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
