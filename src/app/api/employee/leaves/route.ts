import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireApiAuth } from "@/lib/auth/session";
import { leaveRequestSchema } from "@/lib/validation/schemas";

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  if (!auth.ctx.profile.company_id) {
    return NextResponse.json({ error: "No company assigned." }, { status: 400 });
  }

  const body = await request.json();
  const parsed = leaveRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid leave request." },
      { status: 400 }
    );
  }

  const start = new Date(`${parsed.data.start_date}T00:00:00Z`);
  const end = new Date(`${parsed.data.end_date}T00:00:00Z`);
  if (end < start) {
    return NextResponse.json(
      { error: "End date must be on or after start date." },
      { status: 400 }
    );
  }

  const daysCount = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leaves")
    .insert({
      company_id: auth.ctx.profile.company_id,
      user_id: auth.ctx.userId,
      leave_type_id: parsed.data.leave_type_id,
      start_date: parsed.data.start_date,
      end_date: parsed.data.end_date,
      days_count: daysCount,
      reason: parsed.data.reason,
      status: "pending",
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ leave: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.errorResponse) return auth.errorResponse;

  const body = await request.json();
  if (!body?.id || typeof body.id !== "string") {
    return NextResponse.json({ error: "Leave id is required." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leaves")
    .update({ status: "cancelled" })
    .eq("id", body.id)
    .eq("user_id", auth.ctx.userId)
    .eq("status", "pending")
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ leave: data });
}
