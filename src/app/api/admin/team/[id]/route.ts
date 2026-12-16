import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiRoles, writeAuditLog } from "@/lib/auth/session";
import { encryptVaultPassword } from "@/lib/crypto/password-vault";
import { updateTeamMemberSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRoles(["super_admin", "company_admin"]);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  const body = await request.json();
  const parsed = updateTeamMemberSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid update payload." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: existing } = await admin.from("profiles").select("*").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Team member not found." }, { status: 404 });

  const isSuperAdmin = auth.ctx.profile.role === "super_admin";

  // Protect the primary product Super Admin from being demoted or deactivated
  if (existing.is_primary_owner) {
    if (parsed.data.role && parsed.data.role !== "super_admin") {
      return NextResponse.json(
        { error: "The primary Super Admin's role cannot be changed." },
        { status: 403 }
      );
    }
    if (parsed.data.status && parsed.data.status !== "active") {
      return NextResponse.json(
        { error: "The primary Super Admin cannot be deactivated." },
        { status: 403 }
      );
    }
    if (!isSuperAdmin) {
      return NextResponse.json(
        { error: "Forbidden: Cannot modify the primary Super Admin." },
        { status: 403 }
      );
    }
  }

  if (!isSuperAdmin) {
    if (
      existing.company_id !== auth.ctx.profile.company_id ||
      existing.role === "super_admin" ||
      existing.role === "company_admin"
    ) {
      return NextResponse.json(
        { error: "Company Admins can only manage Managers and Supervisors in their own company." },
        { status: 403 }
      );
    }
    if (parsed.data.role === "super_admin" || parsed.data.role === "company_admin") {
      return NextResponse.json(
        { error: "Only the Super Admin can assign Admin or Super Admin roles." },
        { status: 403 }
      );
    }
  }

  const input = parsed.data;
  const nextRole = input.role || existing.role;
  const nextCompanyId = !isSuperAdmin
    ? auth.ctx.profile.company_id
    : nextRole === "super_admin"
      ? null
      : input.company_id !== undefined
        ? input.company_id
        : existing.company_id;

  if ((nextRole === "supervisor" || nextRole === "company_admin") && !nextCompanyId) {
    return NextResponse.json(
      { error: "This role must be assigned to a company." },
      { status: 400 }
    );
  }

  if (id === auth.ctx.userId && input.role && input.role !== "super_admin") {
    return NextResponse.json(
      { error: "You cannot downgrade your own Super Admin role." },
      { status: 400 }
    );
  }

  const authUpdates: { email?: string; email_confirm?: boolean; password?: string } = {};
  const profileUpdates: Record<string, unknown> = {
    role: nextRole,
    company_id: nextCompanyId,
  };

  if (input.full_name !== undefined) profileUpdates.full_name = input.full_name;
  if (input.status !== undefined) profileUpdates.status = input.status;
  if (input.email && input.email.toLowerCase() !== existing.email.toLowerCase()) {
    authUpdates.email = input.email.toLowerCase();
    authUpdates.email_confirm = true;
    profileUpdates.email = input.email.toLowerCase();
  }
  if (input.reset_password && input.reset_password.length >= 8) {
    if (id === auth.ctx.userId && !auth.ctx.profile.is_primary_owner) {
      return NextResponse.json(
        {
          error:
            "Only the Main Super Admin can reset your own password. Please contact the Main Super Admin.",
        },
        { status: 403 }
      );
    }
    if (!auth.ctx.profile.is_primary_owner && (existing.role === "super_admin" || existing.role === "company_admin")) {
      return NextResponse.json(
        { error: "Only the Main Super Admin can reset Admin or Super Admin passwords." },
        { status: 403 }
      );
    }
    authUpdates.password = input.reset_password;
    profileUpdates.must_change_password = true;
    profileUpdates.encrypted_password_vault = encryptVaultPassword(input.reset_password);
  }

  if (Object.keys(authUpdates).length > 0) {
    const { error: authErr } = await admin.auth.admin.updateUserById(id, authUpdates);
    if (authErr) return NextResponse.json({ error: authErr.message }, { status: 400 });
  }

  const { data: updated, error } = await admin
    .from("profiles")
    .update(profileUpdates)
    .eq("id", id)
    .select("*, company:companies(id, name)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: nextCompanyId,
    actorId: auth.ctx.userId,
    action: "team_member_updated",
    entityType: "profile",
    entityId: id,
    details: profileUpdates,
  });

  return NextResponse.json({ member: updated });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRoles(["super_admin", "company_admin"]);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  if (id === auth.ctx.userId) {
    return NextResponse.json({ error: "You cannot delete your own account." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("*").eq("id", id).single();
  if (!target) return NextResponse.json({ error: "Team member not found." }, { status: 404 });

  // Requirement 4: Existing primary Super Admin can NEVER be removed; newly added Super Admins CAN be removed by Super Admin
  if (target.is_primary_owner) {
    return NextResponse.json(
      { error: "The primary Super Admin cannot be removed from the product." },
      { status: 403 }
    );
  }

  if (auth.ctx.profile.role !== "super_admin") {
    if (
      target.company_id !== auth.ctx.profile.company_id ||
      target.role === "super_admin" ||
      target.role === "company_admin"
    ) {
      return NextResponse.json(
        { error: "Company Admins can only remove Managers and Supervisors inside their own company." },
        { status: 403 }
      );
    }
  }

  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await writeAuditLog({
    companyId: target.company_id,
    actorId: auth.ctx.userId,
    action: "team_member_deleted",
    entityType: "profile",
    entityId: id,
    details: { email: target.email, role: target.role },
  });

  return NextResponse.json({ success: true });
}
