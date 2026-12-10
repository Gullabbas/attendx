import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireApiAdmin, requireApiRoles, writeAuditLog } from "@/lib/auth/session";
import { companySchema } from "@/lib/validation/schemas";
import { slugify } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiRoles(["super_admin", "company_admin", "manager"]);
  if (auth.errorResponse) return auth.errorResponse;

  const admin = createAdminClient();
  let query = admin
    .from("companies")
    .select("*, company_rules(*), offices(*), shifts(*), leave_types(*)")
    .order("created_at", { ascending: true });

  if (auth.ctx.profile.role === "company_admin" && auth.ctx.profile.company_id) {
    query = query.eq("id", auth.ctx.profile.company_id);
  }

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ companies: data || [] });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;
  if (auth.ctx.profile.role !== "super_admin") {
    return NextResponse.json({ error: "Only super admins can create companies." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const parsed = companySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid company data." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const baseSlug = slugify(parsed.data.name) || "company";
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

    const { data: company, error } = await admin
      .from("companies")
      .insert({
        name: parsed.data.name,
        slug,
        address: parsed.data.address || null,
        timezone: parsed.data.timezone || "Asia/Karachi",
        logo_url: parsed.data.logo_url || null,
        is_active: parsed.data.is_active ?? true,
      })
      .select()
      .single();

    if (error || !company) {
      return NextResponse.json({ error: error?.message || "Failed to create company." }, { status: 400 });
    }

    // Create default rules, default shift, and default leave types
    await Promise.all([
      admin.from("company_rules").insert({ company_id: company.id }),
      admin.from("shifts").insert({
        company_id: company.id,
        name: "Standard Shift (9 AM - 6 PM)",
        start_time: "09:00:00",
        end_time: "18:00:00",
        is_default: true,
      }),
      admin.from("leave_types").insert([
        { company_id: company.id, name: "Annual Leave", code: "ANNUAL", annual_quota: 14, color: "#6366f1" },
        { company_id: company.id, name: "Sick Leave", code: "SICK", annual_quota: 10, color: "#06b6d4" },
        { company_id: company.id, name: "Casual Leave", code: "CASUAL", annual_quota: 8, color: "#8b5cf6" },
      ]),
    ]);

    await writeAuditLog({
      companyId: company.id,
      actorId: auth.ctx.userId,
      action: "company_created",
      entityType: "company",
      entityId: company.id,
      details: { name: company.name },
    });

    return NextResponse.json({ company }, { status: 201 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
