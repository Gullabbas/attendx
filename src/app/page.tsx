import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { isPortalRole } from "@/lib/auth/roles";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }
  if (ctx.profile.must_change_password) {
    redirect("/change-password");
  }
  redirect(isPortalRole(ctx.profile.role) ? "/admin" : "/employee");
}
