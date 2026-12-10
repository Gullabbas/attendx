"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, ShieldAlert } from "lucide-react";
import { Button, GlassCard, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword, confirmPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to update password.");
        return;
      }
      toast({
        title: "Password updated",
        description: "Your account is now secured.",
        type: "success",
      });
      router.push(data.redirectTo || "/employee");
      router.refresh();
    } catch {
      setError("Network error while changing password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <GlassCard className="w-full max-w-md rounded-3xl p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="brand-gradient mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-white">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold">Set Your New Password</h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            For security, you must change your temporary password before accessing AttendX.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="newPassword" className="text-xs font-semibold">
              New Password
            </label>
            <Input
              id="newPassword"
              type="password"
              required
              minLength={8}
              placeholder="Min 8 chars, 1 uppercase, 1 number"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="confirmPassword" className="text-xs font-semibold">
              Confirm New Password
            </label>
            <Input
              id="confirmPassword"
              type="password"
              required
              minLength={8}
              placeholder="Re-enter password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? "Updating..." : "Update Password & Continue"}
          </Button>
        </form>
      </GlassCard>
    </div>
  );
}
