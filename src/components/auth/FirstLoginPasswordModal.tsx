"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, LogOut, ShieldAlert, ShieldCheck } from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";

export function FirstLoginPasswordModal({
  userEmail,
  roleLabel,
  onSuccessRedirect,
}: {
  userEmail?: string;
  roleLabel?: string;
  onSuccessRedirect?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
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
        title: "New password saved",
        description: "Your account is now unlocked and secured.",
        type: "success",
      });
      if (onSuccessRedirect) {
        router.push(onSuccessRedirect);
      }
      router.refresh();
    } catch {
      setError("Network error while changing password.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-login-pw-title"
      className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
    >
      <div className="glass-card w-full max-w-md rounded-3xl border border-indigo-500/30 p-6 shadow-2xl sm:p-8">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="btn-3d-primary mb-3 flex h-13 w-13 items-center justify-center rounded-2xl text-white">
            <KeyRound className="h-6 w-6" />
          </div>
          <span className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            First-Time Login Setup
          </span>
          <h1 id="first-login-pw-title" className="mt-1 text-xl font-extrabold tracking-tight">
            Change Temporary Password
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Welcome{roleLabel ? ` (${roleLabel})` : ""}! Please create your own new password before
            continuing{userEmail ? ` as ${userEmail}` : ""}.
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label htmlFor="popupNewPassword" className="text-xs font-semibold">
              New Password
            </label>
            <div className="relative">
              <Input
                id="popupNewPassword"
                type={showNew ? "text" : "password"}
                required
                minLength={8}
                placeholder="Min 8 chars, 1 uppercase, 1 number"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="pr-10"
              />
              <button
                type="button"
                aria-label={showNew ? "Hide password" : "Show password"}
                onClick={() => setShowNew((p) => !p)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="popupConfirmPassword" className="text-xs font-semibold">
              Confirm New Password
            </label>
            <div className="relative">
              <Input
                id="popupConfirmPassword"
                type={showConfirm ? "text" : "password"}
                required
                minLength={8}
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="pr-10"
              />
              <button
                type="button"
                aria-label={showConfirm ? "Hide password" : "Show password"}
                onClick={() => setShowConfirm((p) => !p)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button type="submit" size="lg" disabled={loading} className="w-full">
            {loading ? "Saving Password..." : "Save New Password & Enter"}
          </Button>
        </form>

        <div className="mt-4 border-t border-slate-200/70 pt-3 text-center dark:border-slate-800">
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-rose-500 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign out instead
          </button>
        </div>
      </div>
    </div>
  );
}
