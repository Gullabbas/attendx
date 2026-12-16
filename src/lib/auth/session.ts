import { cache } from "react";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  canAccessAdminPath,
  canManageEmployees,
  isPortalRole,
} from "@/lib/auth/roles";
import type { Company, Profile, UserRole } from "@/types/database";

export interface AuthContext {
  userId: string;
  profile: Profile;
  company: Company | null;
}

/**
 * Cached per-request via React cache() so layout.tsx + page.tsx share ONE
 * Supabase auth & profile lookup per navigation.
 */
export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) return null;

    const { data: profileRow, error: profileError } = await supabase
      .from("profiles")
      .select("*, company:companies(*)")
      .eq("id", user.id)
      .single();

    if (profileError || !profileRow) return null;

    const rawCompany = (profileRow as Profile & { company?: Company | Company[] | null }).company;
    const company = Array.isArray(rawCompany) ? rawCompany[0] || null : rawCompany || null;
    const profileObj = { ...(profileRow as Record<string, unknown>) };
    delete profileObj.company;
    delete profileObj.encrypted_password_vault;

    return {
      userId: user.id,
      profile: profileObj as unknown as Profile,
      company,
    };
  } catch {
    return null;
  }
});

export async function requirePageAuth(options?: {
  allowPasswordChangePending?: boolean;
  requiredRole?: "admin" | "employee";
  adminPath?: string;
}): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }

  if (ctx.profile.status !== "active") {
    redirect("/login?error=account_inactive");
  }

  // First-login password setup is presented via the blocking FirstLoginPasswordModal popup inside AppShell

  const portalUser = isPortalRole(ctx.profile.role);

  if (options?.requiredRole === "admin") {
    if (!portalUser) redirect("/employee");
    if (options.adminPath && !canAccessAdminPath(ctx.profile.role, options.adminPath)) {
      redirect("/admin");
    }
  }

  if (options?.requiredRole === "employee" && portalUser) {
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

export async function requireApiRoles(allowedRoles: UserRole[]): Promise<
  { ctx: AuthContext; errorResponse?: never } | { ctx?: never; errorResponse: NextResponse }
> {
  const res = await requireApiAuth();
  if (res.errorResponse) return res;

  if (!allowedRoles.includes(res.ctx.profile.role)) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden: Insufficient permissions for this operation." },
        { status: 403 }
      ),
    };
  }
  return { ctx: res.ctx };
}

export async function requireApiAdmin(): Promise<
  { ctx: AuthContext; errorResponse?: never } | { ctx?: never; errorResponse: NextResponse }
> {
  return requireApiRoles(["super_admin", "company_admin"]);
}

export async function requireApiEmployeeManager(): Promise<
  { ctx: AuthContext; errorResponse?: never } | { ctx?: never; errorResponse: NextResponse }
> {
  const res = await requireApiAuth();
  if (res.errorResponse) return res;
  if (!canManageEmployees(res.ctx.profile.role)) {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden: Only admins and managers can manage employees." },
        { status: 403 }
      ),
    };
  }
  return { ctx: res.ctx };
}

export function assertAdminCompanyScope(
  ctx: AuthContext,
  targetCompanyId: string | null | undefined
): NextResponse | null {
  if (ctx.profile.role === "super_admin") return null;
  if (ctx.profile.role === "manager" && !ctx.profile.company_id) return null;
  if (!targetCompanyId || targetCompanyId !== ctx.profile.company_id) {
    return NextResponse.json(
      { error: "Forbidden: You can only access your assigned company." },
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
