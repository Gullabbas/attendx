import { requirePageAuth } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveEffectiveCompanyId } from "@/lib/admin/queries";
import { syncAutoCheckouts } from "@/lib/attendance/auto-checkout";
import { GlassCard, Badge } from "@/components/ui/primitives";
import { DynamicLiveMap } from "@/components/map/DynamicMaps";
import type { LiveEmployeeMarker } from "@/components/map/LeafletLiveMap";
import type { Office } from "@/types/database";

export default async function AdminLiveMapPage({
  searchParams,
}: {
  searchParams: Promise<{ companyId?: string }>;
}) {
  const ctx = await requirePageAuth({ requiredRole: "admin", adminPath: "/admin/live-map" });
  const sp = await searchParams;
  const companyId = resolveEffectiveCompanyId(ctx, sp.companyId);

  await syncAutoCheckouts({ companyId });

  const admin = createAdminClient();
  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  let offQuery = admin.from("offices").select("*, company:companies(name)").eq("is_active", true);
  let recQuery = admin
    .from("attendance_records")
    .select("*, profile:profiles!user_id(full_name), company:companies(name, timezone), office:offices(name)")
    .eq("work_date", todayStr)
    .not("check_in_at", "is", null)
    .is("check_out_at", null);

  if (companyId) {
    offQuery = offQuery.eq("company_id", companyId);
    recQuery = recQuery.eq("company_id", companyId);
  }

  const [{ data: officesRaw }, { data: activeRecords }] = await Promise.all([offQuery, recQuery]);

  const offices = (officesRaw || []).map((o) => {
    const compObj = Array.isArray(o.company) ? o.company[0] : o.company;
    return { ...(o as Office), company_name: compObj?.name };
  });

  const checkIns: LiveEmployeeMarker[] = (activeRecords || [])
    .filter((r) => r.check_in_lat !== null && r.check_in_lng !== null)
    .map((r) => {
      const prof = Array.isArray(r.profile) ? r.profile[0] : r.profile;
      const comp = Array.isArray(r.company) ? r.company[0] : r.company;
      const off = Array.isArray(r.office) ? r.office[0] : r.office;
      return {
        id: r.id,
        fullName: prof?.full_name || "Employee",
        companyName: comp?.name || "—",
        officeName: off?.name || "Office",
        lat: r.check_in_lat as number,
        lng: r.check_in_lng as number,
        checkInAt: r.check_in_at as string,
        status: r.status,
        timezone: comp?.timezone || "Asia/Karachi",
      };
    });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Live Workforce Map</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Active office geofences and employees currently checked in today
          </p>
        </div>
        <div className="flex gap-2">
          <Badge tone="info">{offices.length} Offices</Badge>
          <Badge tone="success">{checkIns.length} Checked In Now</Badge>
        </div>
      </div>

      <GlassCard>
        <DynamicLiveMap offices={offices} checkIns={checkIns} />
      </GlassCard>
    </div>
  );
}
