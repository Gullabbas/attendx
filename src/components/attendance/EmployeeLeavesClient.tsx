"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Palmtree } from "lucide-react";
import {
  Badge,
  Button,
  EmptyState,
  GlassCard,
  Input,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";
import type { LeaveRequest, LeaveType } from "@/types/database";

export function EmployeeLeavesClient({
  leaveTypes,
  leaves,
}: {
  leaveTypes: LeaveType[];
  leaves: LeaveRequest[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [leaveTypeId, setLeaveTypeId] = useState(leaveTypes[0]?.id || "");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const usedByType = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of leaves) {
      if (l.status === "approved") {
        map.set(l.leave_type_id, (map.get(l.leave_type_id) || 0) + Number(l.days_count));
      }
    }
    return map;
  }, [leaves]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/employee/leaves", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leave_type_id: leaveTypeId,
          start_date: startDate,
          end_date: endDate,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Request failed", description: data.error, type: "error" });
        return;
      }
      toast({ title: "Leave submitted", description: "Sent to your admin for approval.", type: "success" });
      setStartDate("");
      setEndDate("");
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
          const remaining = Math.max(0, lt.annual_quota - used);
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
          <div className="mb-4 flex items-center gap-2">
            <CalendarPlus className="h-4 w-4 text-indigo-500" />
            <h2 className="text-base font-bold">Request Leave</h2>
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
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">{lt?.name || "Leave"}</span>
                        <Badge tone={tone}>{l.status}</Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {l.start_date} to {l.end_date} ({l.days_count} day(s))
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
