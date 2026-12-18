"use client";

import React, { useMemo, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, List } from "lucide-react";
import { Button, GlassCard, StatusBadge } from "@/components/ui/primitives";
import { AttendanceCalendar } from "./AttendanceCalendar";
import {
  formatDateInZone,
  formatMinutesAsHours,
  formatTimeInZone,
  getEffectiveWorkedMinutes,
} from "@/lib/utils";
import type { AttendanceRecord } from "@/types/database";

export function EmployeeAttendanceClient({
  records,
  timezone,
  breakMinutes = 0,
  serverNowIso,
}: {
  records: AttendanceRecord[];
  timezone: string;
  breakMinutes?: number;
  serverNowIso?: string;
}) {
  const [refNowMs] = useState(() => (serverNowIso ? Date.parse(serverNowIso) : Date.now()));
  const now = useMemo(() => new Date(refNowMs), [refNowMs]);
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [view, setView] = useState<"calendar" | "list">("calendar");

  const monthPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthRecords = useMemo(
    () => records.filter((r) => r.work_date.startsWith(monthPrefix)),
    [records, monthPrefix]
  );

  const stats = useMemo(() => {
    let present = 0;
    let late = 0;
    let absent = 0;
    let leave = 0;
    let totalMinutes = 0;
    for (const r of monthRecords) {
      if (r.status === "present") present++;
      else if (r.status === "late") late++;
      else if (r.status === "absent") absent++;
      else if (r.status === "on_leave") leave++;
      totalMinutes += getEffectiveWorkedMinutes(r, refNowMs, breakMinutes);
    }
    const workingDays = present + late + absent + monthRecords.filter((r) => r.status === "half_day").length;
    const rate = workingDays > 0 ? Math.round(((present + late) / workingDays) * 100) : 100;
    return { present, late, absent, leave, totalMinutes, rate };
  }, [monthRecords, refNowMs, breakMinutes]);

  const monthLabel = new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month, 1));

  const changeMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setYear(d.getFullYear());
    setMonth(d.getMonth());
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">My Attendance</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Monthly summary, calendar view, and punch timestamps
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={view === "calendar" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setView("calendar")}
          >
            <Calendar className="h-4 w-4" />
            Calendar
          </Button>
          <Button
            variant={view === "list" ? "primary" : "secondary"}
            size="sm"
            onClick={() => setView("list")}
          >
            <List className="h-4 w-4" />
            List
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <GlassCard interactive className="p-4">
          <p className="text-xs text-slate-500">Present</p>
          <p className="mt-1 text-2xl font-extrabold text-emerald-500">{stats.present}</p>
        </GlassCard>
        <GlassCard interactive className="p-4">
          <p className="text-xs text-slate-500">Late</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-500">{stats.late}</p>
        </GlassCard>
        <GlassCard interactive className="p-4">
          <p className="text-xs text-slate-500">Absent</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-500">{stats.absent}</p>
        </GlassCard>
        <GlassCard interactive className="p-4">
          <p className="text-xs text-slate-500">On Leave</p>
          <p className="mt-1 text-2xl font-extrabold text-cyan-500">{stats.leave}</p>
        </GlassCard>
        <GlassCard interactive className="col-span-2 p-4 sm:col-span-2 xl:col-span-1">
          <p className="text-xs text-slate-500">Hours / Rate</p>
          <p className="mt-1 text-lg font-extrabold">
            {formatMinutesAsHours(stats.totalMinutes)}{" "}
            <span className="text-xs text-indigo-500">({stats.rate}%)</span>
          </p>
        </GlassCard>
      </div>

      <GlassCard>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold">{monthLabel}</h2>
          <div className="flex items-center gap-1.5">
            <Button variant="secondary" size="sm" onClick={() => changeMonth(-1)} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => changeMonth(1)} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {view === "calendar" ? (
          <AttendanceCalendar year={year} monthZeroIndexed={month} records={monthRecords} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/70 text-slate-500 dark:border-slate-800">
                <tr>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 pr-4">Check In</th>
                  <th className="py-2.5 pr-4">Check Out</th>
                  <th className="py-2.5 pr-4">Late</th>
                  <th className="py-2.5">Worked</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                {monthRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No attendance records for {monthLabel}.
                    </td>
                  </tr>
                ) : (
                  monthRecords.map((rec) => (
                    <tr key={rec.id}>
                      <td className="py-3 pr-4 font-medium">{formatDateInZone(rec.work_date, timezone)}</td>
                      <td className="py-3 pr-4">
                        <StatusBadge status={rec.status} />
                      </td>
                      <td className="py-3 pr-4">{formatTimeInZone(rec.check_in_at, timezone)}</td>
                      <td className="py-3 pr-4">{formatTimeInZone(rec.check_out_at, timezone)}</td>
                      <td className="py-3 pr-4">{rec.late_minutes ? `${rec.late_minutes}m` : "—"}</td>
                      <td className="py-3">
                        {formatMinutesAsHours(getEffectiveWorkedMinutes(rec, refNowMs, breakMinutes))}
                        {rec.check_in_at && !rec.check_out_at && (
                          <span className="ml-1 text-[10px] font-semibold text-emerald-500">(Live)</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </div>
  );
}
