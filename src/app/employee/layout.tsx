import React, { Suspense } from "react";
import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getPlatformSettings } from "@/lib/platform/settings";
import { AppShell, type NavItem } from "@/components/layout/AppShell";

export const dynamic = "force-dynamic";

const EMPLOYEE_NAV: NavItem[] = [
  { href: "/employee", label: "Check In", icon: "checkin", mobilePriority: true },
  { href: "/employee/attendance", label: "Attendance", icon: "attendance", mobilePriority: true },
  { href: "/employee/leaves", label: "Leaves", icon: "leaves", mobilePriority: true },
  { href: "/employee/notifications", label: "Alerts", icon: "notifications", mobilePriority: true },
  { href: "/employee/profile", label: "Profile", icon: "profile", mobilePriority: true },
];

export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();

  const [{ data: rules }, { count: unreadCount }, platformSettings] = await Promise.all([
    ctx.profile.company_id
      ? supabase
          .from("company_rules")
          .select("session_timeout_minutes")
          .eq("company_id", ctx.profile.company_id)
          .single()
      : Promise.resolve({ data: null }),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ctx.userId)
      .eq("is_read", false),
    getPlatformSettings(),
  ]);

  return (
    <Suspense fallback={<div className="p-8 text-sm">Loading workspace...</div>}>
      <AppShell
        profile={ctx.profile}
        company={ctx.company}
        navItems={EMPLOYEE_NAV}
        roleLabel="Employee Portal"
        timeoutMinutes={rules?.session_timeout_minutes ?? 60}
        unreadNotifications={unreadCount ?? 0}
        platformSettings={platformSettings}
      >
        {children}
      </AppShell>
    </Suspense>
  );
}
