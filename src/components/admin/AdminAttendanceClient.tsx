"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Edit3, ShieldAlert, UserCheck } from "lucide-react";
import {
  Badge,
  Button,
  GlassCard,
  Input,
  Modal,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";
import {
  formatDateInZone,
  formatDistance,
  formatMinutesAsHours,
  formatTimeInZone,
  getEffectiveWorkedMinutes,
} from "@/lib/utils";
import type { AttendanceAttempt, AttendanceRecord, AttendanceStatus } from "@/types/database";

export interface AttendanceRecordRow extends AttendanceRecord {
  profile: { full_name: string; email: string } | { full_name: string; email: string }[] | null;
  company: { name: string; timezone: string } | { name: string; timezone: string }[] | null;
  office: { name: string } | { name: string }[] | null;
}

export interface AttemptRow extends AttendanceAttempt {
  profile: { full_name: string } | { full_name: string }[] | null;
  company: { name: string } | { name: string }[] | null;
}

function shiftIsoDate(baseIso: string, deltaDays: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function AdminAttendanceClient({
  records,
  attempts,
  employees = [],
  canCorrect = true,
  isSuperAdmin = false,
  serverNowIso,
  todayDate,
}: {
  records: AttendanceRecordRow[];
  attempts: AttemptRow[];
  employees?: { id: string; full_name: string; email: string; company_id: string }[];
  canCorrect?: boolean;
  isSuperAdmin?: boolean;
  serverNowIso?: string;
  todayDate?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [refNowMs] = useState(() => (serverNowIso ? Date.parse(serverNowIso) : Date.now()));

  const [tab, setTab] = useState<"records" | "attempts">("records");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Correction modal
  const [correcting, setCorrecting] = useState<AttendanceRecordRow | null>(null);
  const [corrStatus, setCorrStatus] = useState<AttendanceStatus>("present");
  const [corrLate, setCorrLate] = useState(0);
  const [corrWorkedHours, setCorrWorkedHours] = useState("8");
  const [corrWorkedExtraMins, setCorrWorkedExtraMins] = useState("0");
  const [corrReason, setCorrReason] = useState("");
  const [saving, setSaving] = useState(false);

  const corrTotalWorkedMinutes = useMemo(() => {
    const hrs = Math.max(0, Number(corrWorkedHours) || 0);
    const mins = Math.max(0, Number(corrWorkedExtraMins) || 0);
    return Math.min(1440, Math.round(hrs * 60 + mins));
  }, [corrWorkedHours, corrWorkedExtraMins]);

  // Super Admin Manual / Bulk Present/Absent modal
  const defaultToday = todayDate || new Date().toISOString().slice(0, 10);
  const [markOpen, setMarkOpen] = useState(false);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>(() =>
    employees[0]?.id ? [employees[0].id] : []
  );
  const [empFilter, setEmpFilter] = useState("");
  const [markStartDate, setMarkStartDate] = useState(() => defaultToday);
  const [markEndDate, setMarkEndDate] = useState(() => defaultToday);
  const [markStatus, setMarkStatus] = useState<"present" | "absent">("present");
  const [markHours, setMarkHours] = useState("8");
  const [skipOffDays, setSkipOffDays] = useState(false);
  const [markReason, setMarkReason] = useState("Marked Present manually by Super Admin");
  const [marking, setMarking] = useState(false);

  const visibleModalEmployees = useMemo(() => {
    const q = empFilter.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) => e.full_name.toLowerCase().includes(q) || e.email.toLowerCase().includes(q)
    );
  }, [employees, empFilter]);

  const markDayCount = useMemo(() => {
    if (!markStartDate || !markEndDate || markStartDate > markEndDate) return 0;
    const s = Date.parse(`${markStartDate}T00:00:00Z`);
    const e = Date.parse(`${markEndDate}T00:00:00Z`);
    if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
    return Math.round((e - s) / 86400000) + 1;
  }, [markStartDate, markEndDate]);

  const toggleSelectedEmployee = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleManualDayMark = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUserIds.length === 0) {
      toast({ title: "Select employees", description: "Choose at least one employee.", type: "error" });
      return;
    }
    if (markDayCount <= 0) {
      toast({ title: "Invalid date range", description: "End date must be on or after start date.", type: "error" });
      return;
    }
    if (markDayCount > 62) {
      toast({ title: "Date range too large", description: "Select up to 62 days at once.", type: "error" });
      return;
    }

    setMarking(true);
    try {
      const workedMins =
        markStatus === "present" ? Math.max(0, Math.round((Number(markHours) || 8) * 60)) : 0;
      const res = await fetch("/api/admin/attendance/bulk-mark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_ids: selectedUserIds,
          start_date: markStartDate,
          end_date: markEndDate,
          status: markStatus,
          worked_minutes: workedMins,
          skip_off_days: skipOffDays,
          correction_reason: markReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Manual mark failed", description: data.error, type: "error" });
        return;
      }
      toast({
        title: `Marked ${markStatus === "present" ? "Present" : "Absent"}`,
        description: `Updated ${data.count} record(s) across ${data.employees_count} employee(s).`,
        type: "success",
      });
      setMarkOpen(false);
      router.refresh();
    } finally {
      setMarking(false);
    }
  };

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      const prof = Array.isArray(r.profile) ? r.profile[0] : r.profile;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (fromDate && r.work_date < fromDate) return false;
      if (toDate && r.work_date > toDate) return false;
      if (q && !(prof?.full_name || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }, [records, search, statusFilter, fromDate, toDate]);

  const openCorrect = (row: AttendanceRecordRow) => {
    setCorrecting(row);
    setCorrStatus(row.status);
    setCorrLate(row.late_minutes);
    const baseMins = Math.max(0, row.worked_minutes || 0);
    setCorrWorkedHours(String(Math.floor(baseMins / 60)));
    setCorrWorkedExtraMins(String(baseMins % 60));
    setCorrReason("");
  };

  const handleCorrectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correcting) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/attendance/correct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          record_id: correcting.id,
          status: corrStatus,
          late_minutes: Number(corrLate),
          worked_minutes: corrTotalWorkedMinutes,
          correction_reason: corrReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Correction failed", description: data.error, type: "error" });
        return;
      }
      toast({ title: "Attendance corrected & audited", type: "success" });
      setCorrecting(null);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Attendance & Punch Audit</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inspect daily records, issue audited manual corrections, and review GPS punch attempts
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isSuperAdmin && employees.length > 0 && (
            <Button
              size="sm"
              onClick={() => {
                setSelectedUserIds(employees[0]?.id ? [employees[0].id] : []);
                setEmpFilter("");
                setMarkStartDate(defaultToday);
                setMarkEndDate(defaultToday);
                setMarkStatus("present");
                setMarkHours("8");
                setSkipOffDays(false);
                setMarkReason("Marked Present manually by Super Admin");
                setMarkOpen(true);
              }}
            >
              <UserCheck className="h-4 w-4" />
              Mark Day / Bulk Present &amp; Absent
            </Button>
          )}
          <Button
            variant={tab === "records" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab("records")}
          >
            Attendance Records ({records.length})
          </Button>
          <Button
            variant={tab === "attempts" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setTab("attempts")}
          >
            All Punch Attempts ({attempts.length})
          </Button>
        </div>
      </div>

      {tab === "records" ? (
        <>
          <GlassCard className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              placeholder="Search employee name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All Statuses</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
              <option value="on_leave">On Leave</option>
              <option value="holiday">Holiday</option>
              <option value="weekly_off">Weekly Off</option>
            </Select>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </GlassCard>

          <GlassCard>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200/70 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 pr-4">Employee</th>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">In / Out</th>
                    <th className="py-2.5 pr-4">Distance</th>
                    <th className="py-2.5 pr-4">Worked</th>
                    <th className="py-2.5 pr-4">Status</th>
                    {canCorrect && <th className="py-2.5 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                  {filteredRecords.map((r) => {
                    const prof = Array.isArray(r.profile) ? r.profile[0] : r.profile;
                    const comp = Array.isArray(r.company) ? r.company[0] : r.company;
                    const tz = comp?.timezone || "Asia/Karachi";
                    return (
                      <tr key={r.id}>
                        <td className="py-3 pr-4">
                          <p className="font-bold">{prof?.full_name || "Employee"}</p>
                          <p className="text-[11px] text-slate-500">{comp?.name}</p>
                        </td>
                        <td className="py-3 pr-4">{formatDateInZone(r.work_date, tz)}</td>
                        <td className="py-3 pr-4 font-mono text-[11px]">
                          {formatTimeInZone(r.check_in_at, tz)} → {formatTimeInZone(r.check_out_at, tz)}
                          {r.missing_checkout && (
                            <span className="ml-1 text-rose-500">(missing out)</span>
                          )}
                        </td>
                        <td className="py-3 pr-4">{formatDistance(r.check_in_distance_m)}</td>
                        <td className="py-3 pr-4">
                          {formatMinutesAsHours(getEffectiveWorkedMinutes(r, refNowMs))}
                          {r.check_in_at && !r.check_out_at && (
                            <span className="ml-1 text-[10px] font-semibold text-emerald-500">
                              (Live)
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-1.5">
                            <StatusBadge status={r.status} />
                            {r.is_manual_correction && <Badge tone="info">Edited</Badge>}
                          </div>
                        </td>
                        {canCorrect && (
                          <td className="py-3 text-right">
                            <Button variant="secondary" size="sm" onClick={() => openCorrect(r)}>
                              <Edit3 className="h-3.5 w-3.5" />
                              Correct
                            </Button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </>
      ) : (
        <GlassCard>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4">Employee</th>
                  <th className="py-2.5 pr-4">Punch</th>
                  <th className="py-2.5 pr-4">Result</th>
                  <th className="py-2.5 pr-4">Distance / Acc</th>
                  <th className="py-2.5 pr-4">Coords</th>
                  <th className="py-2.5">Reason / Flags</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                {attempts.map((a) => {
                  const prof = Array.isArray(a.profile) ? a.profile[0] : a.profile;
                  return (
                    <tr key={a.id}>
                      <td className="py-3 pr-4 font-bold">{prof?.full_name || "Employee"}</td>
                      <td className="py-3 pr-4">{a.punch_type.replace("_", " ")}</td>
                      <td className="py-3 pr-4">
                        <Badge tone={a.is_success ? "success" : "danger"}>
                          {a.is_success ? "Accepted" : "Rejected"}
                        </Badge>
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px]">
                        {formatDistance(a.distance_m)} / ±{a.accuracy_m ?? "—"}m
                      </td>
                      <td className="py-3 pr-4 font-mono text-[11px]">
                        {a.lat?.toFixed(4)}, {a.lng?.toFixed(4)}
                      </td>
                      <td className="py-3">
                        <p className="text-[11px]">{a.failure_reason || "OK"}</p>
                        {a.is_suspicious && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                            {a.suspicious_flags.map((f) => (
                              <Badge key={f} tone="danger">
                                {f}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* Manual Correction Modal */}
      <Modal
        open={Boolean(correcting)}
        onClose={() => setCorrecting(null)}
        title="Manual Attendance Correction"
        description="Every manual adjustment requires a reason and is permanently recorded in the audit log."
        size="lg"
      >
        <form onSubmit={handleCorrectSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Status</label>
              <Select
                value={corrStatus}
                onChange={(e) => setCorrStatus(e.target.value as AttendanceStatus)}
              >
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="half_day">Half Day</option>
                <option value="absent">Absent</option>
                <option value="on_leave">On Leave</option>
                <option value="holiday">Holiday</option>
                <option value="weekly_off">Weekly Off</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Late Minutes</label>
              <Input
                type="number"
                min={0}
                value={corrLate}
                onChange={(e) => setCorrLate(Number(e.target.value))}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Worked Hours</label>
              <Input
                type="number"
                min={0}
                max={24}
                step="any"
                placeholder="e.g. 8"
                value={corrWorkedHours}
                onChange={(e) => setCorrWorkedHours(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Extra Mins (0–59)</label>
              <Input
                type="number"
                min={0}
                max={59}
                value={corrWorkedExtraMins}
                onChange={(e) => setCorrWorkedExtraMins(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/20 bg-indigo-500/8 px-3 py-2 text-xs">
            <span className="text-slate-700 dark:text-slate-200">
              Total Worked Time:{" "}
              <strong>{formatMinutesAsHours(corrTotalWorkedMinutes)}</strong>{" "}
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                ({corrTotalWorkedMinutes} mins)
              </span>
            </span>
            <div className="flex flex-wrap gap-1">
              {[0, 4, 8, 9].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => {
                    setCorrWorkedHours(String(h));
                    setCorrWorkedExtraMins("0");
                  }}
                  className="rounded-lg border border-slate-200/80 bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                >
                  {h}h
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold">Mandatory Correction Reason</label>
            <Textarea
              required
              minLength={5}
              rows={2}
              placeholder="Explain why this attendance record is being adjusted..."
              value={corrReason}
              onChange={(e) => setCorrReason(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={saving} className="w-full">
            {saving ? "Saving..." : "Apply Audited Correction"}
          </Button>
        </form>
      </Modal>

      {/* Super Admin: Mark Employee(s) Present / Absent in Single Day or Date Range */}
      <Modal
        open={markOpen}
        onClose={() => setMarkOpen(false)}
        title="Mark Employee Present / Absent"
        description="Super Admin override to mark one or multiple employees across a single date or full date range with audit logging."
        size="xl"
      >
        <form onSubmit={handleManualDayMark} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Column: Multi-Employee Selection */}
            <div className="flex flex-col lg:col-span-5">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold">
                  Employees ({selectedUserIds.length} / {employees.length} selected)
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedUserIds(employees.map((e) => e.id))}
                    className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-500/20 dark:text-indigo-300"
                  >
                    Select All ({employees.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedUserIds([])}
                    className="rounded-lg border border-slate-300/60 bg-white/60 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-white/90 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
                  >
                    Clear
                  </button>
                </div>
              </div>
              {employees.length > 5 && (
                <Input
                  placeholder="Filter employees by name or email..."
                  value={empFilter}
                  onChange={(e) => setEmpFilter(e.target.value)}
                  className="mb-2 h-8 text-xs"
                />
              )}
              <div className="max-h-48 flex-1 space-y-1 overflow-y-auto rounded-2xl border border-slate-200/80 bg-white/70 p-2 lg:max-h-72 dark:border-slate-700/70 dark:bg-slate-900/60">
                {visibleModalEmployees.length === 0 ? (
                  <p className="py-2 text-center text-xs text-slate-500">No matching employees.</p>
                ) : (
                  visibleModalEmployees.map((emp) => {
                    const checked = selectedUserIds.includes(emp.id);
                    return (
                      <label
                        key={emp.id}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-xs transition ${
                          checked
                            ? "bg-indigo-500/12 text-slate-900 dark:bg-indigo-500/20 dark:text-white"
                            : "hover:bg-slate-200/40 dark:hover:bg-slate-800/50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectedEmployee(emp.id)}
                          className="h-3.5 w-3.5 accent-indigo-600"
                        />
                        <span className="truncate font-semibold">{emp.full_name}</span>
                        <span className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          ({emp.email})
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Date Range, Status, Duty Hours & Reason */}
            <div className="space-y-3 lg:col-span-7">
              <div>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold">Date Range</label>
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: "Today", start: defaultToday, end: defaultToday },
                      { label: "Last 7 Days", start: shiftIsoDate(defaultToday, -6), end: defaultToday },
                      { label: "Last 15 Days", start: shiftIsoDate(defaultToday, -14), end: defaultToday },
                      { label: "This Month", start: `${defaultToday.slice(0, 7)}-01`, end: defaultToday },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setMarkStartDate(preset.start);
                          setMarkEndDate(preset.end);
                        }}
                        className="rounded-lg border border-slate-200/80 bg-white/75 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">From Date</label>
                    <Input
                      type="date"
                      required
                      value={markStartDate}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setMarkStartDate(nextStart);
                        if (markEndDate && nextStart > markEndDate) {
                          setMarkEndDate(nextStart);
                        }
                      }}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-500">To Date</label>
                    <Input
                      type="date"
                      required
                      min={markStartDate || undefined}
                      value={markEndDate}
                      onChange={(e) => setMarkEndDate(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Day Status</label>
                  <Select
                    value={markStatus}
                    onChange={(e) => {
                      const next = e.target.value as "present" | "absent";
                      setMarkStatus(next);
                      setMarkHours(next === "present" ? "8" : "0");
                      setMarkReason(
                        next === "present"
                          ? "Marked Present manually by Super Admin"
                          : "Marked Absent manually by Super Admin"
                      );
                    }}
                  >
                    <option value="present">Present</option>
                    <option value="absent">Absent</option>
                  </Select>
                </div>
                {markStatus === "present" && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Worked Duty Hours / Day</label>
                    <Input
                      type="number"
                      min={0.5}
                      max={24}
                      step="0.5"
                      value={markHours}
                      onChange={(e) => setMarkHours(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={skipOffDays}
                  onChange={(e) => setSkipOffDays(e.target.checked)}
                  className="h-3.5 w-3.5 accent-indigo-600"
                />
                Skip weekly off days &amp; company holidays within selected range
              </label>

              <div>
                <label className="mb-1 block text-xs font-semibold">Reason (Audit Trail)</label>
                <Textarea
                  required
                  minLength={5}
                  rows={2}
                  value={markReason}
                  onChange={(e) => setMarkReason(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200/60 pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700/60">
            <div className="flex-1 rounded-xl border border-indigo-500/20 bg-indigo-500/8 px-3 py-2 text-[11px] font-medium text-slate-700 dark:text-slate-200">
              {markDayCount > 62 ? (
                <span className="text-rose-600 dark:text-rose-400">
                  Date range cannot exceed 62 days ({markDayCount} days selected).
                </span>
              ) : selectedUserIds.length === 0 || markDayCount === 0 ? (
                <span>Select at least 1 employee and a valid date range.</span>
              ) : (
                <span>
                  Will mark <strong>{selectedUserIds.length}</strong> employee(s) ×{" "}
                  <strong>{markDayCount}</strong> day(s) = up to{" "}
                  <strong>{selectedUserIds.length * markDayCount}</strong> record(s) as{" "}
                  <strong>{markStatus === "present" ? "Present" : "Absent"}</strong>
                  {skipOffDays ? " (skipping off days & holidays)" : ""}.
                </span>
              )}
            </div>

            <Button
              type="submit"
              disabled={marking || selectedUserIds.length === 0 || markDayCount === 0 || markDayCount > 62}
              className="w-full shrink-0 sm:w-auto"
            >
              <CheckCircle2 className="h-4 w-4" />
              {marking
                ? "Saving Bulk Attendance..."
                : selectedUserIds.length === 1 && markDayCount === 1
                  ? `Mark Employee ${markStatus === "present" ? "Present" : "Absent"}`
                  : `Mark ${selectedUserIds.length} Employee${selectedUserIds.length === 1 ? "" : "s"} ${
                      markStatus === "present" ? "Present" : "Absent"
                    } (${markDayCount} Day${markDayCount === 1 ? "" : "s"})`}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
