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
  const [corrWorked, setCorrWorked] = useState(480);
  const [corrReason, setCorrReason] = useState("");
  const [saving, setSaving] = useState(false);

  // Super Admin Manual Present/Absent modal
  const [markOpen, setMarkOpen] = useState(false);
  const [markUserId, setMarkUserId] = useState(employees[0]?.id || "");
  const [markDate, setMarkDate] = useState(() => todayDate || new Date().toISOString().slice(0, 10));
  const [markStatus, setMarkStatus] = useState<"present" | "absent">("present");
  const [markHours, setMarkHours] = useState("8");
  const [markReason, setMarkReason] = useState("Marked Present manually by Super Admin");
  const [marking, setMarking] = useState(false);

  const handleManualDayMark = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === markUserId);
    if (!emp) return;
    setMarking(true);
    try {
      const workedMins =
        markStatus === "present" ? Math.max(0, Math.round((Number(markHours) || 8) * 60)) : 0;
      const res = await fetch("/api/admin/attendance/correct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: emp.id,
          company_id: emp.company_id,
          work_date: markDate,
          status: markStatus,
          worked_minutes: workedMins,
          late_minutes: 0,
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
        description: `${emp.full_name} marked ${markStatus} for ${markDate}.`,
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
    setCorrWorked(row.worked_minutes);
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
          worked_minutes: Number(corrWorked),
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
                setMarkUserId(employees[0]?.id || "");
                setMarkStatus("present");
                setMarkHours("8");
                setMarkReason("Marked Present manually by Super Admin");
                setMarkOpen(true);
              }}
            >
              <UserCheck className="h-4 w-4" />
              Mark Day Present / Absent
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
      >
        <form onSubmit={handleCorrectSubmit} className="space-y-3">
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
          <div className="grid grid-cols-2 gap-3">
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
              <label className="mb-1 block text-xs font-semibold">Worked Minutes</label>
              <Input
                type="number"
                min={0}
                value={corrWorked}
                onChange={(e) => setCorrWorked(Number(e.target.value))}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Mandatory Correction Reason</label>
            <Textarea
              required
              minLength={5}
              rows={3}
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

      {/* Super Admin: Mark Employee Day Present / Absent */}
      <Modal
        open={markOpen}
        onClose={() => setMarkOpen(false)}
        title="Mark Employee Present / Absent"
        description="Super Admin override to directly set an employee's day status and hours with audit logging."
      >
        <form onSubmit={handleManualDayMark} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Employee</label>
            <Select value={markUserId} onChange={(e) => setMarkUserId(e.target.value)} required>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.full_name} ({e.email})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Date</label>
              <Input type="date" required value={markDate} onChange={(e) => setMarkDate(e.target.value)} />
            </div>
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
          </div>
          {markStatus === "present" && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Worked Duty Hours</label>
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
          <Button type="submit" disabled={marking} className="w-full">
            <CheckCircle2 className="h-4 w-4" />
            {marking
              ? "Saving..."
              : `Mark Employee ${markStatus === "present" ? "Present" : "Absent"}`}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
