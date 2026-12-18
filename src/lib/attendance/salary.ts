import { getEffectiveWorkedMinutes } from "@/lib/utils";
import type { AttendanceRecord, LeaveRequest } from "@/types/database";

export interface LeaveWithPaidFlag extends LeaveRequest {
  is_paid?: boolean;
}

export interface SalaryCalculationInput {
  monthlySalary: number;
  workedMinutes: number;
  year: number;
  monthOneIndexed: number; // 1..12
  minFullDayHours: number;
  weeklyOffDays: number[];
  holidayDatesInMonth?: string[]; // YYYY-MM-DD
  gracePeriodMinutes?: number;
  attendanceRecords?: AttendanceRecord[];
  approvedLeaves?: LeaveWithPaidFlag[];
  referenceNowMs?: number;
  defaultBreakMinutes?: number;
}

export interface DailySalaryRow {
  workDate: string;
  workedHours: number;
  breakHours: number;
  lateHours: number;
  paidLeaveHours: number;
  unpaidLeaveHours: number;
  payableHours: number;
  dailyEarned: number;
  dailyDeduction: number;
}

export interface SalaryCalculationResult {
  monthlySalary: number;
  workingDaysInMonth: number;
  expectedMonthlyHours: number;
  dailyRate: number;
  hourlyRate: number;
  workedHours: number;
  paidLeaveHours: number;
  lateHours: number;
  unpaidLeaveHours: number;
  lateDeduction: number;
  unpaidLeaveDeduction: number;
  calculatedSalary: number;
  dailyBreakdown: DailySalaryRow[];
}

