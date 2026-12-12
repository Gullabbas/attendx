import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { isPortalRole } from "@/lib/auth/roles";
import { getPlatformSettings } from "@/lib/platform/settings";
import { LoginClient } from "@/components/auth/LoginClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getAuthContext();
  if (!ctx) {
    const platformSettings = await getPlatformSettings();
    return <LoginClient platformSettings={platformSettings} />;
  }
  if (ctx.profile.must_change_password) {
    redirect("/change-password");
  }
  redirect(isPortalRole(ctx.profile.role) ? "/admin" : "/employee");
}
