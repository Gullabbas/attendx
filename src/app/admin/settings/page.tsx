import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies } from "@/lib/admin/queries";
import { canManageTeamRoles } from "@/lib/auth/roles";
import { decryptVaultPassword } from "@/lib/crypto/password-vault";
import { getPlatformSettings } from "@/lib/platform/settings";
import { AdminSettingsClient, type TeamMemberRow } from "@/components/admin/AdminSettingsClient";
import type { Company } from "@/types/database";

export default async function AdminSettingsPage() {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/settings" });
  const canManageTeam = canManageTeamRoles(ctx.profile.role);
  const platformSettings = await getPlatformSettings();

  if (!canManageTeam) {
    return (
      <AdminSettingsClient
        profile={ctx.profile}
        companies={[]}
        teamMembers={[]}
        platformSettings={platformSettings}
      />
    );
  }

  const admin = createAdminClient();
  let teamQuery = admin
    .from("profiles")
    .select("*, company:companies(id, name)")
    .in("role", ["super_admin", "company_admin", "manager", "supervisor"])
    .order("created_at", { ascending: true });

  if (ctx.profile.role === "company_admin" && ctx.profile.company_id) {
    teamQuery = teamQuery
      .eq("company_id", ctx.profile.company_id)
      .in("role", ["manager", "supervisor"]);
  }

  const [companies, teamRes] = await Promise.all([getScopedCompanies(ctx), teamQuery]);

  const sanitizedMembers: TeamMemberRow[] = ((teamRes.data as Array<Record<string, unknown>>) || []).map(
    (row) => {
      const vault = row.encrypted_password_vault as string | null | undefined;
      const isTargetPrimary = Boolean(row.is_primary_owner);
      const canSeePassword = !isTargetPrimary || Boolean(ctx.profile.is_primary_owner);
      const clean = { ...row };
      delete clean.encrypted_password_vault;
      return {
        ...(clean as unknown as TeamMemberRow),
        stored_password: canSeePassword ? decryptVaultPassword(vault) : null,
      };
    }
  );

  return (
    <AdminSettingsClient
      profile={ctx.profile}
      companies={companies as Company[]}
      teamMembers={sanitizedMembers}
      platformSettings={platformSettings}
    />
  );
}
