"use client";

import React, { useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing, Check } from "lucide-react";
import { Badge, Button, EmptyState, GlassCard } from "@/components/ui/primitives";
import { createClient } from "@/lib/supabase/client";
import { useToast } from "@/components/providers/ToastProvider";
import { formatDateTimeInZone } from "@/lib/utils";
import type { NotificationItem } from "@/types/database";

const NOTIF_PERM_EVENT = "attendx-notif-perm";

function getNotifPerm(): string {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

function subscribeNotifPerm(cb: () => void) {
  window.addEventListener(NOTIF_PERM_EVENT, cb);
  return () => window.removeEventListener(NOTIF_PERM_EVENT, cb);
}

export function EmployeeNotificationsClient({
  notifications,
  timezone,
}: {
  notifications: NotificationItem[];
  timezone: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const pushPerm = useSyncExternalStore(
    subscribeNotifPerm,
    getNotifPerm,
    () => "unsupported"
  );

  const enableBrowserNotifications = async () => {
    if (!("Notification" in window)) {
      toast({ title: "Not supported", description: "Browser notifications unavailable.", type: "info" });
      return;
    }
    const perm = await Notification.requestPermission();
    window.dispatchEvent(new Event(NOTIF_PERM_EVENT));
    if (perm === "granted") {
      new Notification("AttendX Alerts Enabled", {
        body: "You will receive check-in and leave status updates.",
        icon: "/icons/icon-192.png",
      });
    }
  };

  const markRead = async (id: string) => {
    const supabase = createClient();
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Notifications</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Attendance alerts, late arrival notices, and leave decisions
          </p>
        </div>
        {pushPerm !== "unsupported" && (
          <Button variant="secondary" size="sm" onClick={enableBrowserNotifications}>
            <BellRing className="h-4 w-4" />
            {pushPerm === "granted" ? "Browser Alerts Active" : "Enable Browser Alerts"}
          </Button>
        )}
      </div>

      <GlassCard>
        {notifications.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-6 w-6" />}
            title="You are all caught up"
            description="No notifications yet."
          />
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-3 rounded-2xl border p-4 ${
                  n.is_read
                    ? "border-slate-200/60 bg-white/40 dark:border-slate-800 dark:bg-slate-900/40"
                    : "border-indigo-500/30 bg-indigo-500/5"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold">{n.title}</p>
                    {!n.is_read && <Badge tone="info">New</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                  <p suppressHydrationWarning className="mt-1 text-[11px] text-slate-400">
                    {formatDateTimeInZone(n.created_at, timezone)}
                  </p>
                </div>
                {!n.is_read && (
                  <Button variant="ghost" size="sm" onClick={() => markRead(n.id)}>
                    <Check className="h-4 w-4" />
                    Read
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
