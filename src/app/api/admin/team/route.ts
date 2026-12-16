import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiRoles, writeAuditLog } from "@/lib/auth/session";
import { decryptVaultPassword, encryptVaultPassword } from "@/lib/crypto/password-vault";
import { createTeamMemberSchema } from "@/lib/validation/schemas";

export async function GET() {
  const auth = await requireApiRoles(["super_admin", "company_admin"]);
  if (auth.errorResponse) return auth.errorResponse;

  const admin = createAdminClient();
  let query = admin
    .from("profiles")
    .select(
      "id, role, company_id, full_name, email, employee_code, status, is_primary_owner, must_change_password, created_at, encrypted_password_vault, company:companies(id, name)"
    )
    .in("role", ["super_admin", "company_admin", "manager", "supervisor"])
    .order("created_at", { ascending: true });

  if (auth.ctx.profile.role === "company_admin" && auth.ctx.profile.company_id) {
    query = query
      .eq("company_id", auth.ctx.profile.company_id)
      .in("role", ["manager", "supervisor"]);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const sanitized = (data || []).map((row) => {
    const { encrypted_password_vault, ...rest } = row as typeof row & {
      encrypted_password_vault?: string | null;
    };
    const canSee =
      !row.is_primary_owner || Boolean(auth.ctx.profile.is_primary_owner);
    return {
      ...rest,
      stored_password: canSee ? decryptVaultPassword(encrypted_password_vault) : null,
    };
  });

  return NextResponse.json({ members: sanitized });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiRoles(["super_admin", "company_admin"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = createTeamMemberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid team member data." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const isSuperAdmin = auth.ctx.profile.role === "super_admin";

    if (!isSuperAdmin) {
      // Company Admins can only add Managers & Supervisors inside their own company
      if (input.role === "super_admin" || input.role === "company_admin") {
        return NextResponse.json(
          { error: "Only the Super Admin can create Admin or Super Admin accounts." },
          { status: 403 }
        );
      }
    }

    const assignedCompanyId = !isSuperAdmin
      ? auth.ctx.profile.company_id
      : input.role === "super_admin"
        ? null
        : input.role === "manager"
          ? input.company_id || null
          : input.company_id || null;

    if ((input.role === "supervisor" || input.role === "company_admin") && !assignedCompanyId) {
      return NextResponse.json(
        { error: "Please select an assigned company for this role." },
        { status: 400 }
      );
    }

    const email = input.email.toLowerCase();
    const admin = createAdminClient();
    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email,
      password: input.temporary_password,
      email_confirm: true,
      user_metadata: { full_name: input.full_name },
    });

    if (authErr || !createdAuth.user) {
      return NextResponse.json(
        { error: authErr?.message || "Failed to create team account." },
        { status: 400 }
      );
    }

    const userId = createdAuth.user.id;
    const { data: profile, error: profErr } = await admin
      .from("profiles")
      .insert({
        id: userId,
        role: input.role,
        company_id: assignedCompanyId,
        full_name: input.full_name,
        email,
        status: "active",
        is_primary_owner: false,
        must_change_password: true,
        encrypted_password_vault: encryptVaultPassword(input.temporary_password),
      })
      .select("id, role, company_id, full_name, email, employee_code, status, is_primary_owner, must_change_password, created_at, company:companies(id, name)")
      .single();

    if (profErr) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json({ error: profErr.message }, { status: 400 });
    }

    await writeAuditLog({
      companyId: assignedCompanyId,
      actorId: auth.ctx.userId,
      action: "team_member_created",
      entityType: "profile",
      entityId: userId,
      details: { email, role: input.role, company_id: assignedCompanyId },
    });

    return NextResponse.json({ member: profile }, { status: 201 });
  } catch (err) {
    console.error("Create team member error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
