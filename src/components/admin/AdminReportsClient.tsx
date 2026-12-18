"use client";

import React, { useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button, GlassCard, Input, Select, StatusBadge } from "@/components/ui/primitives";
import {
  exportToCsv,
  exportToExcel,
  exportToPdf,
  type ExportColumn,
} from "@/lib/exports/exporters";
import { formatMinutesAsHours, formatTimeInZone, getEffectiveWorkedMinutes } from "@/lib/utils";
import type { AttendanceRecord, Company } from "@/types/database";

export interface ReportRecord extends AttendanceRecord {
  profile: { full_name: string; email: string; employee_code: string | null } | null;
  company: { name: string; timezone: string } | null;
  office: { name: string } | null;
}

export function AdminReportsClient({
  records,
  companies,
  serverNowIso,
}: {
  records: ReportRecord[];
  companies: Company[];
  serverNowIso?: string;
}) {
  const [refNowMs] = useState(() => (serverNowIso ? Date.parse(serverNowIso) : Date.now()));
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "custom">("monthly");
  const [companyFilter, setCompanyFilter] = useState("all");
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const effectiveRange = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (period === "daily") return { start: today, end: today };
    if (period === "weekly") {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - 6);
      return { start: d.toISOString().slice(0, 10), end: today };
    }
    if (period === "monthly") {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - 29);
      return { start: d.toISOString().slice(0, 10), end: today };
    }
    return { start: startDate, end: endDate };
  }, [period, startDate, endDate]);

  const filtered = useMemo(() => {
    const q = employeeQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (companyFilter !== "all" && r.company_id !== companyFilter) return false;
      if (effectiveRange.start && r.work_date < effectiveRange.start) return false;
      if (effectiveRange.end && r.work_date > effectiveRange.end) return false;
      if (q) {
        const hay = `${r.profile?.full_name || ""} ${r.profile?.email || ""} ${
          r.profile?.employee_code || ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, companyFilter, effectiveRange, employeeQuery]);

  const summary = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    let totalLateMins = 0;
    let totalWorkedMins = 0;
    for (const r of filtered) {
      if (r.status === "present") present++;
      else if (r.status === "late") late++;
      else if (r.status === "absent") absent++;
      totalLateMins += r.late_minutes || 0;
      totalWorkedMins += getEffectiveWorkedMinutes(r, refNowMs);
    }
    return { present, late, absent, totalLateMins, totalWorkedMins };
  }, [filtered, refNowMs]);

  const columns: ExportColumn<ReportRecord>[] = [
    { header: "Date", accessor: (r) => r.work_date },
    { header: "Company", accessor: (r) => r.company?.name || "—" },
    { header: "Employee", accessor: (r) => r.profile?.full_name || "—" },
    { header: "Code", accessor: (r) => r.profile?.employee_code || "—" },
    { header: "Office", accessor: (r) => r.office?.name || "—" },
    { header: "Status", accessor: (r) => r.status.toUpperCase() },
    {
      header: "Check In",
      accessor: (r) => formatTimeInZone(r.check_in_at, r.company?.timezone || "Asia/Karachi"),
    },
    {
      header: "Check Out",
      accessor: (r) => formatTimeInZone(r.check_out_at, r.company?.timezone || "Asia/Karachi"),
    },
    { header: "Late (m)", accessor: (r) => r.late_minutes },
    { header: "Worked", accessor: (r) => formatMinutesAsHours(getEffectiveWorkedMinutes(r, refNowMs)) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Reports & Exports</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Generate daily, weekly, or monthly attendance summaries and export to CSV, Excel, or PDF
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => exportToCsv(`attendx-report-${effectiveRange.end}`, columns, filtered)}
          >
            <Download className="h-4 w-4" />
            CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              exportToExcel(`attendx-report-${effectiveRange.end}`, "Attendance", columns, filtered)
            }
          >
            <FileSpreadsheet className="h-4 w-4" />
            Excel
          </Button>
          <Button
            size="sm"
            onClick={() =>
              exportToPdf(
                `attendx-report-${effectiveRange.end}`,
                "AttendX Attendance Report",
                `Range: ${effectiveRange.start} to ${effectiveRange.end} (${filtered.length} records)`,
                columns,
                filtered
              )
            }
          >
            <FileText className="h-4 w-4" />
            PDF
          </Button>
        </div>
      </div>

      {/* Filters */}
      <GlassCard className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select
          value={period}
          onChange={(e) => setPeriod(e.target.value as "daily" | "weekly" | "monthly" | "custom")}
        >
          <option value="daily">Daily (Today)</option>
          <option value="weekly">Weekly (7 Days)</option>
          <option value="monthly">Monthly (30 Days)</option>
          <option value="custom">Custom Range</option>
        </Select>
        <Select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value)}>
          <option value="all">All Companies</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Input
          placeholder="Filter by employee..."
          value={employeeQuery}
          onChange={(e) => setEmployeeQuery(e.target.value)}
        />
        <Input
          type="date"
          disabled={period !== "custom"}
          value={effectiveRange.start}
          onChange={(e) => setStartDate(e.target.value)}
        />
        <Input
          type="date"
          disabled={period !== "custom"}
          value={effectiveRange.end}
          onChange={(e) => setEndDate(e.target.value)}
        />
      </GlassCard>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <GlassCard className="p-4">
          <p className="text-xs text-slate-500">Present Punches</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-500">{summary.present}</p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-xs text-slate-500">Late Arrivals</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-500">
            {summary.late} <span className="text-xs font-normal">({summary.totalLateMins}m)</span>
          </p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-xs text-slate-500">Absences</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-500">{summary.absent}</p>
        </GlassCard>
        <GlassCard className="p-4">
          <p className="text-xs text-slate-500">Total Worked Hours</p>
          <p className="mt-1 text-2xl font-extrabold text-indigo-500">
            {formatMinutesAsHours(summary.totalWorkedMins)}
          </p>
        </GlassCard>
      </div>

      {/* Data Table */}
      <GlassCard>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/70 text-slate-500 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 pr-4">Employee</th>
                <th className="py-2.5 pr-4">Company</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Late</th>
                <th className="py-2.5">Worked</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
              {filtered.slice(0, 150).map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-4 font-mono">{r.work_date}</td>
                  <td className="py-2.5 pr-4 font-bold">{r.profile?.full_name || "—"}</td>
                  <td className="py-2.5 pr-4">{r.company?.name || "—"}</td>
                  <td className="py-2.5 pr-4">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="py-2.5 pr-4">{r.late_minutes ? `${r.late_minutes}m` : "—"}</td>
                  <td className="py-2.5">
                    {formatMinutesAsHours(getEffectiveWorkedMinutes(r, refNowMs))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>
    </div>
  );
}
