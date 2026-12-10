export interface SalaryCalculationInput {
  monthlySalary: number;
  workedMinutes: number;
  year: number;
  monthOneIndexed: number; // 1..12
  minFullDayHours: number;
  weeklyOffDays: number[];
  holidayDatesInMonth?: string[]; // YYYY-MM-DD
}

export interface SalaryCalculationResult {
  monthlySalary: number;
  workingDaysInMonth: number;
  expectedMonthlyHours: number;
  hourlyRate: number;
  workedHours: number;
  calculatedSalary: number;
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
 * Automatically divides monthly salary across the company's expected monthly working hours
 * and computes earned salary proportionally from actual worked hours.
 */
export function calculateMonthlySalary({
  monthlySalary,
  workedMinutes,
  year,
  monthOneIndexed,
  minFullDayHours,
  weeklyOffDays,
  holidayDatesInMonth = [],
}: SalaryCalculationInput): SalaryCalculationResult {
  const safeSalary = Math.max(0, Number(monthlySalary) || 0);
  const workingDaysInMonth = countWorkingDaysInMonth(
    year,
    monthOneIndexed,
    weeklyOffDays,
    holidayDatesInMonth
  );
  const expectedMonthlyHours = Number(
    (workingDaysInMonth * Math.max(1, minFullDayHours || 8)).toFixed(2)
  );
  const hourlyRate = expectedMonthlyHours > 0 ? safeSalary / expectedMonthlyHours : 0;
  const workedHours = Math.max(0, workedMinutes) / 60;
  const calculatedSalary = Number((hourlyRate * workedHours).toFixed(2));

  return {
    monthlySalary: Number(safeSalary.toFixed(2)),
    workingDaysInMonth,
    expectedMonthlyHours,
    hourlyRate: Number(hourlyRate.toFixed(2)),
    workedHours: Number(workedHours.toFixed(2)),
    calculatedSalary,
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
