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

  it("marks late when past grace period, and half_day past threshold", () => {
    const shiftStart = new Date("2026-12-10T04:00:00Z");
    const lateCheckIn = new Date("2026-12-10T04:35:00Z");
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
        checkInTime: veryLateCheckIn,
        shiftStartTime: shiftStart,
        gracePeriodMinutes: 15,
        halfDayThresholdMinutes: 120,
      })
    ).toEqual({ status: "half_day", lateMinutes: 150 });
  });

  it("computes worked hours, overtime, early leave, and short-day downgrade", () => {
    const checkIn = new Date("2026-12-10T04:00:00Z");
    const shiftEnd = new Date("2026-12-10T13:00:00Z"); // 9h shift

    const overtimeOut = new Date("2026-12-10T13:30:00Z"); // 570m worked (9.5h)
    expect(
      calculateCheckOutMetrics({
        checkInTime: checkIn,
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

    const shortOut = new Date("2026-12-10T07:00:00Z"); // 180m worked (3h)
    expect(
      calculateCheckOutMetrics({
        checkInTime: checkIn,
        checkOutTime: shortOut,
        shiftEndTime: shiftEnd,
        initialStatus: "present",
        minFullDayHours: 8,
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
