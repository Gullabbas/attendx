import { createAdminClient } from "@/lib/supabase/admin";
import { canViewAllCompanies } from "@/lib/auth/roles";
import type { AuthContext } from "@/lib/auth/session";

export function resolveEffectiveCompanyId(
  ctx: AuthContext,
  requestedCompanyId?: string
): string | null {
  if (!canViewAllCompanies(ctx.profile.role, ctx.profile.company_id)) {
    return ctx.profile.company_id;
  }
  if (requestedCompanyId && requestedCompanyId !== "all") {
    return requestedCompanyId;
  }
  return null;
}

export async function getScopedCompanies(ctx: AuthContext) {
  const admin = createAdminClient();
  let query = admin
    .from("companies")
    .select("id, name, slug, logo_url, address, timezone, is_active, created_at, updated_at")
    .order("name", { ascending: true });
  if (!canViewAllCompanies(ctx.profile.role, ctx.profile.company_id) && ctx.profile.company_id) {
    query = query.eq("id", ctx.profile.company_id);
  }
  const { data } = await query;
  return data || [];
}
