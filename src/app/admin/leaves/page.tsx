import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { AdminLeavesClient, type AdminLeaveRow } from "@/components/admin/AdminLeavesClient";

export default async function AdminLeavesPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/leaves" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

  const admin = createAdminClient();
  let query = admin
    .from("leaves")
    .select("*, profile:profiles!user_id(full_name, email), company:companies(name), leave_type:leave_types(name, color)")
    .order("created_at", { ascending: false })
    .limit(100);

  if (companyId) query = query.eq("company_id", companyId);
  const { data } = await query;

  return <AdminLeavesClient leaves={(data as AdminLeaveRow[]) || []} />;
}
