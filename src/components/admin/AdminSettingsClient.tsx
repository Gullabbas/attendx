"use client";

import React, { useState } from "react";
import { KeyRound, Palette, Shield } from "lucide-react";
import { Button, GlassCard, Input } from "@/components/ui/primitives";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import type { Profile } from "@/types/database";

export function AdminSettingsClient({ profile }: { profile: Profile }) {
  const { theme, setTheme } = useTheme();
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
        toast({ title: "Password update failed", description: data.error, type: "error" });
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Admin Settings</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage administrator profile, password, appearance, and security defaults
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="space-y-4 lg:col-span-6">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-indigo-500" />
            <h2 className="text-base font-bold">Account Overview</h2>
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-500">Full Name</p>
              <p className="font-semibold">{profile.full_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Email</p>
              <p className="font-semibold">{profile.email}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Role</p>
              <p className="font-semibold uppercase">{profile.role.replace("_", " ")}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Default System Timezone</p>
              <p className="font-semibold">Asia/Karachi</p>
            </div>
          </div>

          <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <div className="mb-2 flex items-center gap-2">
              <Palette className="h-4 w-4 text-cyan-500" />
              <span className="text-xs font-bold">Theme Preference</span>
            </div>
            <div className="flex gap-2">
              <Button
                variant={theme === "light" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setTheme("light")}
              >
                Light Glass
              </Button>
              <Button
                variant={theme === "dark" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setTheme("dark")}
              >
                Dark Obsidian
              </Button>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-6">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-500" />
            <h2 className="text-base font-bold">Change Admin Password</h2>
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
            <Button type="submit" disabled={saving}>
              {saving ? "Updating..." : "Update Password"}
            </Button>
          </form>
        </GlassCard>
      </div>
    </div>
  );
}
