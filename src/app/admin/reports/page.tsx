import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies, resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { AdminReportsClient, type ReportRecord } from "@/components/admin/AdminReportsClient";
import type { Company } from "@/types/database";

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/reports" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

  const admin = createAdminClient();
  const companies = await getScopedCompanies(ctx);

  let query = admin
    .from("attendance_records")
    .select(
      "*, profile:profiles!user_id(full_name, email, employee_code), company:companies(name, timezone), office:offices(name)"
    )
    .order("work_date", { ascending: false })
    .limit(500);

  if (companyId) query = query.eq("company_id", companyId);
  const { data } = await query;

  const normalized = (data || []).map((row) => ({
    ...row,
    profile: Array.isArray(row.profile) ? row.profile[0] || null : row.profile,
    company: Array.isArray(row.company) ? row.company[0] || null : row.company,
    office: Array.isArray(row.office) ? row.office[0] || null : row.office,
  }));

  return (
    <AdminReportsClient
      records={normalized as ReportRecord[]}
      companies={companies as Company[]}
      serverNowIso={new Date().toISOString()}
    />
  );
}
