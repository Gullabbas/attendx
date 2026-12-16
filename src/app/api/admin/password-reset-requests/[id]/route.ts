import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiRoles, writeAuditLog } from "@/lib/auth/session";
import { encryptVaultPassword } from "@/lib/crypto/password-vault";
import { resolvePasswordResetRequestSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  // Strictly Super Admin only
  const auth = await requireApiRoles(["super_admin"]);
  if (auth.errorResponse) return auth.errorResponse;

  const { id } = await context.params;
  const body = await request.json();
  const parsed = resolvePasswordResetRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid request update." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: reqRow, error: fetchErr } = await admin
    .from("password_reset_requests")
    .select("*")
    .eq("id", id)
    .single();

  if (fetchErr || !reqRow) {
    return NextResponse.json({ error: "Reset request not found." }, { status: 404 });
  }

  const input = parsed.data;
  if (input.action === "resolve") {
    if (reqRow.matched_user_id) {
      if (!input.new_password || input.new_password.length < 8) {
        return NextResponse.json(
          { error: "Provide a new temporary password (at least 8 characters)." },
          { status: 400 }
        );
      }
      const { error: pwErr } = await admin.auth.admin.updateUserById(reqRow.matched_user_id, {
        password: input.new_password,
      });
      if (pwErr) {
        return NextResponse.json({ error: pwErr.message }, { status: 400 });
      }
      await admin
        .from("profiles")
        .update({
          must_change_password: true,
          encrypted_password_vault: encryptVaultPassword(input.new_password),
        })
        .eq("id", reqRow.matched_user_id);

      const { data: matchedProfile } = await admin
        .from("profiles")
        .select("company_id")
        .eq("id", reqRow.matched_user_id)
        .single();

      await admin.from("notifications").insert({
        company_id: matchedProfile?.company_id || null,
        user_id: reqRow.matched_user_id,
        title: "Password Reset Approved",
        message:
          "Your password was reset by the Super Admin. You will be prompted to set a new password upon sign in.",
        type: "security",
      });
    }
  }

  const nextStatus = input.action === "resolve" ? "resolved" : "dismissed";
  const { data: updated, error: updErr } = await admin
    .from("password_reset_requests")
    .update({
      status: nextStatus,
      resolved_by: auth.ctx.userId,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (updErr) {
    return NextResponse.json({ error: updErr.message }, { status: 400 });
  }

  await writeAuditLog({
    companyId: null,
    actorId: auth.ctx.userId,
    action: `password_reset_request_${nextStatus}`,
    entityType: "password_reset_requests",
    entityId: id,
    details: {
      identifier: reqRow.identifier,
      matched_user_id: reqRow.matched_user_id,
    },
  });

  return NextResponse.json({ request: updated });
}
