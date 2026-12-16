import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { Badge, GlassCard } from "@/components/ui/primitives";
import { formatDateTimeInZone } from "@/lib/utils";
import { Bell, ShieldCheck } from "lucide-react";

export default async function AdminNotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/notifications" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

  const admin = createAdminClient();

  let notifQuery = admin
    .from("notifications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(40);
  let auditQuery = admin
    .from("audit_logs")
    .select("*, actor:profiles(full_name, email)")
    .order("created_at", { ascending: false })
    .limit(60);

  if (companyId) {
    notifQuery = notifQuery.eq("company_id", companyId);
    auditQuery = auditQuery.eq("company_id", companyId);
  }

  const [{ data: notifications }, { data: audits }] = await Promise.all([notifQuery, auditQuery]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Notifications & Audit Log</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          System alerts and immutable administrative audit trail
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <GlassCard className="lg:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <Bell className="h-4 w-4 text-indigo-500" />
            <h2 className="text-base font-bold">Recent Notifications</h2>
          </div>
          <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
            {(notifications || []).length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No notifications yet.</p>
            ) : (
              (notifications || []).map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-slate-200/70 bg-white/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <p className="font-bold">{n.title}</p>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{n.message}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {formatDateTimeInZone(n.created_at)}
                  </p>
                </div>
              ))
            )}
          </div>
        </GlassCard>

        <GlassCard className="lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-cyan-500" />
            <h2 className="text-base font-bold">Administrative Audit Trail</h2>
          </div>
          <div className="max-h-[480px] space-y-2.5 overflow-y-auto pr-1">
            {(audits || []).length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">No audit entries recorded yet.</p>
            ) : (
              (audits || []).map((a) => {
                const actor = Array.isArray(a.actor) ? a.actor[0] : a.actor;
                return (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-200/70 bg-white/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone="violet">{a.action}</Badge>
                      <span className="font-mono text-[10px] text-slate-400">
                        {formatDateTimeInZone(a.created_at)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                      Actor: <span className="font-semibold">{actor?.full_name || "System"}</span> · Entity:{" "}
                      <span className="font-mono">{a.entity_type}</span>
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
