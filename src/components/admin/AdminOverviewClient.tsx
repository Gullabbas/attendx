"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CalendarOff,
  Check,
  CheckCircle2,
  Clock,
  KeyRound,
  Play,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Users,
  UserX,
  X,
} from "lucide-react";
import { Badge, Button, GlassCard, Input, Modal, StatusBadge } from "@/components/ui/primitives";
import { Motion3DCard, MotionFadeIn } from "@/components/ui/MotionPrimitives";
import {
  AttendancePillBarChart,
  AttendanceSummaryDonut,
  AttendanceTrendChart,
  BreakdownBarChart,
  type DailyTrendPoint,
  type GroupBreakdownPoint,
} from "@/components/charts/AdminCharts";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/ToastProvider";
import { canCorrectAttendanceOrLeaves } from "@/lib/auth/roles";
import { formatDateTimeInZone, formatDistance, formatTimeInZone } from "@/lib/utils";
import type { AttendanceStatus, PasswordResetRequest, UserRole } from "@/types/database";

export interface OverviewFeedItem {
  id: string;
  userName: string;
  companyName: string;
  department?: string;
  officeName: string;
  status: AttendanceStatus;
  checkInAt: string | null;
  lateMinutes: number;
  distanceM: number | null;
  timezone: string;
}

export interface TodayRosterItem {
  id: string;
  userName: string;
  department: string;
  checkInAt: string | null;
  status: AttendanceStatus;
  timezone: string;
}

export interface AbsenteeItem {
  id: string;
  name: string;
  companyId: string;
  company: string;
  department: string;
  workDate: string;
  isMarkedAbsent?: boolean;
}

export interface SuspiciousAttemptItem {
  id: string;
  userName: string;
  companyName: string;
  punchType: string;
  flags: string[];
  failureReason: string | null;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  distanceM: number | null;
  attemptedAt: string;
}

