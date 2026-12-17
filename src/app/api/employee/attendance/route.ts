import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireApiAuth } from "@/lib/auth/session";
import { syncAutoCheckouts } from "@/lib/attendance/auto-checkout";
import { markAttendanceSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  await syncAutoCheckouts({
    userId: auth.ctx.userId,
    companyId: auth.ctx.profile.company_id,
  });

  try {
    const body = await request.json();
    const parsed = markAttendanceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid attendance payload." },
        { status: 400 }
      );
    }

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "unknown";

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("mark_attendance", {
      p_punch_type: parsed.data.punch_type,
      p_lat: parsed.data.lat,
      p_lng: parsed.data.lng,
      p_accuracy_m: parsed.data.accuracy_m,
      p_device_fingerprint: parsed.data.device_fingerprint ?? null,
      p_device_info: parsed.data.device_info ?? {},
      p_office_id: parsed.data.office_id ?? null,
      p_ip_address: ip,
    });

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 400 });
    }

    const result = data as { success?: boolean; error?: string };
    if (!result?.success) {
      return NextResponse.json(result, { status: 422 });
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("Mark attendance error:", err);
    return NextResponse.json(
      { success: false, error: "Unable to mark attendance right now." },
      { status: 500 }
    );
  }
}
