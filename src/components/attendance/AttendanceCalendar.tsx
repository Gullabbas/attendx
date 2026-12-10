"use client";

import React from "react";
import type { AttendanceRecord, AttendanceStatus } from "@/types/database";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<AttendanceStatus, string> = {
  present: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40",
  late: "bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40",
  half_day: "bg-violet-500/20 text-violet-700 dark:text-violet-300 border-violet-500/40",
  absent: "bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/40",
  on_leave: "bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border-cyan-500/40",
  holiday: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30",
  weekly_off: "bg-slate-400/15 text-slate-600 dark:text-slate-400 border-slate-400/30",
};

export function AttendanceCalendar({
  year,
  monthZeroIndexed,
  records,
}: {
  year: number;
  monthZeroIndexed: number;
  records: AttendanceRecord[];
}) {
  const firstDay = new Date(year, monthZeroIndexed, 1).getDay();
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();

  const byDate = new Map<string, AttendanceRecord>();
  for (const r of records) {
    if (!byDate.has(r.work_date)) byDate.set(r.work_date, r);
  }

  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const dayHeaders = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-500 sm:gap-1.5 sm:text-[11px]">
        {dayHeaders.map((h) => (
          <div key={h} className="py-1">
            {h}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} className="h-10 sm:h-14" />;
          const dateStr = `${year}-${String(monthZeroIndexed + 1).padStart(2, "0")}-${String(
            day
          ).padStart(2, "0")}`;
          const rec = byDate.get(dateStr);
          return (
            <div
              key={dateStr}
              title={rec ? `${dateStr}: ${rec.status.replace("_", " ")}` : dateStr}
              className={cn(
                "flex h-10 min-w-0 flex-col items-center justify-center rounded-lg border text-[11px] font-semibold transition sm:h-14 sm:rounded-xl sm:text-xs",
                rec
                  ? STATUS_STYLE[rec.status]
                  : "border-slate-200/60 bg-white/40 text-slate-500 dark:border-slate-800 dark:bg-slate-900/40"
              )}
            >
              <span>{day}</span>
              {rec && (
                <span className="mt-0.5 hidden text-[9px] uppercase tracking-wider sm:block">
                  {rec.status.replace("_", " ")}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 pt-2 text-[11px]">
        {(
          [
            ["present", "Present"],
            ["late", "Late"],
            ["half_day", "Half Day"],
            ["absent", "Absent"],
            ["on_leave", "On Leave"],
            ["holiday", "Holiday"],
            ["weekly_off", "Weekly Off"],
          ] as [AttendanceStatus, string][]
        ).map(([status, label]) => (
          <span
            key={status}
            className={cn("rounded-full border px-2.5 py-0.5 font-medium", STATUS_STYLE[status])}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
