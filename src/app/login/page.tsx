import { getPlatformSettings } from "@/lib/platform/settings";
import { LoginClient } from "@/components/auth/LoginClient";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const platformSettings = await getPlatformSettings();
  return <LoginClient platformSettings={platformSettings} />;
}
