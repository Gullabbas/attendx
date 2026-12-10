import type { AttendanceStatus } from "@/types/database";

export interface CheckInStatusInput {
  checkInTime: Date;
  shiftStartTime: Date;
  gracePeriodMinutes: number;
  halfDayThresholdMinutes: number;
}

export interface CheckInStatusResult {
  status: Extract<AttendanceStatus, "present" | "late" | "half_day">;
  lateMinutes: number;
}

export function calculateCheckInStatus({
  checkInTime,
  shiftStartTime,
  gracePeriodMinutes,
  halfDayThresholdMinutes,
}: CheckInStatusInput): CheckInStatusResult {
  const diffMs = checkInTime.getTime() - shiftStartTime.getTime();
  const lateMinutes = Math.max(0, Math.floor(diffMs / 60000));

  if (lateMinutes > halfDayThresholdMinutes) {
    return { status: "half_day", lateMinutes };
  }
  if (lateMinutes > gracePeriodMinutes) {
    return { status: "late", lateMinutes };
  }
  return { status: "present", lateMinutes };
}

export interface CheckOutMetricsInput {
  checkInTime: Date;
  checkOutTime: Date;
  shiftEndTime: Date;
  initialStatus: AttendanceStatus;
  minFullDayHours: number;
  minHalfDayHours: number;
}

export interface CheckOutMetricsResult {
  workedMinutes: number;
  overtimeMinutes: number;
  earlyLeaveMinutes: number;
  status: AttendanceStatus;
}

export function calculateCheckOutMetrics({
  checkInTime,
  checkOutTime,
  shiftEndTime,
  initialStatus,
  minFullDayHours,
  minHalfDayHours,
}: CheckOutMetricsInput): CheckOutMetricsResult {
  const workedMinutes = Math.max(
    0,
    Math.floor((checkOutTime.getTime() - checkInTime.getTime()) / 60000)
  );
  const fullDayTargetMinutes = Math.round(minFullDayHours * 60);
  const halfDayTargetMinutes = Math.round(minHalfDayHours * 60);

  const overtimeMinutes = Math.max(0, workedMinutes - fullDayTargetMinutes);
  const earlyLeaveMinutes = Math.max(
    0,
    Math.floor((shiftEndTime.getTime() - checkOutTime.getTime()) / 60000)
  );

  let status = initialStatus;
  if (workedMinutes < halfDayTargetMinutes) {
    status = "half_day";
  } else if (workedMinutes < fullDayTargetMinutes && status === "present") {
    status = "half_day";
  }

  return {
    workedMinutes,
    overtimeMinutes,
    earlyLeaveMinutes,
    status,
  };
}

export interface EodDecisionInput {
  hasRecord: boolean;
  isHoliday: boolean;
  dayOfWeek: number; // 0 = Sunday ... 6 = Saturday
  weeklyOffDays: number[];
  hasApprovedLeave: boolean;
}

export function determineEodStatus({
  hasRecord,
  isHoliday,
  dayOfWeek,
  weeklyOffDays,
  hasApprovedLeave,
}: EodDecisionInput): AttendanceStatus | null {
  if (hasRecord) return null;
  if (isHoliday) return "holiday";
  if (weeklyOffDays.includes(dayOfWeek)) return "weekly_off";
  if (hasApprovedLeave) return "on_leave";
  return "absent";
}

export function resolveShiftWindow(
  workDateStr: string,
  startTimeStr: string,
  endTimeStr: string,
  isOvernight: boolean,
  timeZoneOffsetHours = 5 // Asia/Karachi UTC+5 default helper for deterministic tests
): { shiftStart: Date; shiftEnd: Date } {
  const [sh, sm] = startTimeStr.split(":").map(Number);
  const [eh, em] = endTimeStr.split(":").map(Number);

  const baseDate = new Date(`${workDateStr}T00:00:00Z`);
  const offsetMs = timeZoneOffsetHours * 3600 * 1000;

  const shiftStart = new Date(baseDate.getTime() + (sh * 60 + sm) * 60000 - offsetMs);
  const overnight = isOvernight || eh * 60 + em < sh * 60 + sm;
  const endDayOffsetMs = overnight ? 24 * 3600 * 1000 : 0;
  const shiftEnd = new Date(
    baseDate.getTime() + endDayOffsetMs + (eh * 60 + em) * 60000 - offsetMs
  );

  return { shiftStart, shiftEnd };
}
