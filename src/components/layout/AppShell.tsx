"use client";

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Building2,
  CalendarDays,
  Clock,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Palmtree,
  Settings,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  WifiOff,
  X,
} from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";
import { FirstLoginPasswordModal } from "@/components/auth/FirstLoginPasswordModal";
import { IdleSessionGuard } from "./IdleSessionGuard";
import { canViewAllCompanies } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import type { Company, PlatformSettings, Profile } from "@/types/database";

export interface NavItem {
  href: string;
  label: string;
  icon:
    | "dashboard"
    | "companies"
    | "employees"
    | "live-map"
    | "attendance"
    | "leaves"
    | "holidays"
    | "reports"
    | "notifications"
    | "settings"
    | "checkin"
    | "profile";
  mobilePriority?: boolean;
}

const ICONS = {
  dashboard: LayoutDashboard,
  companies: Building2,
  employees: Users,
  "live-map": MapPin,
  attendance: Clock,
  leaves: CalendarDays,
  holidays: Palmtree,
  reports: FileBarChart2,
  notifications: Bell,
  settings: Settings,
  checkin: UserCheck,
  profile: ShieldCheck,
};

interface AppShellProps {
  profile: Profile;
  company: Company | null;
  companies?: Company[];
  navItems: NavItem[];
  roleLabel: string;
  timeoutMinutes?: number;
  unreadNotifications?: number;
  platformSettings?: PlatformSettings;
  children: React.ReactNode;
}

