"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Compass,
  LogIn,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { Badge, Button, GlassCard, StatusBadge } from "@/components/ui/primitives";
import { DynamicGeofenceMap } from "@/components/map/DynamicMaps";
import { AnimatedCheckmark } from "./AnimatedCheckmark";
import { useToast } from "@/components/providers/ToastProvider";
import { findNearestOffice, validateGpsAccuracy } from "@/lib/attendance/geo";
import { getClientDeviceMetadata } from "@/lib/attendance/device";
import {
  formatClockTime12h,
  formatDistance,
  formatMinutesAsHours,
  formatTimeInZone,
  getEffectiveWorkedMinutes,
} from "@/lib/utils";
import type {
  AttendanceRecord,
  Company,
  CompanyRules,
  Office,
  Shift,
} from "@/types/database";

type GeoUiState =
  | "idle"
  | "locating"
  | "inside"
  | "outside"
  | "permission_denied"
  | "accuracy_low"
  | "error";

export function CheckInDashboardClient({
  company,
  rules,
  offices,
  shift,
  todayRecords,
  breakMinutes = 0,
  serverNowIso,
}: {
  company: Company | null;
  rules: CompanyRules | null;
  offices: Office[];
  shift: Shift | null;
  todayRecords: AttendanceRecord[];
  breakMinutes?: number;
  serverNowIso?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const timezone = company?.timezone || "Asia/Karachi";

  const [serverOffsetMs, setServerOffsetMs] = useState<number>(() => {
    if (!serverNowIso) return 0;
    const parsed = Date.parse(serverNowIso);
    return Number.isFinite(parsed) ? parsed - Date.now() : 0;
  });
  const [now, setNow] = useState<Date>(() => new Date());
  const effectiveNow = useMemo(() => new Date(now.getTime() + serverOffsetMs), [now, serverOffsetMs]);
  const [geoState, setGeoState] = useState<GeoUiState>("idle");
  const [geoMessage, setGeoMessage] = useState<string>("Tap Locate or Check In to verify your GPS zone.");
  const [position, setPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [successPunch, setSuccessPunch] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const openSession = useMemo(
    () => todayRecords.find((r) => r.check_in_at && !r.check_out_at) || null,
    [todayRecords]
  );

  // Trigger live refresh if open session passes shift duty-off time
  useEffect(() => {
    if (!openSession) return;
    const endStr = (shift?.end_time || "18:00").slice(0, 5);
    const id = window.setInterval(() => {
      try {
        const hhmm = new Intl.DateTimeFormat("en-GB", {
          timeZone: timezone,
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(new Date(Date.now() + serverOffsetMs));
        if (hhmm >= endStr) {
          router.refresh();
        }
      } catch {
        // ignore intl fallback
      }
    }, 20000);
    return () => window.clearInterval(id);
  }, [openSession, shift, timezone, router, serverOffsetMs]);

  const latestRecord = todayRecords[0] || null;
  const isCheckedIn = Boolean(openSession);
  const completedToday = Boolean(
    latestRecord && latestRecord.check_in_at && latestRecord.check_out_at && !rules?.allow_multiple_sessions
  );

  const nearest = useMemo(() => {
    if (!position || offices.length === 0) return null;
    return findNearestOffice(position.lat, position.lng, offices);
  }, [position, offices]);

  const effectiveRadius = nearest?.office.radius_m ?? rules?.allowed_radius_m ?? 50;
  const maxAccuracy = rules?.max_gps_accuracy_m ?? 30;
  const insideZone = Boolean(nearest && nearest.distanceMeters <= effectiveRadius);

  const workedTodayMinutes = useMemo(() => {
    let total = 0;
    const refMs = effectiveNow.getTime();
    for (const r of todayRecords) {
      total += getEffectiveWorkedMinutes(r, refMs, breakMinutes);
    }
    return total;
  }, [todayRecords, effectiveNow, breakMinutes]);

  const evaluatePosition = useCallback(
    (coords: { lat: number; lng: number; accuracy: number }) => {
      setPosition(coords);
      const accCheck = validateGpsAccuracy(coords.accuracy, maxAccuracy);
      if (!accCheck.valid) {
        setGeoState("accuracy_low");
        setGeoMessage(accCheck.reason || "GPS accuracy is too low.");
        return;
      }
      const near = findNearestOffice(coords.lat, coords.lng, offices);
      if (!near) {
        setGeoState("error");
        setGeoMessage("No active office geofence configured for your company.");
        return;
      }
      const radius = near.office.radius_m ?? rules?.allowed_radius_m ?? 50;
      if (near.distanceMeters <= radius) {
        setGeoState("inside");
        setGeoMessage(
          `Inside ${near.office.name} geofence (${Math.round(near.distanceMeters)} m / ${radius} m allowed).`
        );
      } else {
        setGeoState("outside");
        setGeoMessage(
          `You are ${Math.round(near.distanceMeters)} m away from ${near.office.name} (limit ${radius} m).`
        );
      }
    },
    [maxAccuracy, offices, rules?.allowed_radius_m]
  );

  const requestGps = useCallback((): Promise<{ lat: number; lng: number; accuracy: number }> => {
    return new Promise((resolve, reject) => {
      if (!("geolocation" in navigator)) {
        setGeoState("error");
        setGeoMessage("Geolocation is not supported by this browser.");
        reject(new Error("Geolocation not supported."));
        return;
      }

      setGeoState("locating");
      setGeoMessage("Acquiring high-accuracy GPS signal...");

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
          };
          evaluatePosition(coords);
          resolve(coords);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setGeoState("permission_denied");
            setGeoMessage("Location permission denied. Enable GPS permission to mark attendance.");
          } else if (err.code === err.TIMEOUT) {
            setGeoState("error");
            setGeoMessage("GPS signal timed out. Move near a window or outdoors and retry.");
          } else {
            setGeoState("error");
            setGeoMessage("Location unavailable. Ensure device GPS is turned on.");
          }
          reject(new Error(err.message));
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  }, [evaluatePosition]);

  useEffect(() => {
    requestGps().catch(() => null);
  }, [requestGps]);

  const handlePunch = async () => {
    if (submitting) return;
    if (!navigator.onLine) {
      toast({
        title: "No internet connection",
        description: "Connect to the internet to verify attendance on the server.",
        type: "error",
      });
      return;
    }

    setLastError(null);
    setSuccessPunch(null);
    setSubmitting(true);

    try {
      const coords = await requestGps();
      const device = getClientDeviceMetadata();
      const punchType = isCheckedIn ? "check_out" : "check_in";

      const res = await fetch("/api/employee/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          punch_type: punchType,
          lat: coords.lat,
          lng: coords.lng,
          accuracy_m: coords.accuracy,
          office_id: nearest?.office.id ?? null,
          device_fingerprint: device.fingerprint,
          device_info: device,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        const msg = data.error || "Attendance punch rejected by server.";
        setLastError(msg);
        toast({ title: "Punch Rejected", description: msg, type: "error" });
        return;
      }

      if (data.timestamp) {
        const srvMs = Date.parse(data.timestamp);
        if (Number.isFinite(srvMs)) setServerOffsetMs(srvMs - Date.now());
      }
      setSuccessPunch(
        punchType === "check_in"
          ? `Checked in at ${data.office_name} (${data.status.replace("_", " ")})`
          : `Checked out (${formatMinutesAsHours(data.worked_minutes || 0)} worked)`
      );
      toast({
        title: punchType === "check_in" ? "Check-in confirmed" : "Check-out confirmed",
        description: `Verified ${Math.round(data.distance_m)} m from ${data.office_name}.`,
        type: "success",
      });
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not acquire GPS location.";
      setLastError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const liveClockStr = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }).format(effectiveNow);
    } catch {
      return effectiveNow.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });
    }
  }, [effectiveNow, timezone]);

  const liveDateStr = useMemo(() => {
    try {
      return new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(effectiveNow);
    } catch {
      return effectiveNow.toDateString();
    }
  }, [effectiveNow, timezone]);

  return (
    <div className="space-y-6">
      <div className="grid gap-5 lg:grid-cols-12 lg:gap-6">
        {/* Main 3D Punch Card */}
        <GlassCard interactive className="relative overflow-hidden lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold uppercase tracking-wider text-indigo-500">
                {company?.name || "AttendX"}
              </p>
              <h1
                suppressHydrationWarning
                className="mt-1 font-mono text-2xl font-extrabold tracking-tight sm:text-4xl"
              >
                {liveClockStr}
              </h1>
              <p suppressHydrationWarning className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {liveDateStr}
              </p>
            </div>
            {latestRecord ? (
              <StatusBadge status={latestRecord.status} />
            ) : (
              <Badge tone="neutral">Not Checked In</Badge>
            )}
          </div>

          {/* 3D Tactile Radar Dome Button */}
          <div className="my-7 flex flex-col items-center justify-center">
            {successPunch ? (
              <AnimatedCheckmark label={successPunch} />
            ) : (
              <div className="relative flex items-center justify-center">
                {!completedToday && (
                  <>
                    <motion.span
                      animate={{ scale: [1, 1.32, 1], opacity: [0.42, 0, 0.42] }}
                      transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
                      className={`pointer-events-none absolute -inset-3 rounded-full border-2 ${
                        isCheckedIn ? "border-amber-400/50" : "border-indigo-400/50"
                      }`}
                    />
                    <motion.span
                      animate={{ scale: [1, 1.18, 1], opacity: [0.5, 0.08, 0.5] }}
                      transition={{ duration: 2.2, delay: 0.4, repeat: Infinity, ease: "easeInOut" }}
                      className={`pointer-events-none absolute inset-0 rounded-full ${
                        isCheckedIn ? "bg-amber-500/35" : "bg-indigo-500/35"
                      }`}
                    />
                  </>
                )}
                <motion.button
                  type="button"
                  disabled={submitting || completedToday}
                  onClick={handlePunch}
                  whileHover={submitting || completedToday ? undefined : { scale: 1.04, y: -3 }}
                  whileTap={submitting || completedToday ? undefined : { scale: 0.95, y: 2 }}
                  transition={{ type: "spring", stiffness: 320, damping: 20 }}
                  aria-label={isCheckedIn ? "Check Out" : "Check In"}
                  className={`relative flex h-36 w-36 flex-col items-center justify-center gap-1.5 rounded-full text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-50 sm:h-42 sm:w-42 cursor-pointer ${
                    isCheckedIn ? "dome-3d-checkout" : "dome-3d-checkin"
                  }`}
                >
                  {isCheckedIn ? <LogOut className="h-8 w-8 sm:h-9 sm:w-9" /> : <LogIn className="h-8 w-8 sm:h-9 sm:w-9" />}
                  <span className="text-base font-extrabold tracking-tight sm:text-lg">
                    {submitting
                      ? "Verifying..."
                      : completedToday
                        ? "Completed"
                        : isCheckedIn
                          ? "Check Out"
                          : "Check In"}
                  </span>
                  <span className="text-[11px] font-medium text-white/90">
                    {nearest ? `${Math.round(nearest.distanceMeters)} m away` : "GPS verified"}
                  </span>
                </motion.button>
              </div>
            )}
          </div>

          {/* Live GPS Status Pill */}
          <div
            className={`rounded-2xl border p-3.5 text-xs ${
              geoState === "inside"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : geoState === "outside" || geoState === "accuracy_low"
                  ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : geoState === "permission_denied" || geoState === "error"
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : "border-slate-300/60 bg-slate-500/10 text-slate-600 dark:text-slate-300"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                {geoState === "inside" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : geoState === "permission_denied" || geoState === "error" ? (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <Compass className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <div>
                  <p className="font-semibold">{geoMessage}</p>
                  {position && (
                    <p className="mt-0.5 opacity-80">
                      GPS accuracy: ±{Math.round(position.accuracy)} m (max allowed: {maxAccuracy} m)
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => requestGps().catch(() => null)}
                aria-label="Refresh GPS location"
                className="rounded-lg p-1.5 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${geoState === "locating" ? "animate-spin" : ""}`} />
              </button>
            </div>

            {geoState === "permission_denied" && (
              <div className="mt-2.5 space-y-1 border-t border-rose-500/20 pt-2 text-[11px]">
                <p className="font-bold">How to enable location:</p>
                <p>• Android Chrome: Tap the lock icon in the address bar → Permissions → Location → Allow.</p>
                <p>• iPhone Safari: Settings → Privacy & Security → Location Services → Safari Websites → While Using.</p>
              </div>
            )}
          </div>

          {lastError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{lastError}</span>
            </div>
          )}

          {/* Today Summary Stats */}
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-slate-200/60 pt-4 dark:border-slate-800">
            <div className="min-w-0 rounded-xl bg-white/55 p-2 shadow-inner dark:bg-slate-900/55 sm:p-2.5">
              <p className="truncate text-[10px] uppercase text-slate-500">Check In</p>
              <p className="mt-0.5 truncate text-xs font-bold sm:text-sm">
                {formatTimeInZone(latestRecord?.check_in_at, timezone)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl bg-white/55 p-2 shadow-inner dark:bg-slate-900/55 sm:p-2.5">
              <p className="truncate text-[10px] uppercase text-slate-500">
                {latestRecord?.auto_checked_out ? "Auto Check Out" : "Check Out"}
              </p>
              <p className="mt-0.5 truncate text-xs font-bold sm:text-sm">
                {formatTimeInZone(latestRecord?.check_out_at, timezone)}
              </p>
            </div>
            <div className="min-w-0 rounded-xl bg-white/55 p-2 shadow-inner dark:bg-slate-900/55 sm:p-2.5">
              <p className="truncate text-[10px] uppercase text-slate-500">Worked</p>
              <p className="mt-0.5 truncate text-xs font-bold sm:text-sm">
                {formatMinutesAsHours(workedTodayMinutes)}
              </p>
            </div>
          </div>
        </GlassCard>

        {/* Live Map & Shift Info */}
        <div className="space-y-5 lg:col-span-7">
          <GlassCard interactive>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-indigo-500" />
                <h2 className="text-sm font-bold">Live Office Geofence Map</h2>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => requestGps().catch(() => null)}
              >
                <Navigation className="h-3.5 w-3.5" />
                Locate Me
              </Button>
            </div>

            <DynamicGeofenceMap
              offices={offices}
              userPosition={position}
              insideZone={insideZone}
            />

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200/70 bg-white/50 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <Clock className="h-3.5 w-3.5 text-indigo-500" />
                  Assigned Shift
                </div>
                <p className="mt-1 text-sm font-bold">{shift?.name || "Standard Shift"}</p>
                <p className="text-xs text-slate-500">
                  {shift
                    ? `${formatClockTime12h(shift.start_time)} – ${formatClockTime12h(shift.end_time)}`
                    : "09:00 AM – 06:00 PM"}{" "}
                  ·{" "}
                  {breakMinutes > 0
                    ? `${Math.round((breakMinutes / 60) * 10) / 10}h Break`
                    : "No Break (8h)"}
                </p>
                <p className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  Auto check-out at {formatClockTime12h(shift?.end_time || "18:00")}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200/70 bg-white/50 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                  <MapPin className="h-3.5 w-3.5 text-cyan-500" />
                  Nearest Office Zone
                </div>
                <p className="mt-1 text-sm font-bold">
                  {nearest?.office.name || offices[0]?.name || "No office configured"}
                </p>
                <p className="text-xs text-slate-500">
                  Radius: {effectiveRadius} m · Distance: {formatDistance(nearest?.distanceMeters)}
                </p>
              </div>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
