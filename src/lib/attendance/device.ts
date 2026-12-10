"use client";

export interface DeviceMetadata {
  fingerprint: string;
  device_name: string;
  platform: string;
  user_agent: string;
  mock_location: boolean;
}

const DEVICE_ID_STORAGE_KEY = "attendx_device_id";

function simpleHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function getClientDeviceMetadata(): DeviceMetadata {
  if (typeof window === "undefined") {
    return {
      fingerprint: "ssr",
      device_name: "Server",
      platform: "unknown",
      user_agent: "unknown",
      mock_location: false,
    };
  }

  let stableId = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
  if (!stableId) {
    stableId =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, stableId);
  }

  const ua = navigator.userAgent || "unknown";
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    "unknown";
  const screenSig = `${window.screen?.width || 0}x${window.screen?.height || 0}x${
    window.devicePixelRatio || 1
  }`;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown";

  const fingerprint = `ax-${simpleHash(`${stableId}|${platform}|${screenSig}|${tz}`)}-${stableId.slice(0, 8)}`;

  let deviceName = "Desktop Browser";
  if (/iPhone|iPad|iPod/i.test(ua)) deviceName = "Apple iOS Device";
  else if (/Android/i.test(ua)) deviceName = "Android Mobile Device";
  else if (/Mac/i.test(platform)) deviceName = "Mac Workstation";
  else if (/Win/i.test(platform)) deviceName = "Windows PC";
  else if (/Linux/i.test(platform)) deviceName = "Linux System";

  return {
    fingerprint,
    device_name: deviceName,
    platform,
    user_agent: ua.slice(0, 380),
    mock_location: false,
  };
}
