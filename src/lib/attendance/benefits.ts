import type { EmployeeBenefit } from "@/types/database";

export interface EvaluatedBenefit extends EmployeeBenefit {
  isAllocated: boolean;
  unlockDate: string;
  daysRemaining: number;
  statusLabel: string;
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const safeDate = isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)
    ? isoDate
    : new Date().toISOString().slice(0, 10);
  const [y, m, d] = safeDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + Math.max(0, months), d));
  return dt.toISOString().slice(0, 10);
}

export function isEmployeeInProbation(
  joiningDate: string | null | undefined,
  probationMonths = 3,
  referenceDate: string | Date = new Date()
): { inProbation: boolean; completionDate: string; daysRemaining: number } {
  const safeJoining =
    joiningDate && /^\d{4}-\d{2}-\d{2}$/.test(joiningDate)
      ? joiningDate
      : new Date().toISOString().slice(0, 10);
  const completionDate = addMonthsToIsoDate(safeJoining, Math.max(0, probationMonths));
  const refIso =
    typeof referenceDate === "string"
      ? referenceDate.slice(0, 10)
      : referenceDate.toISOString().slice(0, 10);

  if (probationMonths <= 0 || refIso >= completionDate) {
    return { inProbation: false, completionDate, daysRemaining: 0 };
  }

  const refMs = new Date(`${refIso}T00:00:00Z`).getTime();
  const compMs = new Date(`${completionDate}T00:00:00Z`).getTime();
  const daysRemaining = Math.max(1, Math.ceil((compMs - refMs) / 86400000));
  return { inProbation: true, completionDate, daysRemaining };
}

export function evaluateEmployeeBenefit(
  benefit: EmployeeBenefit,
  joiningDate: string | null | undefined,
  referenceDate: string | Date = new Date()
): EvaluatedBenefit {
  const unlockDate = addMonthsToIsoDate(
    joiningDate || new Date().toISOString().slice(0, 10),
    benefit.allocation_after_months
  );
  const refIso =
    typeof referenceDate === "string"
      ? referenceDate.slice(0, 10)
      : referenceDate.toISOString().slice(0, 10);

  const isAllocated = benefit.allocation_after_months <= 0 || refIso >= unlockDate;
  if (isAllocated) {
    return {
      ...benefit,
      isAllocated: true,
      unlockDate,
      daysRemaining: 0,
      statusLabel:
        benefit.allocation_after_months === 0
          ? "Active from Day 1"
          : `Allocated (after ${benefit.allocation_after_months} mo)`,
    };
  }

  const refMs = new Date(`${refIso}T00:00:00Z`).getTime();
  const unlockMs = new Date(`${unlockDate}T00:00:00Z`).getTime();
  const daysRemaining = Math.max(1, Math.ceil((unlockMs - refMs) / 86400000));
  return {
    ...benefit,
    isAllocated: false,
    unlockDate,
    daysRemaining,
    statusLabel: `Unlocks ${unlockDate} (${daysRemaining}d left)`,
  };
}
