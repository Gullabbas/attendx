/**
 * AttendX Seed Script
 * Creates 1 super_admin and 10 sample employees (5 in AAA Company, 5 in BBB Company),
 * plus 10 days of realistic attendance records, suspicious attempt logs, leaves, and notifications.
 *
 * Prerequisites:
 *   1. Run SQL migrations 001 through 004 in Supabase SQL Editor.
 *   2. Ensure .env.local contains NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 *   3. Run: npm run seed
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    const full = path.resolve(process.cwd(), file);
    if (fs.existsSync(full)) {
      const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq === -1) continue;
        const key = trimmed.slice(0, eq).trim();
        const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
        if (!process.env[key]) process.env[key] = val;
      }
    }
  }
}

loadEnv();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const AAA_COMPANY_ID = "11111111-1111-4111-8111-111111111111";
const BBB_COMPANY_ID = "22222222-2222-4222-8222-222222222222";
const AAA_OFFICE_KALMA = "aaaa1111-1111-4111-8111-111111111111";
const AAA_OFFICE_GULBERG = "aaaa2222-2222-4222-8222-222222222222";
const BBB_OFFICE_BLUE = "bbbb1111-1111-4111-8111-111111111111";
const AAA_SHIFT_MORNING = "aaaa9001-1111-4111-8111-111111111111";
const BBB_SHIFT_STANDARD = "bbbb9001-2222-4222-8222-222222222222";

async function upsertAuthUser({ email, password, fullName }) {
  const { data: listData } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  const existing = listData?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (existing) {
    return existing.id;
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw new Error(`Failed creating auth user ${email}: ${error.message}`);
  return data.user.id;
}

function isoDateDaysAgo(daysAgo) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

async function main() {
  console.log("Seeding AttendX users and sample operational data...");

  const adminEmail = process.env.SEED_ADMIN_EMAIL || "admin@attendx.app";
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || "Admin@123456!";

  // 1. Create Super Admin
  const adminId = await upsertAuthUser({
    email: adminEmail,
    password: adminPassword,
    fullName: "System Super Admin",
  });

  await supabase.from("profiles").upsert({
    id: adminId,
    role: "super_admin",
    company_id: null,
    full_name: "System Super Admin",
    email: adminEmail,
    employee_code: "ADMIN-001",
    status: "active",
    must_change_password: false,
  });

  console.log(`Super Admin ready: ${adminEmail} / ${adminPassword}`);

  // 2. Sample Employees (5 for AAA Company, 5 for BBB Company)
  const employees = [
    {
      email: "ali.raza@aaacompany.pk",
      fullName: "Ali Raza",
      code: "AAA-101",
      companyId: AAA_COMPANY_ID,
      officeId: AAA_OFFICE_KALMA,
      shiftId: AAA_SHIFT_MORNING,
      department: "Engineering",
      designation: "Senior Software Engineer",
      phone: "+92-300-4100101",
      mustChange: true,
    },
    {
      email: "sana.tariq@aaacompany.pk",
      fullName: "Sana Tariq",
      code: "AAA-102",
      companyId: AAA_COMPANY_ID,
      officeId: AAA_OFFICE_KALMA,
      shiftId: AAA_SHIFT_MORNING,
      department: "Product",
      designation: "Product Manager",
      phone: "+92-300-4100102",
      mustChange: true,
    },
    {
      email: "usman.ghani@aaacompany.pk",
      fullName: "Usman Ghani",
      code: "AAA-103",
      companyId: AAA_COMPANY_ID,
      officeId: AAA_OFFICE_GULBERG,
      shiftId: AAA_SHIFT_MORNING,
      department: "Operations",
      designation: "Operations Lead",
      phone: "+92-300-4100103",
      mustChange: true,
    },
    {
      email: "hira.malik@aaacompany.pk",
      fullName: "Hira Malik",
      code: "AAA-104",
      companyId: AAA_COMPANY_ID,
      officeId: AAA_OFFICE_KALMA,
      shiftId: AAA_SHIFT_MORNING,
      department: "Design",
      designation: "UI/UX Designer",
      phone: "+92-300-4100104",
      mustChange: true,
    },
    {
      email: "bilal.ahmed@aaacompany.pk",
      fullName: "Bilal Ahmed",
      code: "AAA-105",
      companyId: AAA_COMPANY_ID,
      officeId: AAA_OFFICE_KALMA,
      shiftId: AAA_SHIFT_MORNING,
      department: "Engineering",
      designation: "QA Engineer",
      phone: "+92-300-4100105",
      mustChange: true,
    },
    {
      email: "zainab.khan@bbbcompany.pk",
      fullName: "Zainab Khan",
      code: "BBB-201",
      companyId: BBB_COMPANY_ID,
      officeId: BBB_OFFICE_BLUE,
      shiftId: BBB_SHIFT_STANDARD,
      department: "Finance",
      designation: "Finance Controller",
      phone: "+92-321-5100201",
      mustChange: true,
    },
    {
      email: "hamza.siddiqui@bbbcompany.pk",
      fullName: "Hamza Siddiqui",
      code: "BBB-202",
      companyId: BBB_COMPANY_ID,
      officeId: BBB_OFFICE_BLUE,
      shiftId: BBB_SHIFT_STANDARD,
      department: "Sales",
      designation: "Enterprise Account Executive",
      phone: "+92-321-5100202",
      mustChange: true,
    },
    {
      email: "ayesha.noor@bbbcompany.pk",
      fullName: "Ayesha Noor",
      code: "BBB-203",
      companyId: BBB_COMPANY_ID,
      officeId: BBB_OFFICE_BLUE,
      shiftId: BBB_SHIFT_STANDARD,
      department: "HR",
      designation: "People Operations",
      phone: "+92-321-5100203",
      mustChange: true,
    },
    {
      email: "fahad.iqbal@bbbcompany.pk",
      fullName: "Fahad Iqbal",
      code: "BBB-204",
      companyId: BBB_COMPANY_ID,
      officeId: BBB_OFFICE_BLUE,
      shiftId: BBB_SHIFT_STANDARD,
      department: "Engineering",
      designation: "Backend Engineer",
      phone: "+92-321-5100204",
      mustChange: true,
    },
    {
      email: "mariam.javed@bbbcompany.pk",
      fullName: "Mariam Javed",
      code: "BBB-205",
      companyId: BBB_COMPANY_ID,
      officeId: BBB_OFFICE_BLUE,
      shiftId: BBB_SHIFT_STANDARD,
      department: "Marketing",
      designation: "Growth Specialist",
      phone: "+92-321-5100205",
      mustChange: true,
    },
  ];

  const createdUsers = [];
  for (const emp of employees) {
    const uid = await upsertAuthUser({
      email: emp.email,
      password: "TempPass@123",
      fullName: emp.fullName,
    });

    await supabase.from("profiles").upsert({
      id: uid,
      role: "employee",
      company_id: emp.companyId,
      full_name: emp.fullName,
      email: emp.email,
      employee_code: emp.code,
      status: "active",
      must_change_password: emp.mustChange,
    });

    await supabase.from("employee_details").upsert({
      user_id: uid,
      company_id: emp.companyId,
      department: emp.department,
      designation: emp.designation,
      shift_id: emp.shiftId,
      office_id: emp.officeId,
      phone: emp.phone,
      joining_date: "2026-01-15",
    });

    createdUsers.push({ ...emp, id: uid });
  }

  // 3. Seed 10 days of historical attendance for rich dashboard charts
  const recordsToUpsert = [];
  for (let daysAgo = 10; daysAgo >= 1; daysAgo--) {
    const workDate = isoDateDaysAgo(daysAgo);
    const dow = new Date(`${workDate}T12:00:00Z`).getUTCDay();
    for (let idx = 0; idx < createdUsers.length; idx++) {
      const emp = createdUsers[idx];
      if (dow === 0) {
        recordsToUpsert.push({
          company_id: emp.companyId,
          user_id: emp.id,
          office_id: emp.officeId,
          shift_id: emp.shiftId,
          work_date: workDate,
          session_number: 1,
          status: "weekly_off",
        });
        continue;
      }

      const mod = (idx + daysAgo) % 7;
      let status = "present";
      let lateMinutes = 0;
      let workedMinutes = 520;
      let overtimeMinutes = 40;

      if (mod === 5) {
        status = "late";
        lateMinutes = 28;
        workedMinutes = 490;
        overtimeMinutes = 10;
      } else if (mod === 6) {
        status = "absent";
        workedMinutes = 0;
        overtimeMinutes = 0;
      }

      const checkInAt = status === "absent" ? null : `${workDate}T04:${String(lateMinutes).padStart(2, "0")}:00Z`;
      const checkOutAt = status === "absent" ? null : `${workDate}T13:10:00Z`;

      recordsToUpsert.push({
        company_id: emp.companyId,
        user_id: emp.id,
        office_id: emp.officeId,
        shift_id: emp.shiftId,
        work_date: workDate,
        session_number: 1,
        check_in_at: checkInAt,
        check_out_at: checkOutAt,
        check_in_lat: emp.companyId === AAA_COMPANY_ID ? 31.50435 : 33.71155,
        check_in_lng: emp.companyId === AAA_COMPANY_ID ? 74.33065 : 73.06135,
        check_in_distance_m: 12.4,
        check_in_accuracy_m: 11.2,
        check_out_lat: emp.companyId === AAA_COMPANY_ID ? 31.50435 : 33.71155,
        check_out_lng: emp.companyId === AAA_COMPANY_ID ? 74.33065 : 73.06135,
        check_out_distance_m: 14.1,
        check_out_accuracy_m: 12.0,
        status,
        late_minutes: lateMinutes,
        worked_minutes: workedMinutes,
        overtime_minutes: overtimeMinutes,
      });
    }
  }

  await supabase
    .from("attendance_records")
    .upsert(recordsToUpsert, { onConflict: "user_id,work_date,session_number" });

  // 4. Seed one pending leave & one suspicious attempt for demo visibility
  const { data: leaveTypes } = await supabase
    .from("leave_types")
    .select("id, company_id")
    .eq("code", "ANNUAL");

  if (leaveTypes?.length) {
    const aaaLeaveType = leaveTypes.find((l) => l.company_id === AAA_COMPANY_ID);
    const ali = createdUsers[0];
    if (aaaLeaveType && ali) {
      await supabase.from("leaves").insert({
        company_id: AAA_COMPANY_ID,
        user_id: ali.id,
        leave_type_id: aaaLeaveType.id,
        start_date: isoDateDaysAgo(-3),
        end_date: isoDateDaysAgo(-2),
        days_count: 2,
        reason: "Family out-of-city visit",
        status: "pending",
      });
    }
  }

  const bilal = createdUsers[4];
  if (bilal) {
    await supabase.from("attendance_attempts").insert({
      company_id: AAA_COMPANY_ID,
      user_id: bilal.id,
      office_id: AAA_OFFICE_KALMA,
      punch_type: "check_in",
      lat: 31.5043,
      lng: 74.3306,
      accuracy_m: 0,
      distance_m: 0,
      is_success: false,
      failure_reason: "Mock location detected. Disable mock GPS apps and try again.",
      is_suspicious: true,
      suspicious_flags: ["mock_location_indicator", "identical_zero_accuracy_coords"],
      device_fingerprint: "fp-demo-001",
      device_info: { mock_location: true, platform: "Android" },
    });
  }

  console.log("Seed complete! Sample employee credentials: <any seeded email> / TempPass@123");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
