import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiRoles, writeAuditLog } from "@/lib/auth/session";
import { encryptVaultPassword } from "@/lib/crypto/password-vault";
import { updateAdminAccountSchema } from "@/lib/validation/schemas";

export async function PATCH(request: NextRequest) {
  const auth = await requireApiRoles(["super_admin", "company_admin", "manager", "supervisor"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = updateAdminAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid account update payload." },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const isSuperAdmin = auth.ctx.profile.role === "super_admin";

    if (
      input.email &&
      input.email.toLowerCase() !== auth.ctx.profile.email.toLowerCase() &&
      !isSuperAdmin
    ) {
      return NextResponse.json(
        { error: "Only the Super Admin can change their login email address directly." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();
    const authUpdates: {
      email?: string;
      email_confirm?: boolean;
      password?: string;
      user_metadata?: Record<string, unknown>;
    } = {};
    const profileUpdates: Record<string, unknown> = {};

    if (input.email && input.email.toLowerCase() !== auth.ctx.profile.email.toLowerCase()) {
      const nextEmail = input.email.toLowerCase();
      authUpdates.email = nextEmail;
      authUpdates.email_confirm = true;
      profileUpdates.email = nextEmail;
    }

    if (input.full_name && input.full_name !== auth.ctx.profile.full_name) {
      authUpdates.user_metadata = { full_name: input.full_name };
      profileUpdates.full_name = input.full_name;
    }

    if (input.employee_code !== undefined) {
      profileUpdates.employee_code = input.employee_code || null;
    }

    if (input.avatar_url !== undefined) {
      profileUpdates.avatar_url = input.avatar_url === "" ? null : input.avatar_url;
    }

    if (input.new_password && input.new_password.length >= 8) {
      if (!auth.ctx.profile.is_primary_owner) {
        return NextResponse.json(
          {
            error:
              "Only the Main Super Admin can change or reset their own password. Please contact the Main Super Admin.",
          },
          { status: 403 }
        );
      }
      authUpdates.password = input.new_password;
      profileUpdates.must_change_password = false;
      profileUpdates.encrypted_password_vault = encryptVaultPassword(input.new_password);
    }

    if (Object.keys(authUpdates).length > 0) {
      const { error: authErr } = await admin.auth.admin.updateUserById(auth.ctx.userId, authUpdates);
      if (authErr) {
        return NextResponse.json({ error: authErr.message }, { status: 400 });
      }
    }

    if (Object.keys(profileUpdates).length > 0) {
      const { error: profErr } = await admin
        .from("profiles")
        .update(profileUpdates)
        .eq("id", auth.ctx.userId);
      if (profErr) {
        return NextResponse.json({ error: profErr.message }, { status: 400 });
      }
    }

    await writeAuditLog({
      companyId: auth.ctx.profile.company_id,
      actorId: auth.ctx.userId,
      action: "admin_account_updated",
      entityType: "profile",
      entityId: auth.ctx.userId,
      details: {
        email_changed: Boolean(profileUpdates.email),
        password_changed: Boolean(authUpdates.password),
        id_changed: input.employee_code !== undefined,
        name_changed: Boolean(profileUpdates.full_name),
      },
    });

    return NextResponse.json({
      success: true,
      email: (profileUpdates.email as string) || auth.ctx.profile.email,
      full_name: (profileUpdates.full_name as string) || auth.ctx.profile.full_name,
      employee_code:
        profileUpdates.employee_code !== undefined
          ? profileUpdates.employee_code
          : auth.ctx.profile.employee_code,
    });
  } catch (err) {
    console.error("Update admin account error:", err);
    return NextResponse.json({ error: "Failed to update account settings." }, { status: 500 });
  }
}
