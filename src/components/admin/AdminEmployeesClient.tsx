"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Copy,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
} from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  GlassCard,
  Input,
  Modal,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { EmployeeMonthlyChart } from "@/components/charts/AdminCharts";
import { useToast } from "@/components/providers/ToastProvider";
import { canViewEmployeeSalary } from "@/lib/auth/roles";
import { evaluateEmployeeBenefit, isEmployeeInProbation } from "@/lib/attendance/benefits";
import {
  calculateMonthlySalary,
  formatCurrency,
  type LeaveWithPaidFlag,
} from "@/lib/attendance/salary";
import {
  formatDateInZone,
  formatMinutesAsHours,
  formatTimeInZone,
  getDateStringInZone,
  getEffectiveWorkedMinutes,
} from "@/lib/utils";
import type {
  AttendanceRecord,
  Company,
  CompanyRules,
  EmployeeBenefit,
  EmployeeDetails,
  Holiday,
  Office,
  Profile,
  Shift,
  UserRole,
} from "@/types/database";

export interface AdminEmployeeRow extends Profile {
  employee_details: EmployeeDetails | EmployeeDetails[] | null;
  company:
    | Pick<Company, "id" | "name" | "timezone">
    | Pick<Company, "id" | "name" | "timezone">[]
    | null;
}

type RuleLite = Pick<
  CompanyRules,
  | "company_id"
  | "min_full_day_hours"
  | "grace_period_minutes"
  | "weekly_off_days"
  | "show_salary_to_manager"
  | "salary_currency"
>;

