"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, Lock, Mail, MapPin, ShieldCheck } from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/providers/ToastProvider";
import type { PlatformSettings } from "@/types/database";

function LoginForm({ platformSettings }: { platformSettings: PlatformSettings }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const reducedMotion = useReducedMotion() || !platformSettings.enable_animations;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    const reason = searchParams.get("reason");
    const err = searchParams.get("error");
    if (reason === "timeout") return "Your session expired due to inactivity. Please sign in again.";
    if (err === "account_inactive") return "Your account has been deactivated by an administrator.";
    return null;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Sign in failed.");
        return;
      }

      toast({
        title: `Welcome to ${platformSettings.app_name}`,
        description: data.mustChangePassword
          ? "Please update your temporary password before continuing."
          : "Redirecting to your workspace...",
        type: "success",
      });

      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setErrorMsg("Network error. Check your internet connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden px-3 py-8 sm:px-6 sm:py-12">
      {platformSettings.login_bg_style !== "minimal" && (
        <>
          <motion.div
            animate={reducedMotion ? undefined : { scale: [1, 1.12, 1], x: [0, 24, 0], y: [0, 12, 0] }}
            transition={{ duration: 12, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-indigo-500/25 blur-3xl sm:h-96 sm:w-96"
          />
          <motion.div
            animate={reducedMotion ? undefined : { scale: [1, 1.15, 1], y: [0, -24, 0], x: [0, -18, 0] }}
            transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute -bottom-24 -right-24 h-80 w-80 rounded-full bg-cyan-500/25 blur-3xl sm:h-[26rem] sm:w-[26rem]"
          />
        </>
      )}

      {platformSettings.enable_3d_effects && platformSettings.login_bg_style === "mesh" && (
        <>
          <motion.div
            animate={reducedMotion ? undefined : { y: [0, -14, 0], rotate: [0, 6, 0] }}
            transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute left-[12%] top-[18%] hidden h-16 w-16 rounded-full border border-white/30 bg-gradient-to-br from-indigo-400/35 to-cyan-400/10 shadow-2xl shadow-indigo-500/30 backdrop-blur-md lg:block"
          />
          <motion.div
            animate={reducedMotion ? undefined : { y: [0, 16, 0], rotate: [0, -8, 0] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
            className="pointer-events-none absolute bottom-[18%] right-[14%] hidden h-20 w-20 rounded-3xl border border-white/25 bg-gradient-to-tr from-violet-500/30 to-indigo-400/10 shadow-2xl shadow-violet-500/25 backdrop-blur-md lg:block"
          />
        </>
      )}

      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        style={{ perspective: 1200 }}
        className={`glass-card ${platformSettings.enable_3d_effects ? "glass-card-3d" : ""} relative z-10 w-full max-w-md ${platformSettings.card_radius} p-5 sm:p-9`}
      >
        <div className="mb-6 flex flex-col items-center text-center sm:mb-7">
          {platformSettings.logo_url ? (
            <img
              src={platformSettings.logo_url}
              alt={platformSettings.app_name}
              className="mb-4 h-16 w-16 rounded-2xl object-cover shadow-xl ring-2 ring-indigo-500/30"
            />
          ) : (
            <motion.div
              whileHover={reducedMotion ? undefined : { rotateY: 12, rotateX: -8, scale: 1.05 }}
              transition={{ type: "spring", stiffness: 280, damping: 18 }}
              className="dome-3d-checkin mb-4 flex h-14 w-14 items-center justify-center rounded-2xl text-white sm:h-16 sm:w-16"
            >
              <MapPin className="h-7 w-7" />
            </motion.div>
          )}
          <h1 className="brand-gradient-text text-3xl font-extrabold tracking-tight">
            {platformSettings.app_name}
          </h1>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            {platformSettings.tagline}
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mb-5 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-600 dark:text-rose-300"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="email" className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Work Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400 sm:top-3" />
              <Input
                id="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="password"
              className="text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-400 sm:top-3" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-10 pr-10"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-2 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 sm:top-1.5 cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <Button type="submit" size="lg" disabled={loading} className="mt-2 w-full">
            {loading ? "Signing in..." : "Sign In"}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>

        <div className="mt-6 flex items-center justify-center gap-2 border-t border-slate-200/60 pt-5 text-center text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:text-xs">
          <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-500" />
          <span>Invitation-only access. Accounts are provisioned by your admin.</span>
        </div>
      </motion.div>
    </div>
  );
}

export function LoginClient({ platformSettings }: { platformSettings: PlatformSettings }) {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Loading...</div>}>
      <LoginForm platformSettings={platformSettings} />
    </Suspense>
  );
}
