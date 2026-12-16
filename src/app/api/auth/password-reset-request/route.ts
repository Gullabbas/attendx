import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { passwordResetRequestSchema } from "@/lib/validation/schemas";

const MAX_REQUESTS = 5;
const WINDOW_MINUTES = 15;

export async function POST(request: NextRequest) {
  try {
    if (!getSupabasePublicConfig().isConfigured) {
      return NextResponse.json(
        { error: "Service unavailable: Supabase is not configured." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = passwordResetRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid reset request." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const rateKey = `pwreset|${ip}`;

    const { data: limitRow } = await admin
      .from("login_rate_limits")
      .select("*")
      .eq("identifier", rateKey)
      .single();

    if (limitRow?.locked_until && new Date(limitRow.locked_until) > new Date()) {
      const minsLeft = Math.ceil(
        (new Date(limitRow.locked_until).getTime() - Date.now()) / 60000
      );
      return NextResponse.json(
        { error: `Too many requests submitted. Please try again in ${minsLeft} minute(s).` },
        { status: 429 }
      );
    }

    const windowExpired =
      limitRow?.first_attempt_at &&
      Date.now() - new Date(limitRow.first_attempt_at).getTime() > WINDOW_MINUTES * 60 * 1000;
    const nextAttempts = windowExpired ? 1 : (limitRow?.attempts || 0) + 1;
    const lockedUntil =
      nextAttempts >= MAX_REQUESTS
        ? new Date(Date.now() + WINDOW_MINUTES * 60 * 1000).toISOString()
        : null;

    await admin.from("login_rate_limits").upsert({
      identifier: rateKey,
      attempts: nextAttempts,
      first_attempt_at:
        windowExpired || !limitRow ? new Date().toISOString() : limitRow.first_attempt_at,
      locked_until: lockedUntil,
      updated_at: new Date().toISOString(),
    });

    const input = parsed.data;
    const normalizedId = input.identifier.trim().toLowerCase();

    let matchedUserId: string | null = null;
    if (normalizedId.includes("@")) {
      const { data: byEmail } = await admin
        .from("profiles")
        .select("id")
        .ilike("email", normalizedId)
        .maybeSingle();
      matchedUserId = byEmail?.id || null;
    } else {
      const { data: byCode } = await admin
        .from("profiles")
        .select("id")
        .ilike("employee_code", normalizedId)
        .maybeSingle();
      matchedUserId = byCode?.id || null;
    }

    const { error: insertErr } = await admin.from("password_reset_requests").insert({
      full_name: input.full_name,
      identifier: input.identifier,
      role_panel: input.role_panel,
      company_name: input.company_name || null,
      reason: input.reason || null,
      matched_user_id: matchedUserId,
      status: "pending",
    });

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      message: "Your password reset request has been sent to the Main Super Admin.",
    });
  } catch (err) {
    console.error("Password reset request error:", err);
    return NextResponse.json(
      { error: "Unable to submit password reset request right now." },
      { status: 500 }
    );
  }
}
