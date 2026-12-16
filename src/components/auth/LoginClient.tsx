"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  CalendarCheck2,
  Crown,
  Eye,
  EyeOff,
  HelpCircle,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  TrendingUp,
  User,
  Users,
} from "lucide-react";
import { useToast } from "@/components/providers/ToastProvider";
import { useTheme } from "@/components/providers/ThemeProvider";
import { ACCESS_PANEL_META, type AccessPanel } from "@/lib/auth/roles";
import {
  AccessPanelIllustration,
  BrandAttendanceEmblem,
} from "@/components/auth/AccessPanelIllustration";
import type { PlatformSettings } from "@/types/database";

const ACCESS_PANELS: Array<{
  id: AccessPanel;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  placeholder: string;
}> = [
  {
    id: "admin",
    label: "Super Admin & Admin",
    icon: Crown,
    placeholder: "Username, Admin ID or Email",
  },
  {
    id: "management",
    label: "Manager & Supervisor",
    icon: Users,
    placeholder: "Username, Staff ID or Email",
  },
  {
    id: "employee",
    label: "Employee",
    icon: User,
    placeholder: "Employee ID or Work Email",
  },
];

function BrandTitle({ appName }: { appName: string }) {
  const parts = appName.trim().split(/\s+/);
  if (parts.length > 1) {
    const last = parts[parts.length - 1];
    const head = parts.slice(0, -1).join(" ");
    return (
      <>
        <span className="text-white">{head} </span>
        <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
          {last}
        </span>
      </>
    );
  }
  return (
    <>
      <span className="text-white">{appName} </span>
      <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
        System
      </span>
    </>
  );
}

