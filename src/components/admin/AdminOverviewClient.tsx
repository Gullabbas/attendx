"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertOctagon,
  CalendarOff,
  CheckCircle2,
  Clock,
  Play,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  UserX,
} from "lucide-react";
import { Badge, Button, GlassCard, StatusBadge } from "@/components/ui/primitives";
import { Motion3DCard, MotionFadeIn } from "@/components/ui/MotionPrimitives";
import {
  AttendanceTrendChart,
  BreakdownBarChart,
  type DailyTrendPoint,
  type GroupBreakdownPoint,
} from "@/components/charts/AdminCharts";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/ToastProvider";
import { formatDistance, formatTimeInZone } from "@/lib/utils";
import type { AttendanceStatus } from "@/types/database";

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
  selectedCompanyId,
  totals,
  attendanceRate,
  trendData,
  companyBreakdown,
  departmentBreakdown,
  liveFeed,
  topLateComers,
  absentees,
  suspiciousAttempts,
}: {
  selectedCompanyId: string | null;
  totals: {
    totalEmployees: number;
    present: number;
    late: number;
    absent: number;
    onLeave: number;
  };
  attendanceRate: number;
  trendData: DailyTrendPoint[];
  companyBreakdown: GroupBreakdownPoint[];
  departmentBreakdown: GroupBreakdownPoint[];
  liveFeed: OverviewFeedItem[];
  topLateComers: { name: string; company: string; lateMinutes: number; lateCount: number }[];
  absentees: { id: string; name: string; company: string; department: string }[];
  suspiciousAttempts: SuspiciousAttemptItem[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [runningEod, setRunningEod] = useState(false);
  const [realtimeActive, setRealtimeActive] = useState(false);

  // Supabase Realtime subscription for instant live dashboard updates
  useEffect(() => {
    let supabase: ReturnType<typeof createClient> | null = null;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel("admin-live-attendance")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance_records" },
        () => {
          router.refresh();
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "attendance_attempts" },
        () => {
          router.refresh();
        }
      )
      .subscribe((status: string) => {
        setRealtimeActive(status === "SUBSCRIBED");
      });

    return () => {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight">Operations Overview</h1>
            <Badge tone={realtimeActive ? "success" : "info"}>
              <Activity className="h-3 w-3" />
              {realtimeActive ? "Realtime Live" : "Synced"}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Today&apos;s attendance metrics, live geofenced punches, and anti-spoofing alerts
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => router.refresh()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button size="sm" onClick={handleRunEod} disabled={runningEod}>
            <Play className="h-3.5 w-3.5" />
            {runningEod ? "Processing..." : "Run EOD Sync"}
          </Button>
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

        <Motion3DCard delay={0.06}>
          <GlassCard interactive className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Late</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-amber-500">{totals.late}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">past grace period</p>
          </GlassCard>
        </Motion3DCard>

        <Motion3DCard delay={0.1}>
          <GlassCard interactive className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Absent</span>
              <UserX className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-rose-500">{totals.absent}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">no punch today</p>
          </GlassCard>
        </Motion3DCard>

        <Motion3DCard delay={0.14}>
          <GlassCard interactive className="p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>On Leave</span>
              <CalendarOff className="h-4 w-4 text-cyan-500" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-cyan-500">{totals.onLeave}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">approved today</p>
          </GlassCard>
        </Motion3DCard>

        <Motion3DCard delay={0.18} className="col-span-2 sm:col-span-2 xl:col-span-1">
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
      <MotionFadeIn delay={0.12} className="grid gap-6 lg:grid-cols-12">
        <GlassCard interactive className="min-w-0 lg:col-span-7">
          <h2 className="mb-3 text-sm font-bold">7-Day Attendance Trend</h2>
          <AttendanceTrendChart data={trendData} />
        </GlassCard>
        <GlassCard interactive className="min-w-0 lg:col-span-5">
          <h2 className="mb-3 text-sm font-bold">By Company</h2>
          <BreakdownBarChart data={companyBreakdown} />
        </GlassCard>
      </MotionFadeIn>

      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="lg:col-span-6">
          <h2 className="mb-3 text-sm font-bold">By Department (Last 7 Days)</h2>
          <BreakdownBarChart data={departmentBreakdown} />
        </GlassCard>

        {/* Live Check-In Feed */}
        <GlassCard className="lg:col-span-6">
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
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Top Late Comers */}
        <GlassCard>
          <h2 className="mb-3 text-sm font-bold">Top Late-Comers (7 Days)</h2>
          {topLateComers.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">No late arrivals in the past 7 days.</p>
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

        {/* Absentees Today */}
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

        {/* Suspicious Activity */}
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
      </div>
    </div>
  );
}
