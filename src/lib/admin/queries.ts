import { createAdminClient } from "@/lib/supabase/admin";
import type { AuthContext } from "@/lib/auth/session";

export function resolveEffectiveCompanyId(
  ctx: AuthContext,
  requestedCompanyId?: string
): string | null {
  if (ctx.profile.role === "company_admin") {
    return ctx.profile.company_id;
  }
  if (requestedCompanyId && requestedCompanyId !== "all") {
    return requestedCompanyId;
  }
  return null;
}

export async function getScopedCompanies(ctx: AuthContext) {
  const admin = createAdminClient();
  let query = admin.from("companies").select("*").order("name", { ascending: true });
  if (ctx.profile.role === "company_admin" && ctx.profile.company_id) {
    query = query.eq("id", ctx.profile.company_id);
  }
  const { data } = await query;
  return data || [];
}
