"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Clock, Palmtree } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  GlassCard,
  Input,
  Select,
  Textarea,
  Time12hInput,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";
import { isEmployeeInProbation } from "@/lib/attendance/benefits";
import { formatClockTime12h } from "@/lib/utils";
import type { LeaveRequest, LeaveType } from "@/types/database";

export function EmployeeLeavesClient({
  leaveTypes,
  leaves,
  joiningDate = null,
  probationMonths = 3,
  minFullDayHours = 8,
}: {
  leaveTypes: LeaveType[];
  leaves: LeaveRequest[];
  joiningDate?: string | null;
  probationMonths?: number;
  minFullDayHours?: number;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [leaveMode, setLeaveMode] = useState<"full_day" | "short_leave">("full_day");
  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id || "");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shortHours, setShortHours] = useState("1");
  const [shortStartTime, setShortStartTime] = useState("19:00");
  const [shortEndTime, setShortEndTime] = useState("20:00");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const usedByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of leaves) {
      if (l.status === "approved" && !l.is_probation_unpaid) {
        map.set(l.leave_type_id, (map.get(l.leave_type_id) || 0) + Number(l.days_count));
      }
    }
    return map;
  }, [leaves]);

  const selectedLeaveType = leaveTypes.find((lt) => lt.id === leaveTypeId);
  const selectedRemaining = selectedLeaveType
    ? Math.max(0, selectedLeaveType.annual_quota - (usedByType.get(selectedLeaveType.id) || 0))
    : 0;
  const probation = isEmployeeInProbation(joiningDate, probationMonths, startDate || new Date());
  const shortDayFraction = Number((Number(shortHours || 1) / Math.max(1, minFullDayHours)).toFixed(3));
  const shortWillDeductSalary =
    probation.inProbation || !(selectedLeaveType?.is_paid ?? true) || selectedRemaining < shortDayFraction;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/employee/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leave_type_id: leaveTypeId,
          leave_mode: leaveMode,
          start_date: startDate,
          end_date: leaveMode === "short_leave" ? startDate : endDate,
          short_leave_hours: leaveMode === "short_leave" ? Number(shortHours) : null,
          short_leave_start_time: leaveMode === "short_leave" ? shortStartTime : null,
          short_leave_end_time: leaveMode === "short_leave" ? shortEndTime : null,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Request failed", description: data.error, type: "error" });
        return;
      }
      toast({
        title: leaveMode === "short_leave" ? "Short leave submitted" : "Leave submitted",
        description: "Sent to your admin for approval.",
        type: "success",
      });
      setReason("");
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    const res = await fetch("/api/employee/leaves", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      toast({ title: "Leave cancelled", type: "info" });
      router.refresh();
    }
  };

  const typeMap = new Map(leaveTypes.map((lt) => [lt.id, lt]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Leaves & Balances</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Track your remaining annual leave quotas and submit time-off requests
        </p>
      </div>

      {/* Balances */}
      <div className="grid gap-3 sm:grid-cols-3">
        {leaveTypes.map((lt) => {
          const used = usedByType.get(lt.id) || 0;
          const remaining = Math.max(0, Number((lt.annual_quota - used).toFixed(2)));
          return (
            <GlassCard key={lt.id} className="p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">{lt.name}</span>
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: lt.color }}
                />
              </div>
              <p className="mt-2 text-2xl font-extrabold">
                {remaining}{" "}
                <span className="text-xs font-medium text-slate-500">/ {lt.annual_quota} days left</span>
              </p>
            </GlassCard>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="lg:col-span-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarPlus className="h-4 w-4 text-indigo-500" />
              <h2 className="text-base font-bold">Request Leave</h2>
            </div>
            <div className="inline-flex rounded-xl border border-slate-200/70 p-0.5 text-[11px] dark:border-slate-700">
              <button
                type="button"
                onClick={() => setLeaveMode("full_day")}
                className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                  leaveMode === "full_day"
                    ? "brand-gradient text-white shadow"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Full Day
              </button>
              <button
                type="button"
                onClick={() => setLeaveMode("short_leave")}
                className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                  leaveMode === "short_leave"
                    ? "brand-gradient text-white shadow"
                    : "text-slate-500 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                Short Leave (Hourly)
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold">Leave Type</label>
              <Select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} required>
                {leaveTypes.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name} ({lt.is_paid ? "Paid" : "Unpaid"})
                  </option>
                ))}
              </Select>
            </div>

            {leaveMode === "full_day" ? (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">Start Date</label>
                  <Input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">End Date</label>
                  <Input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Date</label>
                    <Input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Short Leave Hours</label>
                    <Select value={shortHours} onChange={(e) => setShortHours(e.target.value)}>
                      <option value="0.5">0.5 Hour (30 mins)</option>
                      <option value="1">1 Hour</option>
                      <option value="1.5">1.5 Hours</option>
                      <option value="2">2 Hours</option>
                      <option value="3">3 Hours</option>
                      <option value="4">4 Hours (Half Shift)</option>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">From Time (12h)</label>
                    <Time12hInput value={shortStartTime} onChange={setShortStartTime} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">To Time (12h)</label>
                    <Time12hInput value={shortEndTime} onChange={setShortEndTime} />
                  </div>
                </div>
                <div
                  className={`rounded-xl border p-2.5 text-[11px] leading-relaxed ${
                    shortWillDeductSalary
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {shortWillDeductSalary
                    ? probation.inProbation
                      ? `Probation active: ${shortHours}h will be deducted from your hourly salary.`
                      : `No paid leave quota left (or unpaid type): ${shortHours}h will deduct from salary.`
                    : `Post-probation Paid Leave: ${shortHours}h (${shortDayFraction} day) will be deducted from Paid Leave balance with zero salary cut.`}
                </div>
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-semibold">Reason</label>
              <Textarea
                rows={3}
                required
                placeholder="Briefly describe the reason for leave..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full">
              {submitting ? "Submitting..." : "Submit Leave Request"}
            </Button>
          </form>
        </GlassCard>

        <GlassCard className="lg:col-span-7">
          <h2 className="mb-4 text-base font-bold">Request History</h2>
          {leaves.length === 0 ? (
            <EmptyState
              icon={<Palmtree className="h-6 w-6" />}
              title="No leave requests yet"
              description="Submit your first leave request using the form."
            />
          ) : (
            <div className="space-y-3">
              {leaves.map((l) => {
                const lt = typeMap.get(l.leave_type_id);
                const tone =
                  l.status === "approved"
                    ? "success"
                    : l.status === "rejected"
                      ? "danger"
                      : l.status === "cancelled"
                        ? "neutral"
                        : "warning";
                return (
                  <div
                    key={l.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-white/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold">{lt?.name || "Leave"}</span>
                        {l.leave_mode === "short_leave" && (
                          <Badge tone="info">
                            <Clock className="h-3 w-3" />
                            Short Leave · {l.short_leave_hours || 1}h
                          </Badge>
                        )}
                        <Badge tone={tone}>{l.status}</Badge>
                        {l.is_probation_unpaid && <Badge tone="warning">Salary Deducted</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {l.leave_mode === "short_leave"
                          ? `${l.start_date} · ${
                              l.short_leave_start_time
                                ? `${formatClockTime12h(l.short_leave_start_time)} – ${formatClockTime12h(l.short_leave_end_time)}`
                                : `${l.short_leave_hours || 1}h`
                            } (${l.days_count} day eq.)`
                          : `${l.start_date} to ${l.end_date} (${l.days_count} day(s))`}
                      </p>
                      <p className="mt-1 text-xs">{l.reason}</p>
                      {l.review_note && (
                        <p className="mt-1 text-[11px] text-indigo-500">Admin note: {l.review_note}</p>
                      )}
                    </div>
                    {l.status === "pending" && (
                      <Button variant="secondary" size="sm" onClick={() => handleCancel(l.id)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
