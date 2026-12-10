"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Palmtree, Plus, Trash2 } from "lucide-react";
import { Badge, Button, EmptyState, GlassCard, Input, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";
import type { Company, Holiday } from "@/types/database";

export interface HolidayWithCompany extends Holiday {
  company: { name: string } | { name: string }[] | null;
}

export function AdminHolidaysClient({
  holidays,
  companies,
}: {
  holidays: HolidayWithCompany[];
  companies: Company[];
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [companyId, setCompanyId] = useState(companies[0]?.id || "");
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [recurring, setRecurring] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/holidays", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: companyId,
          name,
          holiday_date: date,
          is_recurring: recurring,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Create failed", description: data.error, type: "error" });
        return;
      }
      toast({ title: "Holiday added", type: "success" });
      setName("");
      setDate("");
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/admin/holidays?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast({ title: "Holiday removed", type: "info" });
      router.refresh();
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Holidays Calendar</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Public holidays prevent automatic absent penalties on scheduled dates
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <GlassCard className="min-w-0 lg:col-span-4">
          <h2 className="mb-4 text-base font-bold">Add Public Holiday</h2>
          <form onSubmit={handleCreate} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Company</label>
              <Select value={companyId} onChange={(e) => setCompanyId(e.target.value)} required>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Holiday Name</label>
              <Input
                required
                placeholder="e.g. Eid ul Fitr"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Date</label>
              <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
              />
              Annual recurring holiday
            </label>
            <Button type="submit" disabled={saving} className="w-full">
              <Plus className="h-4 w-4" />
              {saving ? "Adding..." : "Add Holiday"}
            </Button>
          </form>
        </GlassCard>

        <GlassCard className="min-w-0 lg:col-span-8">
          <h2 className="mb-4 text-base font-bold">Configured Holidays</h2>
          {holidays.length === 0 ? (
            <EmptyState
              icon={<Palmtree className="h-6 w-6" />}
              title="No holidays configured"
              description="Add company public holidays on the left."
            />
          ) : (
            <div className="space-y-2.5">
              {holidays.map((h) => {
                const comp = Array.isArray(h.company) ? h.company[0] : h.company;
                return (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="break-words font-bold">{h.name}</span>
                        <Badge tone="info">{comp?.name || "Company"}</Badge>
                        {h.is_recurring && <Badge tone="neutral">Annual</Badge>}
                      </div>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">{h.holiday_date}</p>
                    </div>
                    <Button variant="ghost" size="sm" className="shrink-0" onClick={() => handleDelete(h.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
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
