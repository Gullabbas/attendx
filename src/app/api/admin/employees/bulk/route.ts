import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  assertAdminCompanyScope,
  requireApiEmployeeManager,
  writeAuditLog,
} from "@/lib/auth/session";
import { encryptVaultPassword } from "@/lib/crypto/password-vault";
import { createEmployeeSchema } from "@/lib/validation/schemas";

const bulkSchema = z.object({
  company_id: z.string().uuid(),
  employees: z
    .array(
      createEmployeeSchema.omit({ company_id: true, role: true })
    )
    .min(1)
    .max(200),
});

export async function POST(request: NextRequest) {
  const auth = await requireApiEmployeeManager();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  const parsed = bulkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid CSV payload." },
      { status: 400 }
    );
  }

  const scopeErr = assertAdminCompanyScope(auth.ctx, parsed.data.company_id);
  if (scopeErr) return scopeErr;

  const admin = createAdminClient();
  const results: { email: string; success: boolean; error?: string }[] = [];

  for (const row of parsed.data.employees) {
    const email = row.email.toLowerCase();
    const { data: created, error: authErr } = await admin.auth.admin.createUser({
      email,
      password: row.temporary_password,
      email_confirm: true,
      user_metadata: { full_name: row.full_name },
    });

    if (authErr || !created.user) {
      results.push({ email, success: false, error: authErr?.message || "Auth creation failed" });
      continue;
    }

    const uid = created.user.id;
    const { error: profErr } = await admin.from("profiles").insert({
      id: uid,
      role: "employee",
      company_id: parsed.data.company_id,
      full_name: row.full_name,
      email,
      employee_code: row.employee_code || null,
      status: "active",
      must_change_password: true,
      encrypted_password_vault: encryptVaultPassword(row.temporary_password),
    });

    if (profErr) {
      await admin.auth.admin.deleteUser(uid);
      results.push({ email, success: false, error: profErr.message });
      continue;
    }

    await admin.from("employee_details").insert({
      user_id: uid,
      company_id: parsed.data.company_id,
      department: row.department,
      designation: row.designation,
      phone: row.phone || null,
      joining_date: row.joining_date || new Date().toISOString().slice(0, 10),
    });

    results.push({ email, success: true });
  }

  const importedCount = results.filter((r) => r.success).length;
  await writeAuditLog({
    companyId: parsed.data.company_id,
    actorId: auth.ctx.userId,
    action: "employees_bulk_imported",
    entityType: "profile",
    details: { total: results.length, importedCount },
  });

  return NextResponse.json({ results, importedCount });
}
