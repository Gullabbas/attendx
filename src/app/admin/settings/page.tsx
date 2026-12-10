import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies } from "@/lib/admin/queries";
import { AdminSettingsClient, type TeamMemberRow } from "@/components/admin/AdminSettingsClient";
import type { Company } from "@/types/database";

export default async function AdminSettingsPage() {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/settings" });
  const isSuperAdmin = ctx.profile.role === "super_admin";

  if (!isSuperAdmin) {
    return (
      <AdminSettingsClient
        profile={ctx.profile}
        companies={[]}
        teamMembers={[]}
      />
    );
  }

  const admin = createAdminClient();
  const [companies, teamRes] = await Promise.all([
    getScopedCompanies(ctx),
    admin
      .from("profiles")
      .select("*, company:companies(id, name)")
      .in("role", ["super_admin", "company_admin", "manager", "supervisor"])
      .order("created_at", { ascending: true }),
  ]);

  return (
    <AdminSettingsClient
      profile={ctx.profile}
      companies={companies as Company[]}
      teamMembers={(teamRes.data as TeamMemberRow[]) || []}
    />
  );
}
