"use client";

import React, { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { AttendanceStatus } from "@/types/database";

export function GlassCard({
  className,
  interactive = false,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        "glass-card rounded-2xl p-4 sm:rounded-3xl sm:p-5",
        interactive && "glass-card-3d",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: ButtonProps) {
  const variants = {
    primary:
      "btn-3d-primary text-white focus-visible:ring-indigo-500",
    secondary:
      "bg-white/85 dark:bg-slate-800/85 text-slate-800 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700/90 shadow-sm hover:bg-white dark:hover:bg-slate-800 hover:-translate-y-0.5 active:translate-y-0",
    ghost:
      "bg-transparent text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60",
    danger:
      "bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-lg shadow-rose-500/25 hover:from-rose-600 hover:to-rose-700 hover:-translate-y-0.5 focus-visible:ring-rose-500",
  };
  const sizes = {
    sm: "min-h-[38px] sm:min-h-[36px] px-3 py-1.5 text-xs rounded-xl",
    md: "min-h-[44px] sm:min-h-[40px] px-4 py-2 text-sm rounded-xl",
    lg: "min-h-[48px] px-6 py-2.5 text-base rounded-2xl",
  };

  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-2 font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer select-none",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-11 sm:h-10 w-full min-w-0 rounded-xl border border-slate-200/90 bg-white/85 px-3.5 text-sm text-slate-900 shadow-inner shadow-slate-900/5 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 dark:border-slate-700/80 dark:bg-slate-900/75 dark:text-slate-100 dark:placeholder:text-slate-500",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-11 sm:h-10 w-full min-w-0 rounded-xl border border-slate-200/90 bg-white/85 px-3 py-0 text-sm leading-normal text-slate-900 shadow-inner shadow-slate-900/5 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 dark:border-slate-700/80 dark:bg-slate-900/75 dark:text-slate-100",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Time12hInput({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (hhmm24: string) => void;
  className?: string;
}) {
  const [rawH = "09", rawM = "00"] = value.split(":");
  const h24 = Number(rawH) || 0;
  const m = String(Number(rawM) || 0).padStart(2, "0");
  const period: "AM" | "PM" = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;

  const emit = (nextH12: number, nextMin: string, nextPeriod: "AM" | "PM") => {
    let next24 = nextH12 % 12;
    if (nextPeriod === "PM") next24 += 12;
    onChange(`${String(next24).padStart(2, "0")}:${nextMin}`);
  };

  return (
    <div className={cn("grid grid-cols-3 gap-1.5", className)}>
      <Select
        aria-label="Hour"
        value={String(h12)}
        onChange={(e) => emit(Number(e.target.value), m, period)}
        className="px-2 text-center"
      >
        {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hr) => (
          <option key={hr} value={String(hr)}>
            {String(hr).padStart(2, "0")}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Minute"
        value={m}
        onChange={(e) => emit(h12, e.target.value, period)}
        className="px-2 text-center"
      >
        {["00", "05", "10", "15", "20", "25", "30", "35", "40", "45", "50", "55"].map((min) => (
          <option key={min} value={min}>
            {min}
          </option>
        ))}
      </Select>
      <Select
        aria-label="AM or PM"
        value={period}
        onChange={(e) => emit(h12, m, e.target.value as "AM" | "PM")}
        className="px-2 text-center font-semibold"
      >
        <option value="AM">AM</option>
        <option value="PM">PM</option>
      </Select>
    </div>
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full min-w-0 rounded-xl border border-slate-200/90 bg-white/85 p-3 text-sm text-slate-900 shadow-inner shadow-slate-900/5 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 dark:border-slate-700/80 dark:bg-slate-900/75 dark:text-slate-100 dark:placeholder:text-slate-500",
        className
      )}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: "success" | "warning" | "danger" | "info" | "neutral" | "violet";
  className?: string;
}) {
  const tones = {
    success: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    warning: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
    danger: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
    info: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
    violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30",
    neutral: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/30",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold shadow-sm",
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: AttendanceStatus }) {
  const map: Record<
    AttendanceStatus,
    { label: string; tone: "success" | "warning" | "danger" | "info" | "neutral" | "violet" }
  > = {
    present: { label: "Present", tone: "success" },
    late: { label: "Late", tone: "warning" },
    half_day: { label: "Half Day", tone: "violet" },
    absent: { label: "Absent", tone: "danger" },
    on_leave: { label: "On Leave", tone: "info" },
    holiday: { label: "Holiday", tone: "neutral" },
    weekly_off: { label: "Weekly Off", tone: "neutral" },
  };
  const cfg = map[status] || { label: status, tone: "neutral" };
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-slate-300/60 dark:bg-slate-700/50",
        className
      )}
    />
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/70 p-6 text-center sm:p-8 dark:border-slate-700/70">
      <div className="brand-gradient mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg shadow-indigo-500/25">
        {icon}
      </div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  description,
  size = "lg",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: "sm" | "md" | "lg" | "xl";
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  const sizeClasses: Record<"sm" | "md" | "lg" | "xl", string> = {
    sm: "max-w-[96vw] sm:max-w-md",
    md: "max-w-[96vw] sm:max-w-xl md:max-w-2xl",
    lg: "max-w-[96vw] sm:max-w-2xl md:max-w-3xl lg:max-w-4xl xl:max-w-5xl",
    xl: "max-w-[96vw] sm:max-w-3xl md:max-w-4xl lg:max-w-5xl xl:max-w-6xl",
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2.5 backdrop-blur-md sm:p-5 lg:p-6"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: "spring", stiffness: 320, damping: 26 }}
            className={cn(
              "glass-card flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-2xl shadow-2xl sm:rounded-3xl",
              sizeClasses[size]
            )}
          >
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-200/60 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-700/60">
              <div className="min-w-0">
                <h2 className="text-base font-bold sm:text-lg">{title}</h2>
                {description && (
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-slate-200/50 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm">
      <p className="text-sm text-slate-600 dark:text-slate-300">{message}</p>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={loading}>
          Cancel
        </Button>
        <Button
          variant={danger ? "danger" : "primary"}
          onClick={onConfirm}
          disabled={loading}
        >
          {loading ? "Please wait..." : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
