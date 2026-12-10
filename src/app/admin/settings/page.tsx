import { requirePageAuth } from "@/lib/auth/session";
import { AdminSettingsClient } from "@/components/admin/AdminSettingsClient";

export default async function AdminSettingsPage() {
  const ctx = await requirePageAuth({ requiredRole: "admin" });
  return <AdminSettingsClient profile={ctx.profile} />;
}
