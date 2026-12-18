import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMinutesAsHours(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || Number.isNaN(meters)) return "—";
  if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
  return `${Math.round(meters)} m`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatTimeInZone(isoString: string | null | undefined, timeZone = "Asia/Karachi"): string {
  if (!isoString) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(isoString));
  } catch {
    return new Date(isoString).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }
}

export function formatDateTimeInZone(
  isoString: string | null | undefined,
  timeZone = "Asia/Karachi"
): string {
  if (!isoString) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(isoString));
  } catch {
    return new Date(isoString).toLocaleString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  }
}

export function formatClockTime12h(timeStr: string | null | undefined): string {
  if (!timeStr) return "—";
  const match = timeStr.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return timeStr;
  const rawHour = Number(match[1]);
  const minute = Number(match[2]);
  if (Number.isNaN(rawHour) || Number.isNaN(minute)) return timeStr;
  const period = rawHour >= 12 ? "PM" : "AM";
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  return `${String(hour12).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${period}`;
}

export function formatDateInZone(isoOrDate: string | null | undefined, timeZone = "Asia/Karachi"): string {
  if (!isoOrDate) return "—";
  try {
    const date = isoOrDate.length === 10 ? new Date(`${isoOrDate}T12:00:00Z`) : new Date(isoOrDate);
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date);
  } catch {
    return isoOrDate;
  }
}

export function getDateStringInZone(date: Date = new Date(), timeZone = "Asia/Karachi"): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/**
 * Computes effective worked minutes for an attendance record:
 * - Checked-out records return stored `worked_minutes`.
 * - Active checked-in sessions (`check_in_at` set, `check_out_at` null)
 *   compute live elapsed minutes up to `referenceNowMs`, deducting break only
 *   when total span >= 240 minutes (4h), matching Postgres `mark_attendance`.
 */
export function getEffectiveWorkedMinutes(
  record: {
    check_in_at?: string | null;
    check_out_at?: string | null;
    worked_minutes?: number | null;
    break_minutes?: number | null;
  },
  referenceNowMs: number = Date.now(),
  defaultBreakMinutes = 0
): number {
  if (record.check_out_at || !record.check_in_at) {
    return Math.max(0, Number(record.worked_minutes) || 0);
  }
  const checkInMs = Date.parse(record.check_in_at);
  if (!Number.isFinite(checkInMs)) {
    return Math.max(0, Number(record.worked_minutes) || 0);
  }
  const grossMins = Math.max(0, Math.floor((referenceNowMs - checkInMs) / 60000));
  const breakMins = Math.max(0, Number(record.break_minutes ?? defaultBreakMinutes) || 0);
  const appliedBreak = grossMins >= 240 ? breakMins : 0;
  return Math.max(0, grossMins - appliedBreak);
}