export function AdminEmployeesClient({
  employees,
  companies,
  offices,
  shifts,
  companyRules,
  holidays,
  recentAttendance,
  approvedLeaves = [],
  employeeBenefits = [],
  canManage,
  userRole,
  serverNowIso,
}: {
  employees: AdminEmployeeRow[];
  companies: Company[];
  offices: Office[];
  shifts: Shift[];
  companyRules: RuleLite[];
  holidays: Pick<Holiday, "company_id" | "holiday_date">[];
  recentAttendance: AttendanceRecord[];
  approvedLeaves?: LeaveWithPaidFlag[];
  employeeBenefits?: EmployeeBenefit[];
  canManage: boolean;
  userRole: UserRole;
  serverNowIso?: string;
}) {
  const [refNowMs] = useState(() => (serverNowIso ? Date.parse(serverNowIso) : Date.now()));
  const router = useRouter();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [payrollMonth, setPayrollMonth] = useState(() => new Date().toISOString().slice(0, 7));

  // Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminEmployeeRow | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [empCode, setEmpCode] = useState("");
  const [tempPassword, setTempPassword] = useState("TempPass@123");
  const [companyId, setCompanyId] = useState(companies[0]?.id || "");
  const [department, setDepartment] = useState("Engineering");
  const [designation, setDesignation] = useState("Software Engineer");
  const [shiftId, setShiftId] = useState("");
  const [officeId, setOfficeId] = useState("");
  const [phone, setPhone] = useState("");
  const [joiningDate, setJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [monthlySalary, setMonthlySalary] = useState("0");
  const [breakMinutes, setBreakMinutes] = useState("0");
  const [probationMonths, setProbationMonths] = useState("3");
  const [saving, setSaving] = useState(false);

  // Bulk CSV modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCompanyId, setBulkCompanyId] = useState(companies[0]?.id || "");
  const [csvText, setCsvText] = useState(
    "full_name,email,employee_code,department,designation,phone,temporary_password\nSara Khan,sara.khan@aaacompany.pk,AAA-199,Engineering,Frontend Developer,+92-300-0000199,TempPass@123"
  );
  const [importing, setImporting] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<AdminEmployeeRow | null>(null);
  const [newTempPassword, setNewTempPassword] = useState("ResetPass@123");

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<AdminEmployeeRow | null>(null);

  // Profile history & salary drawer/modal
  const [historyTarget, setHistoryTarget] = useState<AdminEmployeeRow | null>(null);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const canViewAndResetPasswords = userRole === "super_admin" || userRole === "company_admin";

  // Employee Benefits Modal (Super Admin & Company Admin)
  const [benefitsTarget, setBenefitsTarget] = useState<AdminEmployeeRow | null>(null);
  const [benefitName, setBenefitName] = useState("Medical Allowance");
  const [benefitType, setBenefitType] = useState<"allowance" | "paid_leave" | "other">("allowance");
  const [benefitAmount, setBenefitAmount] = useState("10000");
  const [benefitUnit, setBenefitUnit] = useState("PKR/month");
  const [benefitAfterMonths, setBenefitAfterMonths] = useState("3");
  const [benefitNotes, setBenefitNotes] = useState("");
  const [savingBenefit, setSavingBenefit] = useState(false);

  const ruleMap = useMemo(
    () => new Map(companyRules.map((r) => [r.company_id, r])),
    [companyRules]
  );

  const getDetails = (row: AdminEmployeeRow): EmployeeDetails | null => {
    if (!row.employee_details) return null;
    return Array.isArray(row.employee_details)
      ? row.employee_details[0] || null
      : row.employee_details;
  };

  const getCompany = (row: AdminEmployeeRow) => {
    if (!row.company) return null;
    return Array.isArray(row.company) ? row.company[0] || null : row.company;
  };

  const canRowShowSalary = (compId: string | null | undefined) => {
    const rule = compId ? ruleMap.get(compId) : undefined;
    return canViewEmployeeSalary(userRole, rule?.show_salary_to_manager ?? true);
  };

  const showAnySalaryColumn = useMemo(
    () => employees.some((e) => canRowShowSalary(e.company_id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [employees, userRole, companyRules]
  );

  const computeRowSalary = (row: AdminEmployeeRow) => {
    const det = getDetails(row);
    const rule = row.company_id ? ruleMap.get(row.company_id) : undefined;
    const [yrStr, moStr] = payrollMonth.split("-");
    const year = Number(yrStr) || new Date().getUTCFullYear();
    const monthOneIndexed = Number(moStr) || new Date().getUTCMonth() + 1;

    const empRecords = recentAttendance.filter(
      (r) => r.user_id === row.id && r.work_date.startsWith(payrollMonth)
    );
    const empLeaves = approvedLeaves.filter((l) => l.user_id === row.id);
    const empBreakMins = det?.break_minutes || 0;
    const workedMinutes = empRecords.reduce(
      (sum, r) => sum + getEffectiveWorkedMinutes(r, refNowMs, empBreakMins),
      0
    );

    const compHolidays = holidays
      .filter((h) => h.company_id === row.company_id && h.holiday_date.startsWith(payrollMonth))
      .map((h) => h.holiday_date);

    const calc = calculateMonthlySalary({
      monthlySalary: Number(det?.monthly_salary || 0),
      workedMinutes,
      year,
      monthOneIndexed,
      minFullDayHours: Number(rule?.min_full_day_hours || 8),
      weeklyOffDays: rule?.weekly_off_days || [0],
      holidayDatesInMonth: compHolidays,
      gracePeriodMinutes: Number(rule?.grace_period_minutes ?? 15),
      attendanceRecords: empRecords,
      approvedLeaves: empLeaves,
      referenceNowMs: refNowMs,
      defaultBreakMinutes: empBreakMins,
    });

    return {
      ...calc,
      workedMinutes,
      currency: rule?.salary_currency || "PKR",
    };
  };

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const e of employees) {
      const d = getDetails(e);
      if (d?.department) set.add(d.department);
    }
    return Array.from(set).sort();
  }, [employees]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      const det = getDetails(e);
      if (statusFilter !== "all" && e.status !== statusFilter) return false;
      if (deptFilter !== "all" && det?.department !== deptFilter) return false;
      if (q) {
        const hay =
          `${e.full_name} ${e.email} ${e.employee_code || ""} ${det?.department || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [employees, search, deptFilter, statusFilter]);

  const companyOffices = useMemo(
    () => offices.filter((o) => o.company_id === companyId),
    [offices, companyId]
  );
  const companyShifts = useMemo(
    () => shifts.filter((s) => s.company_id === companyId),
    [shifts, companyId]
  );

  const openCreate = () => {
    setEditing(null);
    setFullName("");
    setEmail("");
    setEmpCode("");
    setTempPassword("TempPass@123");
    const defaultComp = companies[0]?.id || "";
    setCompanyId(defaultComp);
    setDepartment("Engineering");
    setDesignation("Staff");
    setShiftId("");
    setOfficeId("");
    setPhone("");
    setJoiningDate(new Date().toISOString().slice(0, 10));
    setMonthlySalary("0");
    setBreakMinutes("0");
    setProbationMonths("3");
    setModalOpen(true);
  };

  const openEdit = (row: AdminEmployeeRow) => {
    const det = getDetails(row);
    setEditing(row);
    setFullName(row.full_name);
    setEmail(row.email);
    setEmpCode(row.employee_code || "");
    setCompanyId(row.company_id || companies[0]?.id || "");
    setDepartment(det?.department || "General");
    setDesignation(det?.designation || "Staff");
    setShiftId(det?.shift_id || "");
    setOfficeId(det?.office_id || "");
    setPhone(det?.phone || "");
    setJoiningDate(det?.joining_date || new Date().toISOString().slice(0, 10));
    setMonthlySalary(String(det?.monthly_salary ?? 0));
    setBreakMinutes(String(det?.break_minutes ?? 0));
    setProbationMonths(String(det?.probation_months ?? 3));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const canSetSalary = canRowShowSalary(companyId);
      const salaryVal = canSetSalary ? Math.max(0, Number(monthlySalary) || 0) : undefined;
      const breakVal = Math.max(0, Math.min(180, Number(breakMinutes) || 0));
      const probationVal = Math.max(0, Math.min(60, Number(probationMonths) || 0));

      if (editing) {
        const res = await fetch(`/api/admin/employees/${editing.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName,
            employee_code: empCode || null,
            company_id: companyId,
            department,
            designation,
            shift_id: shiftId || null,
            office_id: officeId || null,
            phone: phone || null,
            joining_date: joiningDate,
            break_minutes: breakVal,
            probation_months: probationVal,
            ...(salaryVal !== undefined ? { monthly_salary: salaryVal } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast({ title: "Update failed", description: data.error, type: "error" });
          return;
        }
        toast({ title: "Employee updated", type: "success" });
      } else {
        const res = await fetch("/api/admin/employees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: fullName,
            email,
            employee_code: empCode || null,
            temporary_password: tempPassword,
            company_id: companyId,
            department,
            designation,
            shift_id: shiftId || null,
            office_id: officeId || null,
            phone: phone || null,
            joining_date: joiningDate,
            break_minutes: breakVal,
            probation_months: probationVal,
            monthly_salary: salaryVal ?? 0,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast({ title: "Create failed", description: data.error, type: "error" });
          return;
        }
        toast({
          title: "Employee created",
          description: `${fullName} must change password on first login.`,
          type: "success",
        });
      }
      setModalOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (row: AdminEmployeeRow) => {
    const nextStatus = row.status === "active" ? "inactive" : "active";
    const res = await fetch(`/api/admin/employees/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      toast({ title: `Employee ${nextStatus}`, type: "info" });
      router.refresh();
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const res = await fetch(`/api/admin/employees/${resetTarget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reset_password: newTempPassword }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Reset failed", description: data.error, type: "error" });
      return;
    }
    toast({
      title: "Password reset",
      description: "User will be forced to change it at login.",
      type: "success",
    });
    setResetTarget(null);
  };

  const handleResetDevice = async (row: AdminEmployeeRow) => {
    const res = await fetch(`/api/admin/employees/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reset_device_binding: true }),
    });
    if (res.ok) {
      toast({
        title: "Device binding cleared",
        description: `${row.full_name} can bind a new phone.`,
        type: "info",
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/employees/${deleteTarget.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Employee deleted", type: "info" });
      setDeleteTarget(null);
      router.refresh();
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    try {
      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        toast({
          title: "Invalid CSV",
          description: "Include a header row and at least 1 employee row.",
          type: "error",
        });
        return;
      }
      const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
      const rows = lines.slice(1).map((line) => {
        const cols = line.split(",").map((c) => c.trim());
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = cols[i] || "";
        });
        return {
          full_name: obj.full_name,
          email: obj.email,
          employee_code: obj.employee_code || null,
          department: obj.department || "General",
          designation: obj.designation || "Staff",
          phone: obj.phone || null,
          temporary_password: obj.temporary_password || "TempPass@123",
        };
      });

      const res = await fetch("/api/admin/employees/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_id: bulkCompanyId, employees: rows }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Bulk import failed", description: data.error, type: "error" });
        return;
      }
      toast({
        title: "CSV Import Complete",
        description: `${data.importedCount} of ${rows.length} employees created.`,
        type: "success",
      });
      setBulkOpen(false);
      router.refresh();
    } finally {
      setImporting(false);
    }
  };

  const historyRecords = useMemo(() => {
    if (!historyTarget) return [];
    return recentAttendance.filter((r) => r.user_id === historyTarget.id);
  }, [historyTarget, recentAttendance]);

  const historyStats = useMemo(() => {
    const tz = (historyTarget && getCompany(historyTarget)?.timezone) || "Asia/Karachi";
    const empBreakMins = historyTarget ? getDetails(historyTarget)?.break_minutes || 0 : 0;
    const baseMs = refNowMs;
    const dates: string[] = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(baseMs - i * 86400000);
      dates.push(getDateStringInZone(d, tz));
    }
    const cutoffStr = dates[0] || "";
    const last30 = historyRecords.filter((r) => r.work_date >= cutoffStr);

    const byDate = new Map<string, AttendanceRecord[]>();
    for (const r of last30) {
      const list = byDate.get(r.work_date) || [];
      list.push(r);
      byDate.set(r.work_date, list);
    }

    const chartData = dates.map((iso) => {
      const dayRecs = byDate.get(iso) || [];
      const dayWorked = dayRecs.reduce(
        (sum, r) => sum + getEffectiveWorkedMinutes(r, refNowMs, empBreakMins),
        0
      );
      return {
        date: iso.slice(5),
        hours: Number((dayWorked / 60).toFixed(1)),
        status: dayRecs[0]?.status || "none",
      };
    });

    const totalMinutes = last30.reduce(
      (sum, r) => sum + getEffectiveWorkedMinutes(r, refNowMs, empBreakMins),
      0
    );

    return {
      present: last30.filter((r) => r.status === "present").length,
      late: last30.filter((r) => r.status === "late").length,
      absent: last30.filter((r) => r.status === "absent").length,
      totalMinutes,
      chartData,
    };
  }, [historyRecords, historyTarget, refNowMs]);

  const historySalary = useMemo(() => {
    if (!historyTarget || !canRowShowSalary(historyTarget.company_id)) return null;
    return computeRowSalary(historyTarget);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyTarget, payrollMonth, recentAttendance, approvedLeaves, companyRules, holidays]);

  const targetBenefitsList = useMemo(() => {
    const activeTarget = benefitsTarget || historyTarget;
    if (!activeTarget) return [];
    const joining = getDetails(activeTarget)?.joining_date;
    return employeeBenefits
      .filter((b) => b.user_id === activeTarget.id)
      .map((b) => evaluateEmployeeBenefit(b, joining));
  }, [benefitsTarget, historyTarget, employeeBenefits]);

  const handleAddBenefit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!benefitsTarget) return;
    setSavingBenefit(true);
    try {
      const res = await fetch(`/api/admin/employees/${benefitsTarget.id}/benefits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: benefitName,
          benefit_type: benefitType,
          amount: Math.max(0, Number(benefitAmount) || 0),
          unit: benefitUnit,
          allocation_after_months: Math.max(0, Math.min(60, Number(benefitAfterMonths) || 0)),
          notes: benefitNotes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Benefit error", description: data.error, type: "error" });
        return;
      }
      toast({
        title: "Benefit assigned",
        description: `${benefitName} is now visible on ${benefitsTarget.full_name}'s portal.`,
        type: "success",
      });
      setBenefitNotes("");
      router.refresh();
    } finally {
      setSavingBenefit(false);
    }
  };

  const handleDeleteBenefit = async (userId: string, benefitId: string) => {
    const res = await fetch(
      `/api/admin/employees/${userId}/benefits?benefitId=${encodeURIComponent(benefitId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      toast({ title: "Benefit removed", type: "info" });
      router.refresh();
    }
  };

  const handleQuickMarkAttendance = async (
    emp: AdminEmployeeRow,
    status: "present" | "absent"
  ) => {
    if (!emp.company_id) return;
    const rule = ruleMap.get(emp.company_id);
    const tz = getCompany(emp)?.timezone || "Asia/Karachi";
    const todayStr = getDateStringInZone(new Date(refNowMs), tz);
    const defaultMins =
      status === "present" ? Math.round(Number(rule?.min_full_day_hours || 8) * 60) : 0;

    const res = await fetch("/api/admin/attendance/correct", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        user_id: emp.id,
        company_id: emp.company_id,
        work_date: todayStr,
        status,
        worked_minutes: defaultMins,
        late_minutes: 0,
        correction_reason: `Marked ${status} manually by Super Admin`,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Update failed", description: data.error, type: "error" });
      return;
    }
    toast({
      title: `Marked ${status === "present" ? "Present" : "Absent"}`,
      description: `${emp.full_name} set to ${status} for ${todayStr}.`,
      type: "success",
    });
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            {canManage ? "Employees Directory & Payroll" : "Company Employees & Monthly Graphs"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {canManage
              ? "Provision accounts, assign shifts & offices, and calculate working-hours salaries"
              : "View assigned company employee details and 30-day attendance performance"}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setBulkOpen(true)}>
              <Upload className="h-4 w-4" />
              Bulk CSV Import
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Add Employee
            </Button>
          </div>
        )}
      </div>

      {/* Filters */}
      <GlassCard className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Search name, email, code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="suspended">Suspended</option>
        </Select>
        {showAnySalaryColumn && (
          <Input
            type="month"
            aria-label="Payroll month"
            value={payrollMonth}
            onChange={(e) => setPayrollMonth(e.target.value)}
          />
        )}
      </GlassCard>

      {/* Table */}
      <GlassCard>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<UserPlus className="h-6 w-6" />}
            title="No matching employees"
            description="Adjust your filters or add a new employee."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4">Employee</th>
                  <th className="py-2.5 pr-4">Company</th>
                  <th className="py-2.5 pr-4">Department</th>
                  {showAnySalaryColumn && (
                    <th className="py-2.5 pr-4">Salary ({payrollMonth})</th>
                  )}
                  {canViewAndResetPasswords && <th className="py-2.5 pr-4">Password</th>}
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                {filtered.map((row) => {
                  const det = getDetails(row);
                  const comp = getCompany(row);
                  const rowSalaryAllowed = canRowShowSalary(row.company_id);
                  const sal = rowSalaryAllowed ? computeRowSalary(row) : null;

                  return (
                    <tr key={row.id}>
                      <td className="py-3 pr-4">
                        <p className="font-bold">{row.full_name}</p>
                        <p className="text-[11px] text-slate-500">
                          {row.email} {row.employee_code ? `· ${row.employee_code}` : ""}
                        </p>
                      </td>
                      <td className="py-3 pr-4 font-medium">{comp?.name || "—"}</td>
                      <td className="py-3 pr-4">
                        <p className="font-medium">{det?.department || "General"}</p>
                        <p className="text-[11px] text-slate-500">{det?.designation || "Staff"}</p>
                      </td>
                      {showAnySalaryColumn && (
                        <td className="py-3 pr-4">
                          {sal ? (
                            <div>
                              <p className="font-bold text-emerald-600 dark:text-emerald-400">
                                {formatCurrency(sal.calculatedSalary, sal.currency)}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                Base {formatCurrency(sal.monthlySalary, sal.currency)} ·{" "}
                                {sal.workedHours}h / {sal.expectedMonthlyHours}h
                              </p>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">Hidden</span>
                          )}
                        </td>
                      )}
                      {canViewAndResetPasswords && (
                        <td className="py-3 pr-4">
                          {row.stored_password ? (
                            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white/70 px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800/70">
                              <span>{revealedIds[row.id] ? row.stored_password : "••••••••"}</span>
                              <button
                                type="button"
                                aria-label={revealedIds[row.id] ? "Hide password" : "Reveal password"}
                                onClick={() =>
                                  setRevealedIds((prev) => ({ ...prev, [row.id]: !prev[row.id] }))
                                }
                                className="text-slate-400 hover:text-indigo-500 cursor-pointer"
                              >
                                {revealedIds[row.id] ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label="Copy password"
                                onClick={() => {
                                  navigator.clipboard.writeText(row.stored_password || "");
                                  toast({ title: "Password copied", type: "info" });
                                }}
                                className="text-slate-400 hover:text-indigo-500 cursor-pointer"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">Reset to view</span>
                          )}
                        </td>
                      )}
                      <td className="py-3 pr-4">
                        <Badge tone={row.status === "active" ? "success" : "danger"}>
                          {row.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1">
                          <Button
                            variant={canManage ? "ghost" : "secondary"}
                            size="sm"
                            onClick={() => setHistoryTarget(row)}
                            title="View Details & Monthly Graph"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {!canManage && <span>Details & Month Graph</span>}
                          </Button>
                          {canManage && (
                            <>
                                <Button variant="secondary" size="sm" onClick={() => openEdit(row)}>
                                Edit
                              </Button>
                              {canViewAndResetPasswords && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => {
                                      setBenefitName("Medical Allowance");
                                      setBenefitType("allowance");
                                      setBenefitAmount("10000");
                                      setBenefitUnit(`${ruleMap.get(row.company_id || "")?.salary_currency || "PKR"}/month`);
                                      setBenefitAfterMonths(String(det?.probation_months ?? 3));
                                      setBenefitsTarget(row);
                                    }}
                                    title="Benefits & Probation"
                                  >
                                    <Gift className="h-3.5 w-3.5 text-emerald-500" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setResetTarget(row)}
                                    title="Reset Password"
                                  >
                                    <KeyRound className="h-3.5 w-3.5" />
                                  </Button>
                                </>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleResetDevice(row)}
                                title="Unbind Device"
                              >
                                <Smartphone className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleStatus(row)}
                                title={row.status === "active" ? "Deactivate" : "Reactivate"}
                              >
                                {row.status === "active" ? (
                                  <UserMinus className="h-3.5 w-3.5 text-amber-500" />
                                ) : (
                                  <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setDeleteTarget(row)}
                                title="Delete"
                              >
                                <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {/* Add / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.full_name}` : "Add New Employee"}
        size="xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name</label>
              <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Employee ID / Code</label>
              <Input value={empCode} onChange={(e) => setEmpCode(e.target.value)} placeholder="AAA-106" />
            </div>
            {!editing && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Email</label>
                  <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Temporary Password</label>
                  <Input
                    required
                    minLength={8}
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                  />
                </div>
              </>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold">Company</label>
              <Select value={companyId} onChange={(e) => setCompanyId(e.target.value)} required>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Joining Date</label>
              <Input type="date" value={joiningDate} onChange={(e) => setJoiningDate(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Department</label>
              <Input required value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Designation</label>
              <Input required value={designation} onChange={(e) => setDesignation(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned Office</label>
              <Select value={officeId} onChange={(e) => setOfficeId(e.target.value)}>
                <option value="">Any Company Office (Closest)</option>
                {companyOffices.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned Shift</label>
              <Select value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
                <option value="">Company Default Shift</option>
                {companyShifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Phone</label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92-300-..." />
            </div>
            {canRowShowSalary(companyId) && (
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Monthly Base Salary ({ruleMap.get(companyId)?.salary_currency || "PKR"})
                </label>
                <Input
                  type="number"
                  min={0}
                  step="100"
                  value={monthlySalary}
                  onChange={(e) => setMonthlySalary(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Break Option (Timetable)
              </label>
              <Select value={breakMinutes} onChange={(e) => setBreakMinutes(e.target.value)}>
                <option value="0">No Break (8h working = 8h duty)</option>
                <option value="30">30 Mins Break</option>
                <option value="60">1 Hour Break (8h working + 1h break = 9h duty)</option>
                <option value="90">1.5 Hours Break</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                Probation Period (Months)
              </label>
              <Select value={probationMonths} onChange={(e) => setProbationMonths(e.target.value)}>
                <option value="0">No Probation (Benefits Day 1)</option>
                <option value="1">1 Month Probation</option>
                <option value="2">2 Months Probation</option>
                <option value="3">3 Months Probation (Default)</option>
                <option value="6">6 Months Probation</option>
                <option value="12">12 Months Probation</option>
              </Select>
            </div>
          </div>

          <Button type="submit" disabled={saving} className="w-full">
            {saving ? "Saving..." : editing ? "Save Changes" : "Create Employee Account"}
          </Button>
        </form>
      </Modal>

      {/* Bulk CSV Import */}
      <Modal
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Bulk Import Employees (CSV)"
        description="Paste CSV rows with columns: full_name,email,employee_code,department,designation,phone,temporary_password"
      >
        <form onSubmit={handleBulkImport} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Target Company</label>
            <Select value={bulkCompanyId} onChange={(e) => setBulkCompanyId(e.target.value)}>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <Textarea rows={7} value={csvText} onChange={(e) => setCsvText(e.target.value)} />
          <Button type="submit" disabled={importing} className="w-full">
            {importing ? "Importing..." : "Import Employees"}
          </Button>
        </form>
      </Modal>

      {/* Reset Password */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={`Reset Password for ${resetTarget?.full_name}`}
        size="sm"
      >
        <form onSubmit={handleResetPassword} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">New Temporary Password</label>
            <Input
              required
              minLength={8}
              value={newTempPassword}
              onChange={(e) => setNewTempPassword(e.target.value)}
            />
          </div>
          <Button type="submit" className="w-full">
            Reset Password
          </Button>
        </form>
      </Modal>

      {/* Employee Details, Working-Hours Salary & 30-Day Monthly Attendance Graph Modal */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={`${historyTarget?.full_name || "Employee"} — Monthly Graph & Details`}
        size="xl"
      >
        {historyTarget && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Column: Profile, Payroll, Benefits & Super Admin Quick Mark */}
            <div className="space-y-3 lg:col-span-5">
              <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-slate-200/70 bg-white/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50">
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Email</p>
                  <p className="truncate font-semibold">{historyTarget.email}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Code / Phone</p>
                  <p className="font-semibold">
                    {historyTarget.employee_code || "—"} · {getDetails(historyTarget)?.phone || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Department</p>
                  <p className="font-semibold">
                    {getDetails(historyTarget)?.department || "General"} (
                    {getDetails(historyTarget)?.designation || "Staff"})
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase text-slate-500">Joining &amp; Timetable</p>
                  <p className="font-semibold">
                    {getDetails(historyTarget)?.joining_date || "—"} ·{" "}
                    {(getDetails(historyTarget)?.break_minutes || 0) > 0
                      ? `${Math.round(((getDetails(historyTarget)?.break_minutes || 0) / 60) * 10) / 10}h break`
                      : "No break"}
                  </p>
                </div>
              </div>

              {/* Working-Hours Salary Breakdown (Admin + permitted Manager only) */}
              {historySalary && (
                <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                      <Banknote className="h-4 w-4" />
                      Daily-Basis Payroll ({payrollMonth})
                    </span>
                    <span className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(historySalary.calculatedSalary, historySalary.currency)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <div>
                      Base: <b>{formatCurrency(historySalary.monthlySalary, historySalary.currency)}</b>
                    </div>
                    <div>
                      Daily Rate: <b>{formatCurrency(historySalary.dailyRate, historySalary.currency)}/day</b>
                    </div>
                    <div>
                      Hourly Rate: <b>{formatCurrency(historySalary.hourlyRate, historySalary.currency)}/hr</b>
                    </div>
                    <div>
                      Worked:{" "}
                      <b>
                        {historySalary.workedHours}h / {historySalary.expectedMonthlyHours}h
                      </b>
                    </div>
                    <div className="text-rose-600 dark:text-rose-400">
                      Late Ded. ({historySalary.lateHours}h):{" "}
                      <b>-{formatCurrency(historySalary.lateDeduction, historySalary.currency)}</b>
                    </div>
                    <div className="text-rose-600 dark:text-rose-400">
                      Unpaid Leave ({historySalary.unpaidLeaveHours}h):{" "}
                      <b>-{formatCurrency(historySalary.unpaidLeaveDeduction, historySalary.currency)}</b>
                    </div>
                  </div>
                  {historySalary.dailyBreakdown.length > 0 && (
                    <div className="max-h-32 space-y-1 overflow-y-auto border-t border-emerald-500/20 pt-2">
                      {historySalary.dailyBreakdown.map((day) => (
                        <div
                          key={day.workDate}
                          className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="font-mono text-slate-500">{day.workDate}</span>
                          <span>
                            {day.workedHours}h worked
                            {day.breakHours > 0 ? ` · ${day.breakHours}h break` : ""}
                            {day.lateHours > 0 ? ` · ${day.lateHours}h late` : ""}
                            {day.paidLeaveHours > 0 ? ` · +${day.paidLeaveHours}h paid lv` : ""}
                            {day.unpaidLeaveHours > 0 ? ` · -${day.unpaidLeaveHours}h unpaid lv` : ""}
                          </span>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(day.dailyEarned, historySalary.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Assigned Benefits & Probation Status */}
              <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-3 text-xs">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-indigo-600 dark:text-indigo-300">
                    <Gift className="h-4 w-4 shrink-0" />
                    Benefits Package (
                    {isEmployeeInProbation(
                      getDetails(historyTarget)?.joining_date,
                      getDetails(historyTarget)?.probation_months ?? 3
                    ).inProbation
                      ? `Probation ${getDetails(historyTarget)?.probation_months ?? 3} mo`
                      : "Completed"}
                    )
                  </span>
                  {canViewAndResetPasswords && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const detH = getDetails(historyTarget);
                        setBenefitAfterMonths(String(detH?.probation_months ?? 3));
                        setBenefitsTarget(historyTarget);
                      }}
                    >
                      Manage
                    </Button>
                  )}
                </div>
                {targetBenefitsList.length === 0 ? (
                  <p className="text-[11px] text-slate-500">No benefits added yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {targetBenefitsList.map((b) => (
                      <div key={b.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <div>
                          <span className="font-semibold">{b.name}</span>{" "}
                          <span className="text-slate-500">
                            ({b.amount} {b.unit})
                          </span>
                        </div>
                        <Badge tone={b.isAllocated ? "success" : "warning"}>{b.statusLabel}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {userRole === "super_admin" && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/70 bg-white/55 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/55">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Super Admin Override (Today):
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleQuickMarkAttendance(historyTarget, "present")}
                    >
                      Mark Present
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleQuickMarkAttendance(historyTarget, "absent")}
                    >
                      Mark Absent
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Stats, 30-Day Graph & Recent Attendance */}
            <div className="space-y-3 lg:col-span-7">
              <div className="grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-xl bg-emerald-500/10 p-2">
                  <p className="text-[10px] text-slate-500">Present</p>
                  <p className="text-base font-extrabold text-emerald-500">{historyStats.present}</p>
                </div>
                <div className="rounded-xl bg-amber-500/10 p-2">
                  <p className="text-[10px] text-slate-500">Late</p>
                  <p className="text-base font-extrabold text-amber-500">{historyStats.late}</p>
                </div>
                <div className="rounded-xl bg-rose-500/10 p-2">
                  <p className="text-[10px] text-slate-500">Absent</p>
                  <p className="text-base font-extrabold text-rose-500">{historyStats.absent}</p>
                </div>
                <div className="rounded-xl bg-indigo-500/10 p-2">
                  <p className="text-[10px] text-slate-500">Worked</p>
                  <p className="text-sm font-extrabold text-indigo-500">
                    {formatMinutesAsHours(historyStats.totalMinutes)}
                  </p>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold">30-Day Daily Hours Worked Graph</p>
                <EmployeeMonthlyChart data={historyStats.chartData} />
              </div>

              {historyRecords.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  No recent attendance records found.
                </p>
              ) : (
                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {historyRecords.slice(0, 15).map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200/70 p-2.5 text-xs dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold">{formatDateInZone(r.work_date)}</p>
                        <p className="text-[11px] text-slate-500">
                          In: {formatTimeInZone(r.check_in_at)} · Out:{" "}
                          {formatTimeInZone(r.check_out_at)}{" "}
                          {r.auto_checked_out ? "(Auto) " : ""}·{" "}
                          {formatMinutesAsHours(
                            getEffectiveWorkedMinutes(
                              r,
                              refNowMs,
                              getDetails(historyTarget)?.break_minutes || 0
                            )
                          )}
                          {r.check_in_at && !r.check_out_at ? " (Live)" : ""}
                        </p>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Benefits Management Modal (Super Admin & Company Admin) */}
      <Modal
        open={Boolean(benefitsTarget)}
        onClose={() => setBenefitsTarget(null)}
        title={`Benefits & Probation — ${benefitsTarget?.full_name || ""}`}
        description="Assigned benefits show in the employee portal immediately from Day 1 and unlock automatically once probation/allocation months complete."
        size="xl"
      >
        {benefitsTarget && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <form
              onSubmit={handleAddBenefit}
              className="space-y-3 rounded-2xl border border-slate-200/70 p-3.5 lg:col-span-6 dark:border-slate-800"
            >
              <div className="grid gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Benefit Name</label>
                  <Input
                    required
                    placeholder="Medical Allowance / Fuel Allowance / Paid Leaves"
                    value={benefitName}
                    onChange={(e) => setBenefitName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Category</label>
                  <Select
                    value={benefitType}
                    onChange={(e) => {
                      const nextType = e.target.value as "allowance" | "paid_leave" | "other";
                      setBenefitType(nextType);
                      if (nextType === "paid_leave") setBenefitUnit("days/year");
                    }}
                  >
                    <option value="allowance">Allowance (Medical, Fuel, Mobile)</option>
                    <option value="paid_leave">Paid Leaves Quota</option>
                    <option value="other">Other Perk / Bonus</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Amount / Quota</label>
                  <Input
                    type="number"
                    min={0}
                    step="any"
                    required
                    value={benefitAmount}
                    onChange={(e) => setBenefitAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Unit</label>
                  <Input
                    required
                    placeholder="PKR/month or days/year"
                    value={benefitUnit}
                    onChange={(e) => setBenefitUnit(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Auto-Allocate Timing
                  </label>
                  <Select
                    value={benefitAfterMonths}
                    onChange={(e) => setBenefitAfterMonths(e.target.value)}
                  >
                    <option value="0">Immediately (Day 1)</option>
                    <option value="1">After 1 Month</option>
                    <option value="2">After 2 Months</option>
                    <option value="3">After 3 Months (Probation)</option>
                    <option value="6">After 6 Months</option>
                    <option value="12">After 12 Months</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Notes (optional)</label>
                  <Input
                    placeholder="Coverage details or policy notes..."
                    value={benefitNotes}
                    onChange={(e) => setBenefitNotes(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" disabled={savingBenefit} className="w-full">
                {savingBenefit ? "Adding..." : "Add Benefit to Employee"}
              </Button>
            </form>

            <div className="max-h-72 space-y-2 overflow-y-auto lg:col-span-6">
              {targetBenefitsList.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No benefits assigned to this employee yet.
                </p>
              ) : (
                targetBenefitsList.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 p-2.5 text-xs dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="font-bold">
                        {b.name} — {b.amount} {b.unit}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge tone={b.isAllocated ? "success" : "warning"}>{b.statusLabel}</Badge>
                        {b.notes && <span className="text-[11px] text-slate-500">{b.notes}</span>}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteBenefit(benefitsTarget.id, b.id)}
                      title="Remove benefit"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Employee?"
        message={`Delete "${deleteTarget?.full_name}" (${deleteTarget?.email}) permanently? All their attendance records will also be removed.`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
