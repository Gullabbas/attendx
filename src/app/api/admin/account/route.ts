import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiRoles, writeAuditLog } from "@/lib/auth/session";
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

    if (input.email && input.email.toLowerCase() !== auth.ctx.profile.email.toLowerCase() && !isSuperAdmin) {
      return NextResponse.json(
        { error: "Only the main Super Admin can change their admin email address." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();
    const authUpdates: { email?: string; email_confirm?: boolean; password?: string; user_metadata?: Record<string, unknown> } = {};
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

    if (input.new_password && input.new_password.length >= 8) {
      authUpdates.password = input.new_password;
      profileUpdates.must_change_password = false;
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
        name_changed: Boolean(profileUpdates.full_name),
      },
    });

    return NextResponse.json({
      success: true,
      email: (profileUpdates.email as string) || auth.ctx.profile.email,
      full_name: (profileUpdates.full_name as string) || auth.ctx.profile.full_name,
    });
  } catch (err) {
    console.error("Update admin account error:", err);
    return NextResponse.json({ error: "Failed to update account settings." }, { status: 500 });
  }
}
