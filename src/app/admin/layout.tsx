import React, { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies } from "@/lib/admin/queries";
import { canAccessAdminPath, ROLE_META } from "@/lib/auth/roles";
import { getPlatformSettings } from "@/lib/platform/settings";
import { AppShell, type NavItem } from "@/components/layout/AppShell";
import type { Company } from "@/types/database";

export const dynamic = "force-dynamic";

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Overview", icon: "dashboard", mobilePriority: true },
  { href: "/admin/companies", label: "Companies", icon: "companies" },
  { href: "/admin/employees", label: "Employees", icon: "employees", mobilePriority: true },
  { href: "/admin/live-map", label: "Live Map", icon: "live-map", mobilePriority: true },
  { href: "/admin/attendance", label: "Attendance", icon: "attendance", mobilePriority: true },
  { href: "/admin/leaves", label: "Leaves", icon: "leaves" },
  { href: "/admin/holidays", label: "Holidays", icon: "holidays" },
  { href: "/admin/reports", label: "Reports", icon: "reports", mobilePriority: true },
  { href: "/admin/notifications", label: "Alerts & Audit", icon: "notifications" },
  { href: "/admin/settings", label: "Settings", icon: "settings", mobilePriority: true },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageAuth({ requiredRole: "admin" });
  const admin = createAdminClient();

  const [companies, unreadRes, platformSettings] = await Promise.all([
    getScopedCompanies(ctx),
    ctx.profile.role === "super_admin" || ctx.profile.role === "company_admin"
      ? admin
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("is_read", false)
      : Promise.resolve({ count: 0 }),
    getPlatformSettings(),
  ]);

  const visibleNav = ADMIN_NAV.filter((item) =>
    canAccessAdminPath(ctx.profile.role, item.href)
  );

  return (
    <Suspense fallback={<div className="p-8 text-sm">Loading workspace...</div>}>
      <AppShell
        profile={ctx.profile}
        company={ctx.company}
        companies={companies as Company[]}
        navItems={visibleNav}
        roleLabel={ROLE_META[ctx.profile.role]?.shortLabel || "Admin"}
        unreadNotifications={unreadRes.count ?? 0}
        platformSettings={platformSettings}
      >
        {children}
      </AppShell>
    </Suspense>
  );
}
