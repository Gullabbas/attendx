import { describe, expect, it } from "vitest";
import { evaluateAntiSpoofing } from "@/lib/attendance/anti-spoofing";

describe("Anti-Spoofing Evaluation", () => {
  it("rejects mock_location indicator", () => {
    const res = evaluateAntiSpoofing({
      lat: 31.5043,
      lng: 74.3306,
      accuracyMeters: 10,
      attemptedAt: new Date("2026-12-10T09:00:00Z"),
      mockLocationIndicator: true,
    });
    expect(res.shouldReject).toBe(true);
    expect(res.flags).toContain("mock_location_indicator");
  });

  it("rejects impossible location jump (Lahore -> Islamabad in 10 mins)", () => {
    const res = evaluateAntiSpoofing({
      lat: 33.7115,
      lng: 73.0613,
      accuracyMeters: 15,
      attemptedAt: new Date("2026-12-10T09:10:00Z"),
      previousAttempt: {
        lat: 31.5043,
        lng: 74.3306,
        accuracyMeters: 12,
        attemptedAt: new Date("2026-12-10T09:00:00Z"),
      },
      maxJumpSpeedKmh: 120,
    });
    expect(res.shouldReject).toBe(true);
    expect(res.flags).toContain("impossible_location_jump");
  });

  it("flags identical zero-accuracy coordinates and shared devices", () => {
    const res = evaluateAntiSpoofing({
      lat: 31.5043,
      lng: 74.3306,
      accuracyMeters: 0,
      attemptedAt: new Date("2026-12-10T09:05:00Z"),
      previousAttempt: {
        lat: 31.5043,
        lng: 74.3306,
        accuracyMeters: 0,
        attemptedAt: new Date("2026-12-10T09:00:00Z"),
      },
      sharedByOtherUser: true,
    });
    expect(res.isSuspicious).toBe(true);
    expect(res.flags).toContain("identical_zero_accuracy_coords");
    expect(res.flags).toContain("shared_device_fingerprint");
  });

  it("rejects unbound device when device binding is enforced", () => {
    const res = evaluateAntiSpoofing({
      lat: 31.5043,
      lng: 74.3306,
      accuracyMeters: 10,
      attemptedAt: new Date(),
      requireDeviceBinding: true,
      boundDeviceFingerprint: "fp-device-A",
      deviceFingerprint: "fp-device-B",
    });
    expect(res.shouldReject).toBe(true);
    expect(res.flags).toContain("unbound_device_mismatch");
  });
});
