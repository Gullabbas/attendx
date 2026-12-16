import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiAuth, writeAuditLog } from "@/lib/auth/session";
import { isPortalRole } from "@/lib/auth/roles";
import { encryptVaultPassword } from "@/lib/crypto/password-vault";
import { changePasswordSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    // Only allow self password updates on first-login mandatory setup OR for the Main Primary Super Admin
    if (!auth.ctx.profile.must_change_password && !auth.ctx.profile.is_primary_owner) {
      return NextResponse.json(
        {
          error:
            "Self-service password changes are disabled. Please contact the Main Super Admin to reset your password.",
        },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = changePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { error: updateErr } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 400 });
    }

    const admin = createAdminClient();
    await admin
      .from("profiles")
      .update({
        must_change_password: false,
        encrypted_password_vault: encryptVaultPassword(parsed.data.newPassword),
      })
      .eq("id", auth.ctx.userId);

    await writeAuditLog({
      companyId: auth.ctx.profile.company_id,
      actorId: auth.ctx.userId,
      action: "password_changed",
      entityType: "profile",
      entityId: auth.ctx.userId,
    });

    const portalUser = isPortalRole(auth.ctx.profile.role);

    return NextResponse.json({
      success: true,
      redirectTo: portalUser ? "/admin" : "/employee",
    });
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json({ error: "Failed to update password." }, { status: 500 });
  }
}
