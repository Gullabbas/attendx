import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiRoles, writeAuditLog } from "@/lib/auth/session";
import { updateTeamMemberSchema } from "@/lib/validation/schemas";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiRoles(["super_admin"]);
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

  const input = parsed.data;
  const nextRole = input.role || existing.role;
  const nextCompanyId =
    nextRole === "supervisor"
      ? input.company_id !== undefined
        ? input.company_id
        : existing.company_id
      : null;

  if (nextRole === "supervisor" && !nextCompanyId) {
    return NextResponse.json(
      { error: "Supervisor must be assigned to a company." },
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
    authUpdates.password = input.reset_password;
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
  const auth = await requireApiRoles(["super_admin"]);
  if (auth.errorResponse) return auth.errorResponse;
  const { id } = await context.params;

  if (id === auth.ctx.userId) {
    return NextResponse.json({ error: "You cannot delete your own account." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: target } = await admin.from("profiles").select("*").eq("id", id).single();
  if (!target) return NextResponse.json({ error: "Team member not found." }, { status: 404 });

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
