import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies, resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { AdminHolidaysClient, type HolidayWithCompany } from "@/components/admin/AdminHolidaysClient";
import type { Company } from "@/types/database";

export default async function AdminHolidaysPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/holidays" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

  const admin = createAdminClient();
  const companies = await getScopedCompanies(ctx);

  let query = admin
    .from("holidays")
    .select("*, company:companies(name)")
    .order("holiday_date", { ascending: true });
  if (companyId) query = query.eq("company_id", companyId);

  const { data } = await query;

  return (
    <AdminHolidaysClient
      holidays={(data as HolidayWithCompany[]) || []}
      companies={companies as Company[]}
    />
  );
}
