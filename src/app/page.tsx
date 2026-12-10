import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const ctx = await getAuthContext();
  if (!ctx) {
    redirect("/login");
  }
  if (ctx.profile.must_change_password) {
    redirect("/change-password");
  }
  const isAdmin = ctx.profile.role === "super_admin" || ctx.profile.role === "company_admin";
  redirect(isAdmin ? "/admin" : "/employee");
}
