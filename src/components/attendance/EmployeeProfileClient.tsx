"use client";

import React from "react";
import { Gift, ShieldCheck, UserCheck } from "lucide-react";
import { Badge, GlassCard } from "@/components/ui/primitives";
import { evaluateEmployeeBenefit, isEmployeeInProbation } from "@/lib/attendance/benefits";
import type { Company, EmployeeBenefit, EmployeeDetails, Profile } from "@/types/database";

export function EmployeeProfileClient({
  profile,
  details,
  company,
  benefits = [],
}: {
  profile: Profile;
  details: EmployeeDetails | null;
  company: Company | null;
  benefits?: EmployeeBenefit[];
}) {
  const probation = isEmployeeInProbation(
    details?.joining_date,
    details?.probation_months ?? 3
  );
  const evaluatedBenefits = benefits.map((b) =>
    evaluateEmployeeBenefit(b, details?.joining_date)
  );
  const breakMins = details?.break_minutes ?? 0;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-indigo-500" />
            <h1 className="text-lg font-bold">Employee Profile</h1>
          </div>
          <div className="grid gap-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-slate-500">Full Name</p>
              <p className="font-semibold">{profile.full_name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Email</p>
              <p className="font-semibold">{profile.email}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Employee ID</p>
              <p className="font-semibold">{profile.employee_code || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Company</p>
              <p className="font-semibold">{company?.name || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Department</p>
              <p className="font-semibold">{details?.department || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Designation</p>
              <p className="font-semibold">{details?.designation || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Phone</p>
              <p className="font-semibold">{details?.phone || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Joining Date &amp; Probation</p>
              <p className="font-semibold">
                {details?.joining_date || "—"}{" "}
                <span className="text-xs font-normal text-slate-500">
                  ({probation.inProbation ? `${probation.daysRemaining}d probation left` : "Confirmed"})
                </span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Timetable Break Option</p>
              <p className="font-semibold">
                {breakMins > 0 ? `${breakMins} mins break (9h duty)` : "No Break (8h working)"}
              </p>
            </div>
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-5">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-500" />
            <h2 className="text-lg font-bold">Password &amp; Account Security</h2>
          </div>
          <div className="space-y-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-white">
              Managed by Super Admin &amp; Company Admin
            </p>
            <p>
              Self-service password resets are disabled for employee accounts to prevent unauthorized
              credential takeovers.
            </p>
            <p>
              If you need a new password, contact the{" "}
              <strong className="text-slate-900 dark:text-white">Main Super Admin</strong> or use{" "}
              <strong className="text-slate-900 dark:text-white">
                &ldquo;Forgot Password? Contact Admin!&rdquo;
              </strong>{" "}
              on the Employee login screen.
            </p>
          </div>
        </GlassCard>
      </div>

      {/* Benefits & Probation Allocation Card (visible from Day 1) */}
      <GlassCard>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-emerald-500" />
            <div>
              <h2 className="text-lg font-bold">My Benefits &amp; Allowances</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All company benefits assigned to you are visible from Day 1 and unlock automatically
                after their probation / allocation period.
              </p>
            </div>
          </div>
          <Badge tone={probation.inProbation ? "warning" : "success"}>
            {probation.inProbation
              ? `Probation · Ends ${probation.completionDate}`
              : "Probation Completed"}
          </Badge>
        </div>

        {evaluatedBenefits.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            No company benefits have been configured for your profile yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {evaluatedBenefits.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl border border-slate-200/70 bg-white/55 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/55"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold">{b.name}</p>
                    <p className="mt-0.5 text-base font-extrabold text-indigo-600 dark:text-indigo-400">
                      {b.amount} {b.unit}
                    </p>
                  </div>
                  <Badge tone={b.isAllocated ? "success" : "warning"}>
                    {b.isAllocated ? "Allocated" : "Probation"}
                  </Badge>
                </div>
                <p className="mt-2 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  {b.statusLabel}
                </p>
                {b.notes && <p className="mt-1 text-[11px] text-slate-400">{b.notes}</p>}
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
