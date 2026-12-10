"use client";

import React, { useState } from "react";
import { KeyRound, UserCheck } from "lucide-react";
import { Button, GlassCard, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";
import type { Company, EmployeeDetails, Profile } from "@/types/database";

export function EmployeeProfileClient({
  profile,
  details,
  company,
}: {
  profile: Profile;
  details: EmployeeDetails | null;
  company: Company | null;
}) {
  const { toast } = useToast();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword, confirmPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: data.error, type: "error" });
        return;
      }
      toast({ title: "Password updated", type: "success" });
      setNewPassword("");
      setConfirmPassword("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <GlassCard className="lg:col-span-7">
        <div className="mb-4 flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-indigo-500" />
          <h1 className="text-lg font-bold">Employee Profile</h1>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 text-sm">
          <div>
            <p className="text-xs text-slate-500">Full Name</p>
            <p className="font-semibold">{profile.full_name}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Email</p>
            <p className="font-semibold">{profile.email}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Employee ID</p>
            <p className="font-semibold">{profile.employee_code || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Company</p>
            <p className="font-semibold">{company?.name || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Department</p>
            <p className="font-semibold">{details?.department || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Designation</p>
            <p className="font-semibold">{details?.designation || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Phone</p>
            <p className="font-semibold">{details?.phone || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Joining Date</p>
            <p className="font-semibold">{details?.joining_date || "—"}</p>
          </div>
        </div>
      </GlassCard>

      <GlassCard className="lg:col-span-5">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-indigo-500" />
          <h2 className="text-lg font-bold">Change Password</h2>
        </div>
        <form onSubmit={handlePasswordChange} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold">New Password</label>
            <Input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Confirm Password</label>
            <Input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={saving} className="w-full">
            {saving ? "Updating..." : "Update Password"}
          </Button>
        </form>
      </GlassCard>
    </div>
  );
}
