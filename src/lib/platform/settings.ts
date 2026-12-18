import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import type { PlatformSettings } from "@/types/database";

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  id: "global",
  app_name: "AttendX",
  tagline: "Smart Geofenced Workforce Attendance",
  logo_url: null,
  primary_color: "#4f46e5",
  secondary_color: "#7c3aed",
  accent_color: "#06b6d4",
  default_theme: "dark",
  card_radius: "rounded-3xl",
  glass_intensity: "balanced",
  enable_3d_effects: true,
  enable_animations: true,
  login_bg_style: "mesh",
  dashboard_style: "crystal_gloss",
};

export const getPlatformSettings = cache(async (): Promise<PlatformSettings> => {
  try {
    if (!getSupabasePublicConfig().isConfigured) {
      return DEFAULT_PLATFORM_SETTINGS;
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("platform_settings")
      .select("*")
      .eq("id", "global")
      .single();

    if (error || !data) {
      return DEFAULT_PLATFORM_SETTINGS;
    }

    return {
      ...DEFAULT_PLATFORM_SETTINGS,
      ...(data as Partial<PlatformSettings>),
    };
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
});