export function countWorkingDaysInMonth(
  year: number,
  monthOneIndexed: number,
  weeklyOffDays: number[],
  holidayDatesInMonth: string[] = []
): number {
  const daysInMonth = new Date(Date.UTC(year, monthOneIndexed, 0)).getUTCDate();
  const holidaySet = new Set(holidayDatesInMonth);
  let count = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(Date.UTC(year, monthOneIndexed - 1, day));
    const dow = date.getUTCDay();
    const iso = `${year}-${String(monthOneIndexed).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    if (!weeklyOffDays.includes(dow) && !holidaySet.has(iso)) {
      count++;
    }
  }
  return Math.max(1, count);
}

/**
 * Automatically divides monthly salary into daily & hourly rates across working hours
 * and computes daily-basis per-hour earned salary minus late hours & unpaid leave deductions.
 */
export function calculateMonthlySalary({
  monthlySalary,
  workedMinutes,
  year,
  monthOneIndexed,
  minFullDayHours,
  weeklyOffDays,
  holidayDatesInMonth = [],
  gracePeriodMinutes = 15,
  attendanceRecords,
  approvedLeaves,
  referenceNowMs,
  defaultBreakMinutes = 0,
}: SalaryCalculationInput): SalaryCalculationResult {
  const safeSalary = Math.max(0, Number(monthlySalary) || 0);
  const dailyExpectedHours = Math.max(1, minFullDayHours || 8);
  const workingDaysInMonth = countWorkingDaysInMonth(
    year,
    monthOneIndexed,
    weeklyOffDays,
    holidayDatesInMonth
  );
  const expectedMonthlyHours = Number((workingDaysInMonth * dailyExpectedHours).toFixed(2));
  const dailyRate = workingDaysInMonth > 0 ? safeSalary / workingDaysInMonth : 0;
  const hourlyRate = expectedMonthlyHours > 0 ? safeSalary / expectedMonthlyHours : 0;

  // Backward-compatible fast path when detailed daily records are not passed
  if (!attendanceRecords) {
    const workedHours = Math.max(0, workedMinutes) / 60;
    const calculatedSalary = Number((hourlyRate * workedHours).toFixed(2));
    return {
      monthlySalary: Number(safeSalary.toFixed(2)),
      workingDaysInMonth,
      expectedMonthlyHours,
      dailyRate: Number(dailyRate.toFixed(2)),
      hourlyRate: Number(hourlyRate.toFixed(2)),
      workedHours: Number(workedHours.toFixed(2)),
      paidLeaveHours: 0,
      lateHours: 0,
      unpaidLeaveHours: 0,
      lateDeduction: 0,
      unpaidLeaveDeduction: 0,
      calculatedSalary,
      dailyBreakdown: [],
    };
  }

  const monthPrefix = `${year}-${String(monthOneIndexed).padStart(2, "0")}`;
  const holidaySet = new Set(holidayDatesInMonth);
  const recordsByDate = new Map<string, AttendanceRecord[]>();

  for (const rec of attendanceRecords) {
    if (!rec.work_date.startsWith(monthPrefix)) continue;
    const list = recordsByDate.get(rec.work_date) || [];
    list.push(rec);
    recordsByDate.set(rec.work_date, list);
  }

  const paidLeaveByDate = new Map<string, number>();
  const unpaidLeaveByDate = new Map<string, number>();

  for (const lv of approvedLeaves || []) {
    if (lv.status !== "approved") continue;
    const isPaidEffective = lv.is_paid !== false && !lv.is_probation_unpaid;
    if (lv.leave_mode === "short_leave") {
      if (!lv.start_date.startsWith(monthPrefix)) continue;
      const hrs = Math.min(dailyExpectedHours, Math.max(0, Number(lv.short_leave_hours) || 1));
      if (isPaidEffective) {
        paidLeaveByDate.set(lv.start_date, (paidLeaveByDate.get(lv.start_date) || 0) + hrs);
      } else {
        unpaidLeaveByDate.set(lv.start_date, (unpaidLeaveByDate.get(lv.start_date) || 0) + hrs);
      }
      continue;
    }

    const start = new Date(`${lv.start_date}T00:00:00Z`);
    const end = new Date(`${lv.end_date}T00:00:00Z`);
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      if (!iso.startsWith(monthPrefix)) continue;
      const dow = d.getUTCDay();
      if (weeklyOffDays.includes(dow) || holidaySet.has(iso)) continue;
      if (isPaidEffective) {
        paidLeaveByDate.set(iso, dailyExpectedHours);
      } else {
        unpaidLeaveByDate.set(iso, dailyExpectedHours);
      }
    }
  }

  const allDates = new Set<string>([
    ...recordsByDate.keys(),
    ...paidLeaveByDate.keys(),
    ...unpaidLeaveByDate.keys(),
  ]);

  let totalWorkedHours = 0;
  let totalPaidLeaveHours = 0;
  let totalLateHours = 0;
  let totalUnpaidLeaveHours = 0;
  let totalPayableHours = 0;
  const dailyBreakdown: DailySalaryRow[] = [];

  for (const workDate of Array.from(allDates).sort()) {
    const dayRecords = recordsByDate.get(workDate) || [];
    const paidHrs = paidLeaveByDate.get(workDate) || 0;
    const unpaidLeaveHrs = unpaidLeaveByDate.get(workDate) || 0;

    let dayWorkedMin = 0;
    let dayBreakMin = 0;
    let dayLateMin = 0;
    let hasAttended = false;
    let isPaidDayStatus = false;

    for (const r of dayRecords) {
      dayWorkedMin += getEffectiveWorkedMinutes(r, referenceNowMs ?? Date.now(), defaultBreakMinutes);
      dayBreakMin += Number(r.break_minutes || 0);
      if (r.status === "late" || r.status === "half_day" || (r.late_minutes || 0) > gracePeriodMinutes) {
        dayLateMin += Number(r.late_minutes || 0);
      }
      if (r.status === "present" || r.status === "late" || r.status === "half_day") {
        hasAttended = true;
      }
      if (r.status === "holiday" || r.status === "weekly_off") {
        isPaidDayStatus = true;
      }
    }

    const workedHrs = dayWorkedMin / 60;
    const breakHrs = dayBreakMin / 60;
    const lateHrs = dayLateMin / 60;

    let effectivePaidHrs = paidHrs;
    if (isPaidDayStatus && effectivePaidHrs === 0 && !hasAttended) {
      effectivePaidHrs = dailyExpectedHours;
    }

    // Daily payable hours: actual worked hours + paid leave credits, while honoring overtime beyond dailyExpectedHours
    // and deducting late hours when late minutes exceed missed work span.
    let payableHrs = 0;
    if (hasAttended) {
      const coveredSpan = workedHrs + effectivePaidHrs + lateHrs + unpaidLeaveHrs;
      const baseDayHours = Math.min(dailyExpectedHours, Math.max(workedHrs, coveredSpan));
      const extraOvertime = Math.max(0, workedHrs - dailyExpectedHours);
      payableHrs = Math.max(0, baseDayHours + extraOvertime - lateHrs - unpaidLeaveHrs);
    } else {
      payableHrs = Math.max(0, effectivePaidHrs - unpaidLeaveHrs);
    }

    const dailyEarned = Number((payableHrs * hourlyRate).toFixed(2));
    const dailyDeduction = Number(((lateHrs + unpaidLeaveHrs) * hourlyRate).toFixed(2));

    totalWorkedHours += workedHrs;
    totalPaidLeaveHours += effectivePaidHrs;
    totalLateHours += lateHrs;
    totalUnpaidLeaveHours += unpaidLeaveHrs;
    totalPayableHours += payableHrs;

    dailyBreakdown.push({
      workDate,
      workedHours: Number(workedHrs.toFixed(2)),
      breakHours: Number(breakHrs.toFixed(2)),
      lateHours: Number(lateHrs.toFixed(2)),
      paidLeaveHours: Number(effectivePaidHrs.toFixed(2)),
      unpaidLeaveHours: Number(unpaidLeaveHrs.toFixed(2)),
      payableHours: Number(payableHrs.toFixed(2)),
      dailyEarned,
      dailyDeduction,
    });
  }

  const lateDeduction = Number((totalLateHours * hourlyRate).toFixed(2));
  const unpaidLeaveDeduction = Number((totalUnpaidLeaveHours * hourlyRate).toFixed(2));
  const calculatedSalary = Number((totalPayableHours * hourlyRate).toFixed(2));

  return {
    monthlySalary: Number(safeSalary.toFixed(2)),
    workingDaysInMonth,
    expectedMonthlyHours,
    dailyRate: Number(dailyRate.toFixed(2)),
    hourlyRate: Number(hourlyRate.toFixed(2)),
    workedHours: Number(totalWorkedHours.toFixed(2)),
    paidLeaveHours: Number(totalPaidLeaveHours.toFixed(2)),
    lateHours: Number(totalLateHours.toFixed(2)),
    unpaidLeaveHours: Number(totalUnpaidLeaveHours.toFixed(2)),
    lateDeduction,
    unpaidLeaveDeduction,
    calculatedSalary,
    dailyBreakdown,
  };
}

export function formatCurrency(amount: number, currency = "PKR"): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${Math.round(amount).toLocaleString()}`;
  }
}
