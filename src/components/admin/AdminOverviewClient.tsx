"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertOctagon,
  CalendarOff,
  CheckCircle2,
  Clock,
  KeyRound,
  Play,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserX,
} from "lucide-react";
import { Badge, Button, GlassCard, Input, Modal, StatusBadge } from "@/components/ui/primitives";
import { Motion3DCard, MotionFadeIn } from "@/components/ui/MotionPrimitives";
import {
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
  officeName: string;
  status: AttendanceStatus;
  checkInAt: string | null;
  lateMinutes: number;
  distanceM: number | null;
  timezone: string;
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
  userRole,
  assignedCompanyName,
  selectedCompanyId,
  totals,
  attendanceRate,
  trendData7d,
  trendData30d,
  companyBreakdown,
  departmentBreakdown,
  liveFeed,
  topLateComers,
  absentees,
  suspiciousAttempts,
  resetRequests = [],
}: {
  userRole: UserRole;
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
  topLateComers: { name: string; company: string; lateMinutes: number; lateCount: number }[];
  absentees: { id: string; name: string; company: string; department: string }[];
  suspiciousAttempts: SuspiciousAttemptItem[];
  resetRequests?: PasswordResetRequest[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const isSuperAdmin = userRole === "super_admin";
  const isSupervisor = userRole === "supervisor";
  const canRunEod = canCorrectAttendanceOrLeaves(userRole);

  const [trendRange, setTrendRange] = useState<"7d" | "30d">(isSupervisor ? "30d" : "7d");
  const [runningEod, setRunningEod] = useState(false);
  const [realtimeActive, setRealtimeActive] = useState(false);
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

  const activeTrend = trendRange === "30d" ? trendData30d : trendData7d;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight">
              {isSupervisor && assignedCompanyName
                ? `${assignedCompanyName} — Monthly Overview`
                : "Operations Overview"}
            </h1>
            <Badge tone={realtimeActive ? "success" : "info"}>
              <Activity className="h-3 w-3" />
              {realtimeActive ? "Realtime Live" : "Synced"}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isSupervisor
              ? "Assigned company monthly attendance trends and employee activity"
              : "Today's attendance metrics, live geofenced punches, and monthly trends"}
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

      {/* Charts */}
      <MotionFadeIn delay={0.08} className="grid gap-6 lg:grid-cols-12">
        <GlassCard interactive className="min-w-0 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold">
              {trendRange === "30d" ? "30-Day Monthly Attendance Graph" : "7-Day Attendance Trend"}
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
                30 Days (Monthly)
              </Button>
            </div>
          </div>
          <AttendanceTrendChart data={activeTrend} />
        </GlassCard>

        <GlassCard interactive className="min-w-0 lg:col-span-5">
          <h2 className="mb-3 text-sm font-bold">
            {isSupervisor ? "Department Breakdown (30 Days)" : "By Company (30 Days)"}
          </h2>
          <BreakdownBarChart data={isSupervisor ? departmentBreakdown : companyBreakdown} />
        </GlassCard>
      </MotionFadeIn>

      <div className="grid gap-6 lg:grid-cols-12">
        {!isSupervisor && (
          <GlassCard className="min-w-0 lg:col-span-6">
            <h2 className="mb-3 text-sm font-bold">By Department (Last 30 Days)</h2>
            <BreakdownBarChart data={departmentBreakdown} />
          </GlassCard>
        )}

        {/* Live Check-In Feed */}
        <GlassCard className={`min-w-0 ${isSupervisor ? "lg:col-span-12" : "lg:col-span-6"}`}>
          <h2 className="mb-3 text-sm font-bold">Live Check-In Feed (Today)</h2>
          {liveFeed.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No check-ins recorded yet today.</p>
          ) : (
            <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
              {liveFeed.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-white/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold">{item.userName}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {item.companyName} · {item.officeName} · {formatDistance(item.distanceM)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[11px]">
                      {formatTimeInZone(item.checkInAt, item.timezone)}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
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
                  className="flex items-center justify-between rounded-xl border border-slate-200/60 bg-white/50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div>
                    <p className="font-semibold">{a.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {a.company} · {a.department}
                    </p>
                  </div>
                  <Badge tone="danger">Absent</Badge>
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
