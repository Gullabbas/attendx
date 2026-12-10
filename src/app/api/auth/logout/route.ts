import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore sign-out errors if session already cleared
  }

  const response = NextResponse.json({ success: true });
  response.cookies.delete("ax_last_active");
  return response;
}