export function AppShell({
  profile,
  company,
  companies = [],
  navItems,
  roleLabel,
  timeoutMinutes = 60,
  unreadNotifications = 0,
  platformSettings,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isOffline = useSyncExternalStore(
    (cb) => {
      window.addEventListener("online", cb);
      window.addEventListener("offline", cb);
      return () => {
        window.removeEventListener("online", cb);
        window.removeEventListener("offline", cb);
      };
    },
    () => !navigator.onLine,
    () => false
  );

  const selectedCompanyId = searchParams.get("companyId") || "all";

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const handleCompanySwitch = (nextCompanyId: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (nextCompanyId === "all") {
      params.delete("companyId");
    } else {
      params.set("companyId", nextCompanyId);
    }
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const canSwitchCompany = canViewAllCompanies(profile.role, profile.company_id);
  const appName = platformSettings?.app_name || "AttendX";
  const isCrystalGloss = platformSettings?.dashboard_style !== "classic_glass";
  const brandLogo = profile.role === "employee" && company?.logo_url ? company.logo_url : platformSettings?.logo_url || company?.logo_url || null;

  const buildHref = (href: string) => {
    if (!canSwitchCompany || selectedCompanyId === "all") return href;
    return `${href}?companyId=${encodeURIComponent(selectedCompanyId)}`;
  };

  const mobileItems = navItems.filter((item) => item.mobilePriority).slice(0, 5);

  return (
    <div className="min-h-screen pb-24 lg:pb-0">
      <IdleSessionGuard timeoutMinutes={timeoutMinutes} />
      {profile.must_change_password && (
        <FirstLoginPasswordModal userEmail={profile.email} roleLabel={roleLabel} />
      )}

      {isOffline && (
        <div
          role="alert"
          className="sticky top-0 z-50 flex items-center justify-center gap-2 bg-rose-600 px-4 py-2 text-xs font-medium text-white shadow"
        >
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>
            You are offline. AttendX requires an active internet connection for server-verified
            attendance.
          </span>
        </div>
      )}

      <div className="mx-auto flex max-w-[1760px]">
        {/* Persistent Desktop Sidebar (lg: 1024px+ so tablets get spacious full-width layout) */}
        <aside
          className={cn(
            "sticky top-0 hidden h-screen w-64 shrink-0 flex-col justify-between p-4 backdrop-blur-2xl lg:flex xl:w-68",
            isCrystalGloss
              ? "sidebar-crystal"
              : "border-r border-slate-200/70 bg-white/65 dark:border-slate-800/80 dark:bg-slate-950/65"
          )}
        >
          <div className="space-y-6 overflow-y-auto pr-1">
            <div className="flex items-center gap-3 px-2 pt-1">
              {brandLogo ? (
                <img
                  src={brandLogo}
                  alt={company?.name || appName}
                  className="h-10 w-10 rounded-xl object-cover shadow-md ring-2 ring-indigo-500/30"
                />
              ) : (
                <div className="btn-3d-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white">
                  <MapPin className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-base font-extrabold tracking-tight">
                  {profile.role === "employee" && company ? company.name : appName}
                </p>
                <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {roleLabel}
                </p>
              </div>
            </div>

            <nav aria-label="Sidebar Navigation" className="space-y-1">
              {navItems.map((item) => {
                const Icon = ICONS[item.icon];
                const active =
                  pathname === item.href ||
                  (item.href !== "/admin" &&
                    item.href !== "/employee" &&
                    pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={buildHref(item.href)}
                    className={cn(
                      "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                      active
                        ? isCrystalGloss
                          ? "nav-pill-crystal-active font-bold"
                          : "btn-3d-primary text-white"
                        : "text-slate-700 hover:bg-white/45 hover:text-slate-900 dark:text-slate-200 dark:hover:bg-slate-800/60 dark:hover:text-white"
                    )}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </span>
                    {item.icon === "notifications" && unreadNotifications > 0 && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          active
                            ? "bg-white/25 text-white"
                            : "bg-indigo-500/15 text-indigo-600 dark:text-indigo-300"
                        )}
                      >
                        {unreadNotifications}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-white/30 pt-3 dark:border-slate-800">
            {isCrystalGloss && (
              <div className="hidden rounded-2xl border border-white/70 bg-gradient-to-br from-blue-500/25 via-indigo-500/25 to-purple-500/25 p-3 text-center shadow-inner backdrop-blur-md xl:block dark:border-white/15">
                <div className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-xl border border-white/60 bg-white/40 text-indigo-700 shadow dark:bg-slate-800/60 dark:text-sky-300">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <p className="text-[11px] font-bold leading-snug text-slate-800 dark:text-white">
                  Track, Manage &amp; Grow Your Team
                </p>
              </div>
            )}
            <div className="glass-card flex items-center gap-3 rounded-2xl p-2.5">
              <div className="brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow">
                {profile.full_name
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{profile.full_name}</p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {profile.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-white/75 px-3 py-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 dark:border-slate-800 dark:bg-slate-900/75 dark:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="safe-pt-header sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200/60 bg-white/70 px-3 py-2.5 backdrop-blur-2xl dark:border-slate-800/80 dark:bg-slate-950/70 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setDrawerOpen(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="flex min-w-0 items-center gap-2 lg:hidden">
                {brandLogo ? (
                  <img
                    src={brandLogo}
                    alt={company?.name || appName}
                    className="h-7 w-7 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="brand-gradient flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white">
                    <MapPin className="h-4 w-4" />
                  </div>
                )}
                <span className="truncate text-sm font-bold">
                  {profile.role === "employee" && company ? company.name : appName}
                </span>
              </div>

              {canSwitchCompany && companies.length > 0 && (
                <div className="hidden items-center gap-2 sm:flex">
                  <Building2 className="h-4 w-4 shrink-0 text-indigo-500" />
                  <select
                    aria-label="Select company scope"
                    value={selectedCompanyId}
                    onChange={(e) => handleCompanySwitch(e.target.value)}
                    className="h-9 rounded-xl border border-slate-200/80 bg-white/85 px-3 py-0 text-xs font-semibold leading-normal text-slate-800 shadow-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900/85 dark:text-slate-100"
                  >
                    <option value="all">All Companies Overview</option>
                    {companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {!canSwitchCompany && company && (
                <div className="hidden items-center gap-2 lg:flex">
                  <span className="rounded-full border border-indigo-500/20 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                    {company.name} · {company.timezone}
                  </span>
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {canSwitchCompany && companies.length > 0 && (
                <select
                  aria-label="Mobile company switcher"
                  value={selectedCompanyId}
                  onChange={(e) => handleCompanySwitch(e.target.value)}
                  className="h-9 max-w-[116px] rounded-xl border border-slate-200/80 bg-white/85 px-2 py-0 text-[11px] font-semibold leading-normal sm:hidden dark:border-slate-700 dark:bg-slate-900/85"
                >
                  <option value="all">All Co.</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle light or dark theme"
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-700 shadow-sm transition hover:bg-white dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200 cursor-pointer"
              >
                {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </header>

          <main className="min-w-0 flex-1 p-3 sm:p-5 md:p-6 xl:p-8">{children}</main>
        </div>
      </div>

      {/* Mobile & Tablet Drawer (< 1024px) */}
      <AnimatePresence>
        {drawerOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setDrawerOpen(false)}
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 32 }}
              className="glass-card relative z-10 flex h-full w-72 max-w-[85vw] flex-col justify-between rounded-none rounded-r-3xl p-5"
            >
              <div className="space-y-5 overflow-y-auto">
                <div className="flex items-center justify-between">
                  <span className="brand-gradient-text text-lg font-extrabold">
                    {profile.role === "employee" && company ? company.name : appName}
                  </span>
                  <button
                    type="button"
                    aria-label="Close menu"
                    onClick={() => setDrawerOpen(false)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="space-y-1">
                  {navItems.map((item) => {
                    const Icon = ICONS[item.icon];
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={buildHref(item.href)}
                        onClick={() => setDrawerOpen(false)}
                        className={cn(
                          "flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium",
                          active
                            ? "btn-3d-primary text-white"
                            : "text-slate-700 dark:text-slate-200"
                        )}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600/15 py-2.5 text-sm font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile & Tablet Bottom Navigation (< 1024px) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="safe-pb-nav fixed bottom-0 left-0 right-0 z-40 flex items-center justify-around border-t border-slate-200/70 bg-white/90 px-1 pt-1.5 backdrop-blur-2xl dark:border-slate-800 dark:bg-slate-950/90 lg:hidden"
      >
        {mobileItems.map((item) => {
          const Icon = ICONS[item.icon];
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={buildHref(item.href)}
              className={cn(
                "flex min-h-[44px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-semibold transition",
                active
                  ? "text-indigo-600 dark:text-cyan-400"
                  : "text-slate-500 dark:text-slate-400"
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
