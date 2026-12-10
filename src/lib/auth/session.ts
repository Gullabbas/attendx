import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Company, Profile } from "@/types/database";

export interface AuthContext {
  userId: string;
  profile: Profile;
  company: Company | null;
}

export async function getAuthContext(): Promise<AuthContext | null> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) return null;

    let company: Company | null = null;
    if (profile.company_id) {
      const { data: companyData } = await supabase
        .from("companies")
        .select("*")
        .eq("id", profile.company_id)
        .single();
      company = companyData ?? null;
    }

    return {
      userId: user.id,
      profile: profile as Profile,
      company,
    };
  } catch {
    return null;
  }
}

export async function requirePageAuth(options?: {
  allowPasswordChangePending?: boolean;
  requiredRole?: "admin" | "employee";
}): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  if (ctx.profile.status !== "active") {
    redirect("/login?error=account_inactive");
  }

  if (ctx.profile.must_change_password && !options?.allowPasswordChangePending) {
    redirect("/change-password");
  }

  const isAdmin = ctx.profile.role === "super_admin" || ctx.profile.role === "company_admin";

  if (options?.requiredRole === "admin" && !isAdmin) {
    redirect("/employee");
  }

  if (options?.requiredRole === "employee" && isAdmin) {
    redirect("/admin");
  }

  return ctx;
}

export async function requireApiAuth(): Promise<
  { ctx: AuthContext; errorResponse?: never } | { ctx?: never; errorResponse: NextResponse }
> {
  const ctx = await getAuthContext();
  if (!ctx) {
    return {
      errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (ctx.profile.status !== "active") {
    return {
      errorResponse: NextResponse.json(
        { error: "Account is inactive or suspended." },
        { status: 403 }
      ),
    };
  }
  return { ctx };
}

export async function requireApiAdmin(): Promise<
  { ctx: AuthContext; errorResponse?: never } | { ctx?: never; errorResponse: NextResponse }
> {
  const res = await requireApiAuth();
  if (res.errorResponse) return res;

  const { ctx } = res;
  if (ctx.profile.role !== "super_admin" && ctx.profile.role !== "company_admin") {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden: Administrator privileges required." },
        { status: 403 }
      ),
    };
  }
  return { ctx };
}

export function assertAdminCompanyScope(
  ctx: AuthContext,
  targetCompanyId: string | null | undefined
): NextResponse | null {
  if (ctx.profile.role === "super_admin") return null;
  if (!targetCompanyId || targetCompanyId !== ctx.profile.company_id) {
    return NextResponse.json(
      { error: "Forbidden: You can only manage your own company." },
      { status: 403 }
    );
  }
  return null;
}

export async function writeAuditLog(params: {
  companyId: string | null;
  actorId: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}) {
  try {
    const admin = createAdminClient();
    await admin.from("audit_logs").insert({
      company_id: params.companyId,
      actor_id: params.actorId,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      details: params.details ?? {},
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
