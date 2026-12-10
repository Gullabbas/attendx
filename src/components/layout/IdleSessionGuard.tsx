"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/providers/ToastProvider";

export function IdleSessionGuard({ timeoutMinutes = 60 }: { timeoutMinutes?: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const ms = Math.max(5, timeoutMinutes) * 60 * 1000;

    const handleLogout = async () => {
      await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
      toast({
        title: "Session expired",
        description: "You were signed out after inactivity.",
        type: "info",
      });
      router.push("/login?reason=timeout");
      router.refresh();
    };

    const reset = () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(handleLogout, ms);
    };

    const events = ["mousedown", "keydown", "touchstart", "scroll"];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    reset();

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [router, timeoutMinutes, toast]);

  return null;
}
