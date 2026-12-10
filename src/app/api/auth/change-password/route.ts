import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiAuth, writeAuditLog } from "@/lib/auth/session";
import { changePasswordSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  try {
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
      .update({ must_change_password: false })
      .eq("id", auth.ctx.userId);

    await writeAuditLog({
      companyId: auth.ctx.profile.company_id,
      actorId: auth.ctx.userId,
      action: "password_changed",
      entityType: "profile",
      entityId: auth.ctx.userId,
    });

    const isAdmin =
      auth.ctx.profile.role === "super_admin" || auth.ctx.profile.role === "company_admin";

    return NextResponse.json({
      success: true,
      redirectTo: isAdmin ? "/admin" : "/employee",
    });
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json({ error: "Failed to update password." }, { status: 500 });
  }
}
