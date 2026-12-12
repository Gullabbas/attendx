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
    label: "Super Admin (Product Owner)",
    shortLabel: "Super Admin",
    description:
      "Full ownership of the entire SaaS product, global UI/theme studio, all companies, salaries, and adding/removing Admins & Super Admins.",
    permissions: [
      "Complete product control across all companies",
      "Edit Super Admin profile, ID, email, password & Graphic UI/Theme",
      "Add new Super Admins & Company Admins (primary Super Admin locked)",
      "Full employee, salary, leave, holiday, report & audit control",
    ],
  },
  company_admin: {
    label: "Company Admin",
    shortLabel: "Company Admin",
    description:
      "Full control of their assigned company, including offices, rules, employees, salaries, and adding company Managers & Supervisors.",
    permissions: [
      "Full access to assigned company only",
      "Add/edit/remove employees & manage salaries",
      "Toggle whether Managers can view employee salaries",
      "Add & manage Managers & Supervisors inside their company",
    ],
  },
  manager: {
    label: "Manager",
    shortLabel: "Manager",
    description:
      "Views companies (all or assigned), adds/removes employees, and views calculated working-hours salary when permitted by Admin.",
    permissions: [
      "View all companies (or assigned company)",
      "Add, edit, deactivate & remove employees",
      "View calculated monthly salary (unless hidden by Admin)",
    ],
  },
  supervisor: {
    label: "Supervisor",
    shortLabel: "Supervisor",
    description:
      "Assigned to one specific company; can view only that company's employee monthly graphs and details.",
    permissions: [
      "Assigned company only",
      "View monthly attendance graphs & trends",
      "View employee details & monthly attendance history (no salary access)",
    ],
  },
  employee: {
    label: "Employee",
    shortLabel: "Employee",
    description: "Geofenced check-in/out, personal attendance calendar, and leave requests.",
    permissions: [
      "Own company geofenced check-in / check-out",
      "View own attendance & request leaves",
    ],
  },
};

export type AccessPanel = "admin" | "management" | "employee";

export const ACCESS_PANEL_META: Record<
  AccessPanel,
  {
    label: string;
    heading: string;
    subtitle: string;
    roles: UserRole[];
  }
> = {
  admin: {
    label: "Super Admin & Admin",
    heading: "Super Admin & Admin Login",
    subtitle: "Access full system control and company administration.",
    roles: ["super_admin", "company_admin"],
  },
  management: {
    label: "Manager & Supervisor",
    heading: "Manager & Supervisor Login",
    subtitle: "Manage company teams, shifts, and attendance analytics.",
    roles: ["manager", "supervisor"],
  },
  employee: {
    label: "Employee",
    heading: "Employee Login",
    subtitle: "Geofenced check-in, attendance logs, and leave tracking.",
    roles: ["employee"],
  },
};

export function getAccessPanelForRole(role: UserRole): AccessPanel {
  if (role === "super_admin" || role === "company_admin") return "admin";
  if (role === "manager" || role === "supervisor") return "management";
  return "employee";
}

export function doesRoleMatchAccessPanel(role: UserRole, panel?: AccessPanel | null): boolean {
  if (!panel) return true;
  return ACCESS_PANEL_META[panel].roles.includes(role);
}

export function isPortalRole(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin" || role === "manager" || role === "supervisor";
}

export function canViewAllCompanies(role: UserRole, companyId?: string | null): boolean {
  if (role === "super_admin") return true;
  if (role === "manager" && !companyId) return true;
  return false;
}

export function canManageCompanySettings(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin";
}

export function canManageEmployees(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin" || role === "manager";
}

export function canManageTeamRoles(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin";
}

export function canEditPlatformDesign(role: UserRole): boolean {
  return role === "super_admin";
}

export function canCorrectAttendanceOrLeaves(role: UserRole): boolean {
  return role === "super_admin" || role === "company_admin";
}

export function canViewEmployeeSalary(
  role: UserRole,
  showSalaryToManager = true
): boolean {
  if (role === "super_admin" || role === "company_admin") return true;
  if (role === "manager") return showSalaryToManager;
  return false;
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