function OfficeAtmosphereBackdrop({
  loginBgStyle,
  reducedMotion,
}: {
  loginBgStyle: PlatformSettings["login_bg_style"];
  reducedMotion: boolean;
}) {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-[#06142c]">
      {/* Architectural glass office ambience SVG */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full opacity-55"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="windowSun" cx="12%" cy="28%" r="48%">
            <stop offset="0%" stopColor="#93C5FD" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#1D4ED8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#06142C" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="deskRim" cx="85%" cy="32%" r="45%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#06142C" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="wallGrad" x1="0" y1="0" x2="1440" y2="900" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0B2244" />
            <stop offset="50%" stopColor="#102C57" />
            <stop offset="100%" stopColor="#051126" />
          </linearGradient>
        </defs>

        <rect width="1440" height="900" fill="url(#wallGrad)" />
        <rect width="1440" height="900" fill="url(#windowSun)" />
        <rect width="1440" height="900" fill="url(#deskRim)" />

        {/* Blurred modern glass window panes on left */}
        <g opacity="0.22" fill="#BAE6FD">
          <polygon points="0,40 165,95 165,680 0,760" />
          <polygon points="180,102 315,148 315,610 180,670" opacity="0.65" />
        </g>

        {/* Blurred wall clock silhouette on top right */}
        <g opacity="0.24" transform="translate(1230, 140)">
          <circle cx="0" cy="0" r="88" fill="#0F172A" stroke="#93C5FD" strokeWidth="6" />
          <circle cx="0" cy="0" r="76" fill="#E2E8F0" fillOpacity="0.16" />
          <line x1="0" y1="0" x2="0" y2="-46" stroke="#CBD5E1" strokeWidth="5" strokeLinecap="round" />
          <line x1="0" y1="0" x2="36" y2="20" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
          <circle cx="0" cy="0" r="5" fill="#E2E8F0" />
        </g>

        {/* Soft architectural shelf & foliage hints */}
        <g opacity="0.18">
          <ellipse cx="90" cy="790" rx="220" ry="40" fill="#38BDF8" />
          <path d="M-20 820 Q50 520 120 440 Q90 620 45 820 Z" fill="#22C55E" />
          <path d="M10 820 Q110 580 185 520 Q135 660 80 820 Z" fill="#10B981" />
          <rect x="1150" y="540" width="290" height="14" rx="4" fill="#1E3A8A" />
        </g>
      </svg>

      {/* Atmospheric frosted wash + subtle brand glow orbs */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#071936]/70 via-[#0a234a]/55 to-[#040f24]/90 backdrop-blur-[6px]" />

      {loginBgStyle !== "minimal" && (
        <>
          <motion.div
            animate={reducedMotion ? undefined : { scale: [1, 1.08, 1], x: [0, 18, 0] }}
            transition={{ duration: 13, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -left-24 top-12 h-80 w-80 rounded-full blur-3xl sm:h-[28rem] sm:w-[28rem]"
            style={{ background: "color-mix(in srgb, var(--brand-indigo) 32%, transparent)" }}
          />
          <motion.div
            animate={reducedMotion ? undefined : { scale: [1, 1.1, 1], y: [0, -18, 0] }}
            transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
            className="absolute -right-24 bottom-10 h-80 w-80 rounded-full blur-3xl sm:h-[26rem] sm:w-[26rem]"
            style={{ background: "color-mix(in srgb, var(--brand-cyan) 28%, transparent)" }}
          />
        </>
      )}
    </div>
  );
}

function LoginForm({ platformSettings }: { platformSettings: PlatformSettings }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { theme, toggleTheme } = useTheme();
  const reducedMotion = Boolean(useReducedMotion()) || !platformSettings.enable_animations;

  const initialPanelParam = searchParams.get("panel");
  const initialPanel: AccessPanel =
    initialPanelParam === "management" || initialPanelParam === "employee"
      ? initialPanelParam
      : "admin";

  const [selectedPanel, setSelectedPanel] = useState<AccessPanel>(initialPanel);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [contactAdminOpen, setContactAdminOpen] = useState(false);
  const [reqFullName, setReqFullName] = useState("");
  const [reqIdentifier, setReqIdentifier] = useState("");
  const [reqCompany, setReqCompany] = useState("");
  const [reqReason, setReqReason] = useState("");
  const [submittingResetReq, setSubmittingResetReq] = useState(false);
  const [reqSuccessMsg, setReqSuccessMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    const reason = searchParams.get("reason");
    const err = searchParams.get("error");
    if (reason === "timeout") return "Your session expired due to inactivity. Please sign in again.";
    if (err === "account_inactive") return "Your account has been deactivated by an administrator.";
    return null;
  });

  const activeMeta = ACCESS_PANEL_META[selectedPanel];
  const activePanelConfig = ACCESS_PANELS.find((p) => p.id === selectedPanel) || ACCESS_PANELS[0];
  const ActiveIcon = activePanelConfig.icon;

  const handlePanelChange = (panel: AccessPanel) => {
    setSelectedPanel(panel);
    setErrorMsg(null);
    setShowForgotHelp(false);
    setContactAdminOpen(false);
    setReqSuccessMsg(null);
  };

  const openContactAdminModal = () => {
    setReqIdentifier(email.trim());
    setReqFullName("");
    setReqCompany("");
    setReqReason("Forgot password / need a temporary password reset.");
    setReqSuccessMsg(null);
    setContactAdminOpen(true);
  };

  const handleSubmitResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedPanel === "admin") return;
    setSubmittingResetReq(true);
    try {
      const res = await fetch("/api/auth/password-reset-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: reqFullName,
          identifier: reqIdentifier,
          role_panel: selectedPanel,
          company_name: reqCompany || null,
          reason: reqReason || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Request failed", description: data.error, type: "error" });
        return;
      }
      setReqSuccessMsg(
        data.message || "Your password reset request has been sent to the Main Super Admin."
      );
      toast({
        title: "Reset request sent",
        description: "The Super Admin has been notified on their dashboard.",
        type: "success",
      });
    } finally {
      setSubmittingResetReq(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, accessPanel: selectedPanel }),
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
          : `Signed in via ${activeMeta.label} portal.`,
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
    <div className="relative flex min-h-[100dvh] flex-col justify-between overflow-x-clip text-white">
      <OfficeAtmosphereBackdrop
        loginBgStyle={platformSettings.login_bg_style}
        reducedMotion={reducedMotion}
      />

      {/* Top Subtle Utility Bar */}
      <header className="relative z-20 flex items-center justify-between px-4 pt-3 sm:px-8 sm:pt-4">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-sky-100 backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span>Geofenced Enterprise Portal</span>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-md transition hover:bg-white/20 cursor-pointer"
        >
          {theme === "dark" ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
        </button>
      </header>

      {/* Main Centered Stage */}
      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-3 py-4 sm:px-6 sm:py-6">
        {/* Hero Brand Lockup */}
        <motion.div
          initial={reducedMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="mb-5 flex flex-col items-center text-center sm:mb-6"
        >
          <div className="flex items-center justify-center gap-3 sm:gap-4">
            {platformSettings.logo_url ? (
              <img
                src={platformSettings.logo_url}
                alt={platformSettings.app_name}
                className="h-12 w-12 rounded-2xl object-cover shadow-lg ring-2 ring-sky-400/50 sm:h-14 sm:w-14"
              />
            ) : (
              <BrandAttendanceEmblem className="h-11 w-11 shrink-0 drop-shadow-[0_6px_18px_rgba(56,189,248,0.45)] sm:h-14 sm:w-14" />
            )}
            <h1 className="text-2xl font-extrabold tracking-tight drop-shadow-sm sm:text-4xl">
              <BrandTitle appName={platformSettings.app_name} />
            </h1>
          </div>

          <div className="mt-2 flex items-center gap-3 text-xs font-medium tracking-wider text-slate-200/90 sm:text-sm">
            <span className="h-px w-8 bg-gradient-to-r from-transparent to-sky-300/60 sm:w-14" />
            <span>Track &nbsp;•&nbsp; Manage &nbsp;•&nbsp; Grow</span>
            <span className="h-px w-8 bg-gradient-to-l from-transparent to-sky-300/60 sm:w-14" />
          </div>

          {platformSettings.tagline && (
            <p className="mt-1 hidden text-[11px] text-sky-200/75 sm:block">{platformSettings.tagline}</p>
          )}

          <p className="mt-3 text-sm font-medium text-slate-100 sm:mt-4 sm:text-base">
            Choose Your Access Level
          </p>
        </motion.div>

        {/* Access Level Selector Tabs */}
        <div
          role="tablist"
          aria-label="Login access panels"
          className="mb-4 flex w-full max-w-[780px] flex-wrap items-center justify-center gap-2 sm:mb-5 sm:gap-3"
        >
          {ACCESS_PANELS.map((tab) => {
            const TabIcon = tab.icon;
            const isActive = tab.id === selectedPanel;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handlePanelChange(tab.id)}
                className={`relative flex min-h-[44px] flex-1 basis-[calc(50%-0.5rem)] items-center justify-center gap-2 rounded-full border px-3.5 py-2.5 text-xs font-semibold transition-all duration-200 sm:flex-initial sm:basis-auto sm:min-w-[200px] sm:px-6 sm:text-sm cursor-pointer ${
                  isActive
                    ? "border-sky-300/80 bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 text-white shadow-[0_10px_28px_-4px_rgba(37,99,235,0.75),inset_0_1px_1px_rgba(255,255,255,0.5)]"
                    : "border-white/25 bg-slate-900/45 text-slate-100/90 backdrop-blur-md hover:border-sky-300/50 hover:bg-slate-800/60"
                }`}
              >
                <TabIcon className={`h-4 w-4 shrink-0 ${isActive ? "text-white" : "text-sky-300"}`} />
                <span className="truncate">{tab.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute -bottom-2 left-1/2 hidden h-0 w-0 -translate-x-1/2 border-l-[7px] border-r-[7px] border-t-[8px] border-l-transparent border-r-transparent border-t-blue-500 sm:block"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Central 2-Column 3D Frosted Login Card */}
        <motion.section
          aria-label={activeMeta.heading}
          initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          style={{ perspective: 1200 }}
          className={`relative w-full max-w-[860px] overflow-hidden ${platformSettings.card_radius} border border-white/75 bg-white/95 text-slate-900 shadow-[0_28px_70px_-14px_rgba(2,12,35,0.75)] backdrop-blur-xl dark:border-white/15 dark:bg-slate-900/92 dark:text-slate-100`}
        >
          {/* Subtle top specular rim */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent opacity-80" />

          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Left Illustration Column */}
            <div className="relative hidden items-center justify-center overflow-hidden bg-gradient-to-br from-sky-50/90 via-white to-blue-50/70 p-6 dark:from-slate-900/90 dark:via-slate-900 dark:to-blue-950/35 md:col-span-5 md:flex lg:p-8">
              <div className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-200/40 blur-3xl dark:bg-blue-500/15" />
              <AnimatePresence mode="wait">
                <AccessPanelIllustration
                  key={selectedPanel}
                  panel={selectedPanel}
                  animationsEnabled={platformSettings.enable_animations}
                  enable3D={platformSettings.enable_3d_effects}
                />
              </AnimatePresence>
            </div>

            {/* Right Login Form Column */}
            <div className="flex flex-col justify-center p-5 sm:p-8 md:col-span-7 md:border-l md:border-slate-200/70 dark:md:border-slate-800/80 lg:p-10">
              <AnimatePresence mode="wait">
                <motion.div
                  key={selectedPanel}
                  initial={reducedMotion ? false : { opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? undefined : { opacity: 0, x: -8 }}
                  transition={{ duration: 0.22 }}
                  className="mb-5 flex items-start gap-3"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-lg shadow-blue-500/30">
                    <ActiveIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-xl">
                      {activeMeta.heading}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                      {activeMeta.subtitle}
                    </p>
                  </div>
                </motion.div>
              </AnimatePresence>

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300"
                >
                  {errorMsg}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label htmlFor="login-identifier" className="sr-only">
                    Username or Email
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-identifier"
                      type="text"
                      required
                      autoComplete="username"
                      placeholder={activePanelConfig.placeholder}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 shadow-inner transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-800/75 dark:text-white dark:focus:bg-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="sr-only">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      placeholder="Password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="h-12 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-11 text-sm text-slate-900 placeholder:text-slate-400 shadow-inner transition focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-800/75 dark:text-white dark:focus:bg-slate-800"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-blue-500 to-sky-500 px-5 text-sm font-bold text-white shadow-[0_12px_26px_-6px_rgba(37,99,235,0.65),inset_0_1px_1px_rgba(255,255,255,0.4)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_32px_-6px_rgba(37,99,235,0.75)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{loading ? "Signing in..." : "Login"}</span>
                </button>
              </form>

              <div className="mt-4 flex flex-col items-center gap-2 text-center">
                {selectedPanel === "admin" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowForgotHelp((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 transition hover:text-blue-700 hover:underline dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Forgot Password?</span>
                    </button>

                    <AnimatePresence>
                      {showForgotHelp && (
                        <motion.div
                          initial={reducedMotion ? false : { opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={reducedMotion ? undefined : { opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="mt-1 rounded-xl border border-blue-200/80 bg-blue-50/90 px-3.5 py-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-slate-300">
                            Self-service resets are disabled for Admins. Contact the{" "}
                            <strong className="font-semibold text-slate-900 dark:text-white">
                              Main Super Admin
                            </strong>{" "}
                            to issue a new temporary password.
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={openContactAdminModal}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 transition hover:text-blue-700 hover:underline dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>Forgot Password? Contact Admin!</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.section>
      </main>

      {/* Contact Super Admin Password Reset Request Modal (Manager/Supervisor & Employee) */}
      <AnimatePresence>
        {contactAdminOpen && selectedPanel !== "admin" && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-admin-reset-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.95, y: 12 }}
              className="relative w-full max-w-md rounded-3xl border border-white/20 bg-white p-6 text-slate-900 shadow-2xl dark:bg-slate-900 dark:text-slate-100"
            >
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <h3 id="contact-admin-reset-title" className="text-lg font-extrabold tracking-tight">
                    Request Password Reset
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Submit a reset request directly to the Main Super Admin ({activeMeta.label}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setContactAdminOpen(false)}
                  aria-label="Close modal"
                  className="rounded-lg px-2 py-1 text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {reqSuccessMsg ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {reqSuccessMsg}
                  </div>
                  <button
                    type="button"
                    onClick={() => setContactAdminOpen(false)}
                    className="h-11 w-full rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 text-sm font-bold text-white shadow cursor-pointer"
                  >
                    Back to Login
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmitResetRequest} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Full Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Ayesha Noor"
                      value={reqFullName}
                      onChange={(e) => setReqFullName(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Work Email or Staff / Employee ID
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="you@company.com or AAA-101"
                      value={reqIdentifier}
                      onChange={(e) => setReqIdentifier(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">
                      Company Name (optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. AAA Company"
                      value={reqCompany}
                      onChange={(e) => setReqCompany(e.target.value)}
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold">Reason / Details</label>
                    <textarea
                      rows={2}
                      placeholder="Briefly describe your request..."
                      value={reqReason}
                      onChange={(e) => setReqReason(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setContactAdminOpen(false)}
                      className="h-11 flex-1 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingResetReq}
                      className="h-11 flex-[2] rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 text-xs font-bold text-white shadow cursor-pointer disabled:opacity-60"
                    >
                      {submittingResetReq ? "Sending..." : "Send Request to Super Admin"}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Curved Bottom Feature Horizon Bar */}
      <footer className="relative z-10 mt-4">
        {/* Subtle glowing arc line */}
        <div
          aria-hidden="true"
          className="pointer-events-none mx-auto h-3 w-[94%] max-w-6xl rounded-t-[100%] border-t-2 border-sky-400/55 shadow-[0_-6px_22px_rgba(56,189,248,0.35)]"
        />
        <div className="border-t border-white/10 bg-[#041026]/85 px-4 py-4 backdrop-blur-xl sm:px-8">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 lg:flex-row">
            <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 lg:w-auto lg:gap-8">
              <div className="flex items-center justify-center gap-2.5 sm:justify-start">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-300">
                  <CalendarCheck2 className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-semibold text-white">Mark Attendance</div>
                  <div className="text-[11px] text-slate-300/80">Easily</div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2.5 sm:justify-start">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-300">
                  <TrendingUp className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-semibold text-white">Track Performance</div>
                  <div className="text-[11px] text-slate-300/80">In Real-Time</div>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2.5 sm:justify-start">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/15 text-sky-300">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div className="text-left">
                  <div className="text-xs font-semibold text-white">Secure &amp; Reliable</div>
                  <div className="text-[11px] text-slate-300/80">Platform</div>
                </div>
              </div>
            </div>

            <div className="text-center font-serif text-sm italic tracking-wide text-sky-100/90 sm:text-base lg:text-right">
              A Smarter Way to Manage Attendance
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function LoginClient({ platformSettings }: { platformSettings: PlatformSettings }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#06142c] text-sm text-white">
          Loading {platformSettings.app_name}...
        </div>
      }
    >
      <LoginForm platformSettings={platformSettings} />
    </Suspense>
  );
}
