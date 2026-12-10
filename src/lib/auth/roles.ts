import type { UserRole } from "@/types/database";

export const ROLE_META: Record<
  UserRole,
  {
    label: string;
    shortLabel: string;
    description: string;
    permissions: string[];
  }
> = {
  super_admin: {
    label: "Admin (Full Access)",
    shortLabel: "Admin",
    description: "Complete access across all companies, settings, team roles, attendance, leaves, and reports.",
    permissions: [
      "All companies & branches",
      "Manage companies, rules, shifts & holidays",
      "Add, edit & remove employees",
      "Add & manage Admins, Managers & Supervisors",
      "Manual attendance corrections, leaves & exports",
    ],
  },
  company_admin: {
    label: "Company Admin",
    shortLabel: "Co. Admin",
    description: "Full administrative access scoped to a single assigned company.",
    permissions: [
      "Own assigned company only",
      "Manage own company offices, rules & shifts",
      "Add, edit & remove own employees",
    ],
  },
  manager: {
    label: "Manager (All Companies + Employees)",
    shortLabel: "Manager",
    description: "Can view all companies and add, edit, or remove employees across companies.",
    permissions: [
      "View all companies overview & live map",
      "Add, edit, deactivate & remove employees",
      "View attendance records & export reports",
    ],
  },
  supervisor: {
    label: "Supervisor (Company Monitor)",
    shortLabel: "Supervisor",
    description: "Assigned to one specific company; can view only that company's employee monthly graphs and details.",
    permissions: [
      "Assigned company only",
      "View monthly attendance graphs & trends",
      "View employee details & monthly attendance history (read-only)",
    ],
  },
  employee: {
    label: "Employee",
    shortLabel: "Employee",
    description: "Mobile/web geofenced check-in/out, personal attendance calendar, and leave requests.",
    permissions: [
      "Own company geofenced check-in / check-out",
      "View own attendance & request leaves",
    ],
  },
};

export function isPortalRole(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin" || role === "manager" || role === "supervisor";
}

export function canViewAllCompanies(role: UserRole): boolean {
  return role === "super_admin" || role === "manager";
}

export function canManageCompanySettings(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin";
}

export function canManageEmployees(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin" || role === "manager";
}

export function canManageTeamRoles(role: UserRole): boolean {
  return role === "super_admin";
}

export function canCorrectAttendanceOrLeaves(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin";
}

export function canAccessAdminPath(role: UserRole, pathname: string): boolean {
  if (!isPortalRole(role)) return false;
  if (role === "super_admin" || role === "company_admin") return true;

  if (role === "manager") {
    return (
      pathname === "/admin" ||
      pathname.startsWith("/admin/employees") ||
      pathname.startsWith("/admin/live-map") ||
      pathname.startsWith("/admin/attendance") ||
      pathname.startsWith("/admin/reports") ||
      pathname.startsWith("/admin/settings")
    );
  }

  if (role === "supervisor") {
    return (
      pathname === "/admin" ||
      pathname.startsWith("/admin/employees") ||
      pathname.startsWith("/admin/settings")
    );
  }

  return false;
}
