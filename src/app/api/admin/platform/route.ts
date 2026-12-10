import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiRoles, writeAuditLog } from "@/lib/auth/session";
import { platformSettingsSchema } from "@/lib/validation/schemas";

export async function GET() {
  const auth = await requireApiRoles(["super_admin"]);
  if (auth.errorResponse) return auth.errorResponse;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("platform_settings")
    .select("*")
    .eq("id", "global")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ settings: data });
}

export async function PUT(request: NextRequest) {
  const auth = await requireApiRoles(["super_admin"]);
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await request.json();
    const parsed = platformSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid platform settings." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const payload = {
      id: "global",
      ...parsed.data,
      logo_url: parsed.data.logo_url === "" ? null : parsed.data.logo_url ?? null,
      updated_at: new Date().toISOString(),
      updated_by: auth.ctx.userId,
    };

    const { data, error } = await admin
      .from("platform_settings")
      .upsert(payload, { onConflict: "id" })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAuditLog({
      companyId: null,
      actorId: auth.ctx.userId,
      action: "platform_ui_updated",
      entityType: "platform_settings",
      entityId: "global",
      details: {
        app_name: payload.app_name,
        primary_color: payload.primary_color,
        default_theme: payload.default_theme,
        enable_3d_effects: payload.enable_3d_effects,
      },
    });

    return NextResponse.json({ settings: data });
  } catch (err) {
    console.error("Platform settings update error:", err);
    return NextResponse.json({ error: "Failed to save platform design settings." }, { status: 500 });
  }
}
