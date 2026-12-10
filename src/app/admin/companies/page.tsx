import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { AdminCompaniesClient, type CompanyBundle } from "@/components/admin/AdminCompaniesClient";

export default async function AdminCompaniesPage() {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/companies" });
  const admin = createAdminClient();

  let query = admin
    .from("companies")
    .select("*, company_rules(*), offices(*), shifts(*)")
    .order("name", { ascending: true });

  if (ctx.profile.role === "company_admin" && ctx.profile.company_id) {
    query = query.eq("id", ctx.profile.company_id);
  }

  const { data } = await query;

  return (
    <AdminCompaniesClient
      companies={(data as CompanyBundle[]) || []}
      isSuperAdmin={ctx.profile.role === "super_admin"}
    />
  );
}
