import React, { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { getScopedCompanies } from "@/lib/admin/queries";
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
  { href: "/admin/settings", label: "Settings", icon: "settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageAuth({ requiredRole: "admin" });
  const companies = await getScopedCompanies(ctx);

  const admin = createAdminClient();
  const { count: unreadCount } = await admin
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false);

  return (
    <Suspense fallback={<div className="p-8 text-sm">Loading admin console...</div>}>
      <AppShell
        profile={ctx.profile}
        company={ctx.company}
        companies={companies as Company[]}
        navItems={ADMIN_NAV}
        roleLabel={ctx.profile.role === "super_admin" ? "Super Admin" : "Company Admin"}
        unreadNotifications={unreadCount ?? 0}
      >
        {children}
      </AppShell>
    </Suspense>
  );
}
