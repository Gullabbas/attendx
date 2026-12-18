"use client";

import React from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export interface DailyTrendPoint {
  date: string;
  present: number;
  late: number;
  absent: number;
}

export interface GroupBreakdownPoint {
  name: string;
  present: number;
  late: number;
  absent: number;
}

export function AttendanceTrendChart({ data }: { data: DailyTrendPoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="presentGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="lateGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.45} />
              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
          <Tooltip
            contentStyle={{
              backgroundColor: "rgba(15, 23, 42, 0.9)",
              borderColor: "rgba(148, 163, 184, 0.25)",
              borderRadius: "12px",
              color: "#f8fafc",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Area
            type="monotone"
            dataKey="present"
            name="Present"
            stroke="#10b981"
            fillOpacity={1}
            fill="url(#presentGrad)"
            strokeWidth={2}
          />
          <Area
            type="monotone"
            dataKey="late"
            name="Late"
            stroke="#f59e0b"
            fillOpacity={1}
            fill="url(#lateGrad)"
            strokeWidth={2}
          />
          <Area
            type="monotone"
            dataKey="absent"
            name="Absent"
            stroke="#ef4444"
            fillOpacity={0.12}
            fill="#ef4444"
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BreakdownBarChart({ data }: { data: GroupBreakdownPoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
          <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#94a3b8" />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
          <Tooltip
            contentStyle={{
              backgroundColor: "rgba(15, 23, 42, 0.9)",
              borderColor: "rgba(148, 163, 184, 0.25)",
              borderRadius: "12px",
              color: "#f8fafc",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar dataKey="present" name="Present" fill="#4f46e5" radius={[6, 6, 0, 0]} />
          <Bar dataKey="late" name="Late" fill="#f59e0b" radius={[6, 6, 0, 0]} />
          <Bar dataKey="absent" name="Absent" fill="#f43f5e" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export interface EmployeeDailyPoint {
  date: string;
  hours: number;
  status: string;
}

export function EmployeeMonthlyChart({ data }: { data: EmployeeDailyPoint[] }) {
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
          <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#94a3b8" />
          <YAxis tick={{ fontSize: 10 }} stroke="#94a3b8" />
          <Tooltip
            contentStyle={{
              backgroundColor: "rgba(15, 23, 42, 0.9)",
              borderColor: "rgba(148, 163, 184, 0.25)",
              borderRadius: "12px",
              color: "#f8fafc",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="hours" name="Hours Worked" fill="#4f46e5" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AttendancePillBarChart({ data }: { data: DailyTrendPoint[] }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }} barGap={4}>
          <defs>
            <linearGradient id="crystalBlueBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#818cf8" />
            </linearGradient>
            <linearGradient id="crystalAmberBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
            <linearGradient id="crystalRoseBar" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f9a8d4" />
              <stop offset="100%" stopColor="#fb7185" />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#64748b" axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#64748b" axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{
              backgroundColor: "rgba(15, 23, 42, 0.92)",
              borderColor: "rgba(148, 163, 184, 0.25)",
              borderRadius: "14px",
              color: "#f8fafc",
              fontSize: "12px",
            }}
          />
          <Legend wrapperStyle={{ fontSize: "12px" }} />
          <Bar dataKey="present" name="Present" fill="url(#crystalBlueBar)" radius={[8, 8, 8, 8]} />
          <Bar dataKey="late" name="Late" fill="url(#crystalAmberBar)" radius={[8, 8, 8, 8]} />
          <Bar dataKey="absent" name="Absent" fill="url(#crystalRoseBar)" radius={[8, 8, 8, 8]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AttendanceSummaryDonut({
  present,
  late,
  onLeave,
  absent,
  attendanceRate,
}: {
  present: number;
  late: number;
  onLeave: number;
  absent: number;
  attendanceRate: number;
}) {
  const total = Math.max(1, present + late + onLeave + absent);
  const slices = [
    { name: "Present", value: present, color: "#3b82f6" },
    { name: "Late", value: late, color: "#f59e0b" },
    { name: "On Leave", value: onLeave, color: "#a855f7" },
    { name: "Absent", value: absent, color: "#f43f5e" },
  ];
  const chartData = slices.some((s) => s.value > 0)
    ? slices
    : [{ name: "No Data", value: 1, color: "#cbd5e1" }];

  return (
    <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
      <div className="relative h-44 w-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              innerRadius={54}
              outerRadius={76}
              paddingAngle={3}
              stroke="none"
            >
              {chartData.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-2xl font-extrabold tracking-tight">{attendanceRate}%</span>
          <span className="text-[10px] font-medium text-slate-500">Attendance Rate</span>
        </div>
      </div>

      <div className="w-full space-y-2 text-xs">
        {slices.map((s) => (
          <div key={s.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
              {s.name}
            </span>
            <span className="font-bold">
              {s.value}{" "}
              <span className="text-[11px] font-normal text-slate-500">
                ({Math.round((s.value / total) * 100)}%)
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
