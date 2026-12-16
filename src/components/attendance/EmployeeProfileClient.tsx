"use client";

import React from "react";
import { ShieldCheck, UserCheck } from "lucide-react";
import { GlassCard } from "@/components/ui/primitives";
import type { Company, EmployeeDetails, Profile } from "@/types/database";

export function EmployeeProfileClient({
  profile,
  details,
  company,
}: {
  profile: Profile;
  details: EmployeeDetails | null;
  company: Company | null;
}) {
  return (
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
            <p className="text-xs text-slate-500">Joining Date</p>
            <p className="font-semibold">{details?.joining_date || "—"}</p>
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
  );
}
