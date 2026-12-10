"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Edit3, ShieldAlert } from "lucide-react";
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
import { formatDateInZone, formatDistance, formatMinutesAsHours, formatTimeInZone } from "@/lib/utils";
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
  canCorrect = true,
}: {
  records: AttendanceRecordRow[];
  attempts: AttemptRow[];
  canCorrect?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();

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
        <div className="flex gap-2">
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
                        <td className="py-3 pr-4">{formatMinutesAsHours(r.worked_minutes)}</td>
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
    </div>
  );
}
