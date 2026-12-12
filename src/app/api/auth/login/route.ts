import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import {
  ACCESS_PANEL_META,
  doesRoleMatchAccessPanel,
  getAccessPanelForRole,
  isPortalRole,
} from "@/lib/auth/roles";
import { loginSchema } from "@/lib/validation/schemas";
import type { UserRole } from "@/types/database";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export async function POST(request: NextRequest) {
  try {
    if (!getSupabasePublicConfig().isConfigured) {
      return NextResponse.json(
        {
          error:
            "Supabase is not configured yet on this deployment. Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in Vercel Environment Variables and redeploy.",
        },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials format." },
        { status: 400 }
      );
    }

    const rawIdentifier = parsed.data.email.trim().toLowerCase();
    const password = parsed.data.password;
    const accessPanel = parsed.data.accessPanel;
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";
    const identifier = `${rawIdentifier}|${ip}`;

    let adminClient: ReturnType<typeof createAdminClient> | null = null;
    try {
      adminClient = createAdminClient();
    } catch {
      adminClient = null;
    }

    // 1. Check login rate limit
    if (adminClient) {
      const { data: limitRow } = await adminClient
        .from("login_rate_limits")
        .select("*")
        .eq("identifier", identifier)
        .single();

      if (limitRow?.locked_until && new Date(limitRow.locked_until) > new Date()) {
        const minsLeft = Math.ceil(
          (new Date(limitRow.locked_until).getTime() - Date.now()) / 60000
        );
        return NextResponse.json(
          {
            error: `Too many failed login attempts. Try again in ${minsLeft} minute(s).`,
          },
          { status: 429 }
        );
      }
    }

    // Resolve Staff ID / Username -> email if input does not include '@'
    let emailToSignIn = rawIdentifier;
    if (!rawIdentifier.includes("@")) {
      if (adminClient) {
        const { data: matchedProfile } = await adminClient
          .from("profiles")
          .select("email")
          .ilike("employee_code", rawIdentifier)
          .maybeSingle();

        if (!matchedProfile?.email) {
          return NextResponse.json(
            { error: "Invalid username, staff ID, or password." },
            { status: 401 }
          );
        }
        emailToSignIn = matchedProfile.email.toLowerCase();
      } else {
        return NextResponse.json(
          { error: "Please enter a valid work email address." },
          { status: 400 }
        );
      }
    }

    // 2. Attempt Supabase Auth login
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: emailToSignIn,
      password,
    });

    if (error || !data.user) {
      if (adminClient) {
        const { data: existing } = await adminClient
          .from("login_rate_limits")
          .select("*")
          .eq("identifier", identifier)
          .single();

        const windowExpired =
          existing?.first_attempt_at &&
          Date.now() - new Date(existing.first_attempt_at).getTime() > LOCK_MINUTES * 60 * 1000;

        const nextAttempts = windowExpired ? 1 : (existing?.attempts || 0) + 1;
        const lockedUntil =
          nextAttempts >= MAX_ATTEMPTS
            ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString()
            : null;

        await adminClient.from("login_rate_limits").upsert({
          identifier,
          attempts: nextAttempts,
          first_attempt_at:
            windowExpired || !existing ? new Date().toISOString() : existing.first_attempt_at,
          locked_until: lockedUntil,
          updated_at: new Date().toISOString(),
        });
      }

      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    // 3. Verify active profile
    const { data: profile, error: profileErr } = await supabase
      .from("profiles")
      .select("role, status, must_change_password, full_name")
      .eq("id", data.user.id)
      .single();

    if (profileErr || !profile) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "No AttendX profile is associated with this account." },
        { status: 403 }
      );
    }

    if (profile.status !== "active") {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: `Your account is ${profile.status}. Please contact your administrator.` },
        { status: 403 }
      );
    }

    const userRole = profile.role as UserRole;
    if (accessPanel && !doesRoleMatchAccessPanel(userRole, accessPanel)) {
      await supabase.auth.signOut();
      const expectedPanel = getAccessPanelForRole(userRole);
      return NextResponse.json(
        {
          error: `This account belongs to "${ACCESS_PANEL_META[expectedPanel].label}". Please switch to that access panel above to sign in.`,
        },
        { status: 403 }
      );
    }

    // 4. Reset rate limit & update last_active_at
    if (adminClient) {
      await adminClient.from("login_rate_limits").delete().eq("identifier", identifier);
      await adminClient
        .from("profiles")
        .update({ last_active_at: new Date().toISOString() })
        .eq("id", data.user.id);
    }

    const portalUser = isPortalRole(profile.role as UserRole);
    const redirectTo = profile.must_change_password
      ? "/change-password"
      : portalUser
        ? "/admin"
        : "/employee";

    const response = NextResponse.json({
      success: true,
      role: profile.role,
      mustChangePassword: profile.must_change_password,
      redirectTo,
    });

    response.cookies.set("ax_last_active", String(Date.now()), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: process.env.NODE_ENV === "production",
    });

    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Unable to process login right now." },
      { status: 500 }
    );
  }
}