export function AdminOverviewClient({
  adminName = "Admin",
  userRole,
  dashboardStyle = "crystal_gloss",
  assignedCompanyName,
  selectedCompanyId,
  totals,
  attendanceRate,
  trendData7d,
  trendData30d,
  companyBreakdown,
  departmentBreakdown,
  liveFeed,
  todayRoster = [],
  topLateComers,
  absentees,
  suspiciousAttempts,
  resetRequests = [],
}: {
  adminName?: string;
  userRole: UserRole;
  dashboardStyle?: "crystal_gloss" | "classic_glass";
  assignedCompanyName: string | null;
  selectedCompanyId: string | null;
  totals: {
    totalEmployees: number;
    present: number;
    late: number;
    absent: number;
    onLeave: number;
  };
  attendanceRate: number;
  trendData7d: DailyTrendPoint[];
  trendData30d: DailyTrendPoint[];
  companyBreakdown: GroupBreakdownPoint[];
  departmentBreakdown: GroupBreakdownPoint[];
  liveFeed: OverviewFeedItem[];
  todayRoster?: TodayRosterItem[];
  topLateComers: { name: string; company: string; lateMinutes: number; lateCount: number }[];
  absentees: AbsenteeItem[];
  suspiciousAttempts: SuspiciousAttemptItem[];
  resetRequests?: PasswordResetRequest[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const isSuperAdmin = userRole === "super_admin";
  const isSupervisor = userRole === "supervisor";
  const isCrystalGloss = dashboardStyle === "crystal_gloss";
  const canRunEod = canCorrectAttendanceOrLeaves(userRole);

  const [trendRange, setTrendRange] = useState<"7d" | "30d">(isSupervisor ? "30d" : "7d");
  const [runningEod, setRunningEod] = useState(false);
  const [realtimeActive, setRealtimeActive] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [resolvingReq, setResolvingReq] = useState<PasswordResetRequest | null>(null);
  const [resolvePassword, setResolvePassword] = useState("TempReset@123");
  const [savingResolve, setSavingResolve] = useState(false);
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    const scheduleRefresh = () => {
      if (document.visibilityState !== "visible") return;
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = window.setTimeout(() => {
        router.refresh();
      }, 1500);
    };

    const channel = supabase
      .channel("admin-live-attendance")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance_records" },
        scheduleRefresh
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "attendance_attempts" },
        scheduleRefresh
      )
      .subscribe((status: string) => {
        setRealtimeActive(status === "SUBSCRIBED");
      });

    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      supabase?.removeChannel(channel);
    };
  }, [router]);

  const handleRunEod = async () => {
    setRunningEod(true);
    try {
      const res = await fetch("/api/admin/attendance/eod", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company_id: selectedCompanyId || "all" }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "EOD Run Failed", description: data.error, type: "error" });
        return;
      }
      toast({
        title: "Daily EOD Processing Complete",
        description: `Generated ${data.result?.records_generated ?? 0} status records, flagged ${
          data.result?.missing_checkouts_flagged ?? 0
        } missing checkouts.`,
        type: "success",
      });
      router.refresh();
    } finally {
      setRunningEod(false);
    }
  };

  const handleResolveResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvingReq) return;
    setSavingResolve(true);
    try {
      const res = await fetch(`/api/admin/password-reset-requests/${resolvingReq.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resolve",
          new_password: resolvePassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Reset failed", description: data.error, type: "error" });
        return;
      }
      toast({
        title: "Password reset & resolved",
        description: resolvingReq.matched_user_id
          ? `New temporary password assigned to ${resolvingReq.full_name}.`
          : `Request marked as resolved.`,
        type: "success",
      });
      setResolvingReq(null);
      router.refresh();
    } finally {
      setSavingResolve(false);
    }
  };

  const handleDismissResetRequest = async (reqId: string) => {
    const res = await fetch(`/api/admin/password-reset-requests/${reqId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dismiss" }),
    });
    if (res.ok) {
      toast({ title: "Request dismissed", type: "info" });
      router.refresh();
    }
  };

  const handleQuickMarkAbsentee = async (
    item: AbsenteeItem,
    status: "present" | "absent"
  ) => {
    if (!item.companyId) return;
    setMarkingId(item.id);
    try {
      const res = await fetch("/api/admin/attendance/correct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: item.id,
          company_id: item.companyId,
          work_date: item.workDate,
          status,
          late_minutes: 0,
          correction_reason: `Marked ${status} manually by Super Admin from Dashboard`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: data.error, type: "error" });
        return;
      }
      toast({
        title: `Marked ${status === "present" ? "Present" : "Absent"}`,
        description: `${item.name} updated for ${item.workDate}.`,
        type: "success",
      });
      router.refresh();
    } finally {
      setMarkingId(null);
    }
  };

  const activeTrend = trendRange === "30d" ? trendData30d : trendData7d;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight">
              {isSupervisor && assignedCompanyName
                ? `${assignedCompanyName} — Monthly Overview`
                : isCrystalGloss
                  ? "Dashboard"
                  : "Operations Overview"}
            </h1>
            <Badge tone={realtimeActive ? "success" : "info"}>
              <Activity className="h-3 w-3" />
              {realtimeActive ? "Live" : "Synced"}
            </Badge>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {isSupervisor
              ? "Assigned company monthly attendance trends and employee activity"
              : `Welcome back, ${adminName} 👋`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => router.refresh()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          {canRunEod && (
            <Button size="sm" onClick={handleRunEod} disabled={runningEod}>
              <Play className="h-3.5 w-3.5" />
              {runningEod ? "Processing..." : "Run EOD Sync"}
            </Button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      {isCrystalGloss ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <Motion3DCard delay={0.02}>
            <div className="glass-card glass-card-3d kpi-gloss-emerald flex items-center gap-4 rounded-3xl p-4 sm:p-5">
              <div className="orb-3d-emerald flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white">
                <Users className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Total Employees
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <p className="text-2xl font-extrabold tracking-tight">{totals.totalEmployees}</p>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    Active
                  </span>
                </div>
              </div>
            </div>
          </Motion3DCard>

          <Motion3DCard delay={0.04}>
            <div className="glass-card glass-card-3d kpi-gloss-blue flex items-center gap-4 rounded-3xl p-4 sm:p-5">
              <div className="orb-3d-blue flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Present Today
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <p className="text-2xl font-extrabold tracking-tight">{totals.present + totals.late}</p>
                  <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:text-blue-300">
                    {attendanceRate}%
                  </span>
                </div>
              </div>
            </div>
          </Motion3DCard>

          <Motion3DCard delay={0.06}>
            <div className="glass-card glass-card-3d kpi-gloss-amber flex items-center gap-4 rounded-3xl p-4 sm:p-5">
              <div className="orb-3d-amber flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white">
                <Clock className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Late / On Leave
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <p className="text-2xl font-extrabold tracking-tight">
                    {totals.late} / {totals.onLeave}
                  </p>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                    Today
                  </span>
                </div>
              </div>
            </div>
          </Motion3DCard>

          <Motion3DCard delay={0.08}>
            <div className="glass-card glass-card-3d kpi-gloss-rose flex items-center gap-4 rounded-3xl p-4 sm:p-5">
              <div className="orb-3d-rose flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white">
                <UserX className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Absent Today
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <p className="text-2xl font-extrabold tracking-tight">{totals.absent}</p>
                  <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                    Pending
                  </span>
                </div>
              </div>
            </div>
          </Motion3DCard>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <Motion3DCard delay={0.02}>
            <GlassCard interactive className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Present</span>
                <UserCheck className="h-4 w-4 text-emerald-500" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-emerald-500">{totals.present}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">of {totals.totalEmployees} active</p>
            </GlassCard>
          </Motion3DCard>

          <Motion3DCard delay={0.04}>
            <GlassCard interactive className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Late</span>
                <Clock className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-amber-500">{totals.late}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">past grace period</p>
            </GlassCard>
          </Motion3DCard>

          <Motion3DCard delay={0.06}>
            <GlassCard interactive className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Absent</span>
                <UserX className="h-4 w-4 text-rose-500" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-rose-500">{totals.absent}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">no punch today</p>
            </GlassCard>
          </Motion3DCard>

          <Motion3DCard delay={0.08}>
            <GlassCard interactive className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>On Leave</span>
                <CalendarOff className="h-4 w-4 text-cyan-500" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-cyan-500">{totals.onLeave}</p>
              <p className="mt-0.5 text-[11px] text-slate-500">approved today</p>
            </GlassCard>
          </Motion3DCard>

          <Motion3DCard delay={0.1} className="col-span-2 sm:col-span-2 xl:col-span-1">
            <GlassCard interactive className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Attendance Rate</span>
                <CheckCircle2 className="h-4 w-4 text-indigo-500" />
              </div>
              <p className="brand-gradient-text mt-2 text-2xl font-extrabold">{attendanceRate}%</p>
              <p className="mt-0.5 text-[11px] text-slate-500">present + late / workforce</p>
            </GlassCard>
          </Motion3DCard>
        </div>
      )}

      {/* Main Analytics + Real-Time Check-In Row */}
      <MotionFadeIn delay={0.08} className="grid gap-6 lg:grid-cols-12">
        <GlassCard interactive className="min-w-0 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">
              {trendRange === "30d" ? "30-Day Monthly Attendance Overview" : "Attendance Overview (7 Days)"}
            </h2>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant={trendRange === "7d" ? "primary" : "secondary"}
                onClick={() => setTrendRange("7d")}
              >
                7 Days
              </Button>
              <Button
                size="sm"
                variant={trendRange === "30d" ? "primary" : "secondary"}
                onClick={() => setTrendRange("30d")}
              >
                30 Days
              </Button>
            </div>
          </div>
          {isCrystalGloss ? (
            <AttendancePillBarChart data={activeTrend} />
          ) : (
            <AttendanceTrendChart data={activeTrend} />
          )}
        </GlassCard>

        {/* Real-Time Check-in Card (Image 4 Style) */}
        <GlassCard interactive className="min-w-0 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">Real-Time Check-in</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Live
            </span>
          </div>
          {liveFeed.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">No check-ins recorded yet today.</p>
          ) : (
            <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {liveFeed.map((item) => {
                const initials = item.userName
                  .split(" ")
                  .map((p) => p[0])
                  .slice(0, 2)
                  .join("")
                  .toUpperCase();
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/60 bg-white/60 p-2.5 text-xs shadow-sm dark:border-slate-800 dark:bg-slate-900/55"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="brand-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white shadow">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-bold">{item.userName}</p>
                        <p className="truncate text-[11px] text-slate-500">
                          {item.department || item.companyName} · {item.officeName} ·{" "}
                          {formatDistance(item.distanceM)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold">
                        {formatTimeInZone(item.checkInAt, item.timezone)}
                      </span>
                      <StatusBadge status={item.status} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>
      </MotionFadeIn>

      {/* Today's Attendance Roster + Attendance Summary Donut */}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="min-w-0 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold">Today&apos;s Attendance ({todayRoster.length})</h2>
            <Link
              href="/admin/attendance"
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-sky-400"
            >
              View All
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {todayRoster.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No attendance entries yet today.</p>
          ) : (
            <div className="max-h-60 overflow-x-auto overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200/70 text-[11px] text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2 pr-3">Employee</th>
                    <th className="py-2 pr-3">Department</th>
                    <th className="py-2 pr-3">Check-in</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                  {todayRoster.map((row) => (
                    <tr key={row.id}>
                      <td className="py-2.5 pr-3 font-bold">{row.userName}</td>
                      <td className="py-2.5 pr-3 text-slate-500">{row.department}</td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">
                        {formatTimeInZone(row.checkInAt, row.timezone)}
                      </td>
                      <td className="py-2.5 text-right">
                        <StatusBadge status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </GlassCard>

        <GlassCard className="min-w-0 lg:col-span-5">
          <h2 className="mb-3 text-sm font-bold">Attendance Summary</h2>
          <AttendanceSummaryDonut
            present={totals.present}
            late={totals.late}
            onLeave={totals.onLeave}
            absent={totals.absent}
            attendanceRate={attendanceRate}
          />
        </GlassCard>
      </div>

      {/* Company & Department Breakdown Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard interactive className={`min-w-0 ${isSupervisor ? "lg:col-span-12" : "lg:col-span-6"}`}>
          <h2 className="mb-3 text-sm font-bold">
            {isSupervisor ? "Department Breakdown (30 Days)" : "By Company (30 Days)"}
          </h2>
          <BreakdownBarChart data={isSupervisor ? departmentBreakdown : companyBreakdown} />
        </GlassCard>

        {!isSupervisor && (
          <GlassCard interactive className="min-w-0 lg:col-span-6">
            <h2 className="mb-3 text-sm font-bold">By Department (Last 30 Days)</h2>
            <BreakdownBarChart data={departmentBreakdown} />
          </GlassCard>
        )}
      </div>

      {/* Bottom Operational Panels */}
      <div className={`grid gap-6 ${isSupervisor ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
        <GlassCard>
          <h2 className="mb-3 text-sm font-bold">Top Late-Comers (30 Days)</h2>
          {topLateComers.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No late arrivals in the past 30 days.</p>
          ) : (
            <div className="space-y-2.5">
              {topLateComers.map((item, idx) => (
                <div
                  key={`${item.name}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200/60 bg-white/50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div>
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-[11px] text-slate-500">{item.company}</p>
                  </div>
                  <Badge tone="warning">
                    {item.lateCount}x · {item.lateMinutes}m
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard>
          <h2 className="mb-3 text-sm font-bold">Not Checked In Today</h2>
          {absentees.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">Everyone is accounted for today.</p>
          ) : (
            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
              {absentees.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/60 bg-white/50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{a.name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {a.company} · {a.department}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {isSuperAdmin ? (
                      <>
                        <Button
                          size="sm"
                          disabled={markingId === a.id}
                          onClick={() => handleQuickMarkAbsentee(a, "present")}
                          title="Mark Present Today"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Present
                        </Button>
                        {!a.isMarkedAbsent ? (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={markingId === a.id}
                            onClick={() => handleQuickMarkAbsentee(a, "absent")}
                            title="Mark Absent Today"
                          >
                            <X className="h-3.5 w-3.5" />
                            Absent
                          </Button>
                        ) : (
                          <Badge tone="danger">Marked Absent</Badge>
                        )}
                      </>
                    ) : (
                      <Badge tone="danger">Absent</Badge>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        {!isSupervisor && (
          <GlassCard>
            <div className="mb-3 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-rose-500" />
              <h2 className="text-sm font-bold">Suspicious Activity</h2>
            </div>
            {suspiciousAttempts.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No suspicious punch attempts flagged.</p>
            ) : (
              <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1">
                {suspiciousAttempts.map((s) => (
                  <div
                    key={s.id}
                    className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold">{s.userName}</span>
                      <Badge tone="danger">
                        <AlertOctagon className="h-3 w-3" />
                        {s.punchType.replace("_", " ")}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                      {s.failureReason || "Flagged for anomaly"}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {s.flags.map((f) => (
                        <span
                          key={f}
                          className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-600 dark:text-rose-300"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>
        )}
      </div>

      {/* Super Admin Exclusive: Password Reset Requests from Manager/Supervisor/Employee login */}
      {isSuperAdmin && (
        <GlassCard>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-indigo-500" />
              <div>
                <h2 className="text-sm font-bold">Password Reset Requests (Super Admin Only)</h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Requests submitted from &ldquo;Forgot Password? Contact Admin!&rdquo; on Manager &amp; Employee login
                </p>
              </div>
            </div>
            <Badge tone={resetRequests.some((r) => r.status === "pending") ? "warning" : "success"}>
              {resetRequests.filter((r) => r.status === "pending").length} Pending
            </Badge>
          </div>

          {resetRequests.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No password reset requests submitted yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {resetRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-white/55 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/55"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold">{req.full_name}</span>
                      <Badge tone={req.role_panel === "management" ? "violet" : "info"}>
                        {req.role_panel === "management" ? "Manager / Supervisor" : "Employee"}
                      </Badge>
                      <Badge
                        tone={
                          req.status === "pending"
                            ? "warning"
                            : req.status === "resolved"
                              ? "success"
                              : "neutral"
                        }
                      >
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      ID / Email: <span className="font-mono font-semibold">{req.identifier}</span>
                      {req.company_name ? ` · ${req.company_name}` : ""}
                      {req.matched_user_id ? " · Matched account" : " · Manual lookup needed"}
                    </p>
                    {req.reason && (
                      <p className="text-[11px] text-slate-500">Note: {req.reason}</p>
                    )}
                    <p className="text-[10px] text-slate-400">
                      Submitted {formatDateTimeInZone(req.created_at)}
                    </p>
                  </div>

                  {req.status === "pending" && (
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => {
                          setResolvePassword("TempReset@123");
                          setResolvingReq(req);
                        }}
                      >
                        Reset Password &amp; Resolve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleDismissResetRequest(req.id)}
                      >
                        Dismiss
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      <Modal
        open={Boolean(resolvingReq)}
        onClose={() => setResolvingReq(null)}
        title={`Resolve Reset for ${resolvingReq?.full_name || "User"}`}
        description="Assign a new temporary password. The user will see a mandatory Change Password popup on next login."
      >
        <form onSubmit={handleResolveResetRequest} className="space-y-3">
          {resolvingReq?.matched_user_id ? (
            <div>
              <label className="mb-1 block text-xs font-semibold">
                New Temporary Password (min 8 chars)
              </label>
              <Input
                required
                minLength={8}
                value={resolvePassword}
                onChange={(e) => setResolvePassword(e.target.value)}
              />
            </div>
          ) : (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
              No automatic account matched &ldquo;{resolvingReq?.identifier}&rdquo;. You can mark
              this request resolved after manually updating the user in Employees or Settings.
            </div>
          )}
          <Button type="submit" disabled={savingResolve} className="w-full">
            {savingResolve ? "Applying..." : "Confirm & Mark Resolved"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
