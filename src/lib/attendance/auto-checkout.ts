import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Triggers server-side Postgres auto-checkout for any open shifts whose
 * duty-off time (adjusted for approved short leaves) has passed.
 */
export async function syncAutoCheckouts(options?: {
  userId?: string | null;
  companyId?: string | null;
}): Promise<number> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("process_auto_checkouts", {
      p_target_user_id: options?.userId ?? null,
      p_target_company_id: options?.companyId ?? null,
    });
    if (error) return 0;
    return Number((data as { auto_checked_out?: number } | null)?.auto_checked_out || 0);
  } catch {
    return 0;
  }
}
