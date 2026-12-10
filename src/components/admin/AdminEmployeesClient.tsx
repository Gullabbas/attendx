"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  KeyRound,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
  Eye,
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
import { useToast } from "@/components/providers/ToastProvider";
import { formatDateInZone, formatMinutesAsHours, formatTimeInZone } from "@/lib/utils";
import type {
  AttendanceRecord,
  Company,
  EmployeeDetails,
  Office,
  Profile,
  Shift,
} from "@/types/database";

export interface AdminEmployeeRow extends Profile {
  employee_details: EmployeeDetails | EmployeeDetails[] | null;
  company: Pick<Company, "id" | "name" | "timezone"> | Pick<Company, "id" | "name" | "timezone">[] | null;
}

export function AdminEmployeesClient({
  employees,
  companies,
  offices,
  shifts,
  recentAttendance,
}: {
  employees: AdminEmployeeRow[];
  companies: Company[];
  offices: Office[];
  shifts: Shift[];
  recentAttendance: AttendanceRecord[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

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

  // Profile history drawer/modal
  const [historyTarget, setHistoryTarget] = useState<AdminEmployeeRow | null>(null);

  const getDetails = (row: AdminEmployeeRow): EmployeeDetails | null => {
    if (!row.employee_details) return null;
    return Array.isArray(row.employee_details) ? row.employee_details[0] || null : row.employee_details;
  };

  const getCompany = (row: AdminEmployeeRow) => {
    if (!row.company) return null;
    return Array.isArray(row.company) ? row.company[0] || null : row.company;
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
        const hay = `${e.full_name} ${e.email} ${e.employee_code || ""} ${det?.department || ""}`.toLowerCase();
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
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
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
    toast({ title: "Password reset", description: "User will be forced to change it at login.", type: "success" });
    setResetTarget(null);
  };

  const handleResetDevice = async (row: AdminEmployeeRow) => {
    const res = await fetch(`/api/admin/employees/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reset_device_binding: true }),
    });
    if (res.ok) {
      toast({ title: "Device binding cleared", description: `${row.full_name} can bind a new phone.`, type: "info" });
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
        toast({ title: "Invalid CSV", description: "Include a header row and at least 1 employee row.", type: "error" });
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Employees Directory</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Provision accounts, assign shifts & offices, bulk import CSV, and manage access
          </p>
        </div>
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
      </div>

      {/* Filters */}
      <GlassCard className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative sm:col-span-2">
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
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                {filtered.map((row) => {
                  const det = getDetails(row);
                  const comp = getCompany(row);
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
                      <td className="py-3 pr-4">
                        <Badge tone={row.status === "active" ? "success" : "danger"}>
                          {row.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setHistoryTarget(row)} title="View History">
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => openEdit(row)}>
                            Edit
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setResetTarget(row)}
                            title="Reset Password"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </Button>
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
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name</label>
              <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Employee ID / Code</label>
              <Input value={empCode} onChange={(e) => setEmpCode(e.target.value)} placeholder="AAA-106" />
            </div>
          </div>

          {!editing && (
            <div className="grid gap-3 sm:grid-cols-2">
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
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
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
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Department</label>
              <Input required value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Designation</label>
              <Input required value={designation} onChange={(e) => setDesignation(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Phone</label>
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+92-300-..." />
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

      {/* Employee Attendance History Modal */}
      <Modal
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={`${historyTarget?.full_name || "Employee"} — Recent Attendance`}
      >
        {historyRecords.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No recent attendance records found.</p>
        ) : (
          <div className="space-y-2">
            {historyRecords.slice(0, 15).map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-xl border border-slate-200/70 p-2.5 text-xs dark:border-slate-800"
              >
                <div>
                  <p className="font-semibold">{formatDateInZone(r.work_date)}</p>
                  <p className="text-[11px] text-slate-500">
                    In: {formatTimeInZone(r.check_in_at)} · Out: {formatTimeInZone(r.check_out_at)} ·{" "}
                    {formatMinutesAsHours(r.worked_minutes)}
                  </p>
                </div>
                <StatusBadge status={r.status} />
              </div>
            ))}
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
