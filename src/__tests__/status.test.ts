import { describe, expect, it } from "vitest";
import {
  calculateCheckInStatus,
  calculateCheckOutMetrics,
  determineEodStatus,
  resolveShiftWindow,
} from "@/lib/attendance/status";

describe("Attendance Status & Shift Calculations", () => {
  it("marks present when on time or within 15m grace period", () => {
    const shiftStart = new Date("2026-12-10T04:00:00Z"); // 09:00 PKT
    const onTime = new Date("2026-12-10T03:55:00Z");
    const withinGrace = new Date("2026-12-10T04:12:00Z");

    expect(
      calculateCheckInStatus({
        checkInTime: onTime,
        shiftStartTime: shiftStart,
        gracePeriodMinutes: 15,
        halfDayThresholdMinutes: 120,
      })
    ).toEqual({ status: "present", lateMinutes: 0 });

    expect(
      calculateCheckInStatus({
        checkInTime: withinGrace,
        shiftStartTime: shiftStart,
        gracePeriodMinutes: 15,
        halfDayThresholdMinutes: 120,
      })
    ).toEqual({ status: "present", lateMinutes: 12 });
  });

  it("marks late when past grace period, and half_day at or past threshold", () => {
    const shiftStart = new Date("2026-12-10T04:00:00Z");
    const lateCheckIn = new Date("2026-12-10T04:35:00Z");
    const exactThresholdCheckIn = new Date("2026-12-10T06:00:00Z"); // exactly 120m late
    const veryLateCheckIn = new Date("2026-12-10T06:30:00Z");

    expect(
      calculateCheckInStatus({
        checkInTime: lateCheckIn,
        shiftStartTime: shiftStart,
        gracePeriodMinutes: 15,
        halfDayThresholdMinutes: 120,
      })
    ).toEqual({ status: "late", lateMinutes: 35 });

    expect(
      calculateCheckInStatus({
        checkInTime: exactThresholdCheckIn,
        shiftStartTime: shiftStart,
        gracePeriodMinutes: 15,
        halfDayThresholdMinutes: 120,
      })
    ).toEqual({ status: "half_day", lateMinutes: 120 });

    expect(
      calculateCheckInStatus({
        checkInTime: veryLateCheckIn,
        shiftStartTime: shiftStart,
        gracePeriodMinutes: 15,
        halfDayThresholdMinutes: 120,
      })
    ).toEqual({ status: "half_day", lateMinutes: 150 });
  });

  it("keeps present status when arriving within grace period and finishing shift, and downgrades only under min half-day hours", () => {
    const checkIn = new Date("2026-12-10T06:14:00Z"); // 11:14 AM PKT (within 15m grace of 11:00 AM)
    const shiftEnd = new Date("2026-12-10T15:00:00Z"); // 08:00 PM PKT (9h shift)

    // Checked out at 08:00 PM -> 8h 46m worked even with minFullDayHours=9 stays present
    expect(
      calculateCheckOutMetrics({
        checkInTime: checkIn,
        checkOutTime: shiftEnd,
        shiftEndTime: shiftEnd,
        initialStatus: "present",
        minFullDayHours: 9,
        minHalfDayHours: 4,
      })
    ).toEqual({
      workedMinutes: 526,
      overtimeMinutes: 0,
      earlyLeaveMinutes: 0,
      status: "present",
    });

    const overtimeOut = new Date("2026-12-10T15:30:00Z"); // 556m worked
    expect(
      calculateCheckOutMetrics({
        checkInTime: new Date("2026-12-10T06:00:00Z"),
        checkOutTime: overtimeOut,
        shiftEndTime: shiftEnd,
        initialStatus: "present",
        minFullDayHours: 8,
        minHalfDayHours: 4,
      })
    ).toEqual({
      workedMinutes: 570,
      overtimeMinutes: 90,
      earlyLeaveMinutes: 0,
      status: "present",
    });

    const shortOut = new Date("2026-12-10T09:00:00Z"); // 166m worked (< 4h)
    expect(
      calculateCheckOutMetrics({
        checkInTime: checkIn,
        checkOutTime: shortOut,
        shiftEndTime: shiftEnd,
        initialStatus: "present",
        minFullDayHours: 9,
        minHalfDayHours: 4,
      }).status
    ).toBe("half_day");
  });

  it("resolves overnight/midnight shift windows accurately", () => {
    const { shiftStart, shiftEnd } = resolveShiftWindow("2026-12-10", "22:00:00", "06:00:00", true, 5);
    expect((shiftEnd.getTime() - shiftStart.getTime()) / 3600000).toBe(8);
  });

  it("computes EOD priority: holiday > weekly_off > on_leave > absent", () => {
    expect(
      determineEodStatus({
        hasRecord: false,
        isHoliday: true,
        dayOfWeek: 1,
        weeklyOffDays: [0],
        hasApprovedLeave: true,
      })
    ).toBe("holiday");

    expect(
      determineEodStatus({
        hasRecord: false,
        isHoliday: false,
        dayOfWeek: 0,
        weeklyOffDays: [0],
        hasApprovedLeave: false,
      })
    ).toBe("weekly_off");

    expect(
      determineEodStatus({
        hasRecord: false,
        isHoliday: false,
        dayOfWeek: 2,
        weeklyOffDays: [0],
        hasApprovedLeave: true,
      })
    ).toBe("on_leave");

    expect(
      determineEodStatus({
        hasRecord: false,
        isHoliday: false,
        dayOfWeek: 2,
        weeklyOffDays: [0],
        hasApprovedLeave: false,
      })
    ).toBe("absent");
  });
});
