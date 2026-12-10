import { requirePageAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmployeeNotificationsClient } from "@/components/attendance/EmployeeNotificationsClient";
import type { NotificationItem } from "@/types/database";

export default async function EmployeeNotificationsPage() {
  const ctx = await requirePageAuth({ requiredRole: "employee" });
  const supabase = await createClient();

  const { data } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <EmployeeNotificationsClient
      notifications={(data as NotificationItem[]) || []}
      timezone={ctx.company?.timezone || "Asia/Karachi"}
    />
  );
}
