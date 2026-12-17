"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarCheck2, Check, X } from "lucide-react";
import { Badge, Button, EmptyState, GlassCard, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";
import { formatClockTime12h } from "@/lib/utils";
import type { LeaveRequest } from "@/types/database";

export interface AdminLeaveRow extends LeaveRequest {
  profile: { full_name: string; email: string } | { full_name: string; email: string }[] | null;
  company: { name: string } | { name: string }[] | null;
  leave_type: { name: string; color: string } | { name: string; color: string }[] | null;
}

export function AdminLeavesClient({ leaves }: { leaves: AdminLeaveRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const review = async (id: string, status: "approved" | "rejected") => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/leaves/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, review_note: notes[id] || "" }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Review failed", description: data.error, type: "error" });
        return;
      }
      toast({ title: `Leave ${status}`, type: status === "approved" ? "success" : "info" });
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Leave Management</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Review, approve, or reject employee time-off requests
        </p>
      </div>

      <GlassCard>
        {leaves.length === 0 ? (
          <EmptyState
            icon={<CalendarCheck2 className="h-6 w-6" />}
            title="No leave requests"
            description="Submitted employee leave requests will appear here."
          />
        ) : (
          <div className="space-y-3">
            {leaves.map((l) => {
              const prof = Array.isArray(l.profile) ? l.profile[0] : l.profile;
              const comp = Array.isArray(l.company) ? l.company[0] : l.company;
              const lt = Array.isArray(l.leave_type) ? l.leave_type[0] : l.leave_type;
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
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/70 bg-white/50 p-4 dark:border-slate-800 dark:bg-slate-900/50 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold">{prof?.full_name || "Employee"}</span>
                      <Badge tone="info">{comp?.name || "—"}</Badge>
                      {l.leave_mode === "short_leave" && (
                        <Badge tone="violet">Short Leave ({l.short_leave_hours || 1}h)</Badge>
                      )}
                      {l.is_probation_unpaid && <Badge tone="warning">Unpaid / Probation</Badge>}
                      <Badge tone={tone}>{l.status}</Badge>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-indigo-500">
                      {lt?.name || "Leave"} ·{" "}
                      {l.leave_mode === "short_leave"
                        ? `${l.start_date} · ${
                            l.short_leave_start_time
                              ? `${formatClockTime12h(l.short_leave_start_time)} – ${formatClockTime12h(l.short_leave_end_time)}`
                              : `${l.short_leave_hours || 1}h`
                          } (${l.days_count} day eq.)`
                        : `${l.start_date} → ${l.end_date} (${l.days_count} day(s))`}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{l.reason}</p>
                  </div>

                  {l.status === "pending" && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        placeholder="Optional review note"
                        value={notes[l.id] || ""}
                        onChange={(e) => setNotes((p) => ({ ...p, [l.id]: e.target.value }))}
                        className="h-9 w-44 text-xs"
                      />
                      <Button
                        size="sm"
                        disabled={busyId === l.id}
                        onClick={() => review(l.id, "approved")}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyId === l.id}
                        onClick={() => review(l.id, "rejected")}
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
