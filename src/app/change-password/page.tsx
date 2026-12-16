import { redirect } from "next/navigation";
import { requirePageAuth } from "@/lib/auth/session";
import { isPortalRole } from "@/lib/auth/roles";
import { FirstLoginPasswordModal } from "@/components/auth/FirstLoginPasswordModal";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const ctx = await requirePageAuth({ allowPasswordChangePending: true });
  const destination = isPortalRole(ctx.profile.role) ? "/admin" : "/employee";

  if (!ctx.profile.must_change_password) {
    redirect(destination);
  }

  return (
    <FirstLoginPasswordModal
      userEmail={ctx.profile.email}
      onSuccessRedirect={destination}
    />
  );
}
