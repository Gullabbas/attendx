import { haversineDistanceMeters } from "./geo";

export interface SpoofingCheckInput {
  lat: number;
  lng: number;
  accuracyMeters: number;
  attemptedAt: Date;
  mockLocationIndicator?: boolean;
  deviceFingerprint?: string | null;
  previousAttempt?: {
    lat: number;
    lng: number;
    accuracyMeters: number;
    attemptedAt: Date;
  } | null;
  sharedByOtherUser?: boolean;
  boundDeviceFingerprint?: string | null;
  requireDeviceBinding?: boolean;
  maxJumpSpeedKmh?: number;
}

export interface SpoofingEvaluation {
  isSuspicious: boolean;
  shouldReject: boolean;
  flags: string[];
  rejectionReason?: string;
}

export function evaluateAntiSpoofing(input: SpoofingCheckInput): SpoofingEvaluation {
  const flags: string[] = [];
  let shouldReject = false;
  let rejectionReason: string | undefined;

  if (input.mockLocationIndicator) {
    flags.push("mock_location_indicator");
    shouldReject = true;
    rejectionReason = "Mock location detected. Disable mock GPS apps and try again.";
  }

  if (input.previousAttempt) {
    const prev = input.previousAttempt;
    if (
      input.accuracyMeters === 0 &&
      prev.accuracyMeters === 0 &&
      prev.lat === input.lat &&
      prev.lng === input.lng
    ) {
      flags.push("identical_zero_accuracy_coords");
    }

    const elapsedHours =
      (input.attemptedAt.getTime() - prev.attemptedAt.getTime()) / 3600000;
    if (elapsedHours > 0 && elapsedHours <= 4) {
      const jumpDistM = haversineDistanceMeters(prev.lat, prev.lng, input.lat, input.lng);
      const speedKmh = (jumpDistM / 1000) / Math.max(elapsedHours, 0.001);
      const maxSpeed = input.maxJumpSpeedKmh ?? 120;
      if (jumpDistM > 1000 && speedKmh > maxSpeed) {
        flags.push("impossible_location_jump");
        shouldReject = true;
        rejectionReason =
          rejectionReason ||
          `Impossible location jump (${Math.round(jumpDistM / 1000)} km at ${Math.round(speedKmh)} km/h).`;
      }
    }
  }

  if (input.sharedByOtherUser) {
    flags.push("shared_device_fingerprint");
  }

  if (
    input.requireDeviceBinding &&
    input.boundDeviceFingerprint &&
    input.deviceFingerprint !== input.boundDeviceFingerprint
  ) {
    flags.push("unbound_device_mismatch");
    shouldReject = true;
    rejectionReason =
      rejectionReason ||
      "This account is bound to another device. Ask your admin to reset device binding.";
  }

  return {
    isSuspicious: flags.length > 0,
    shouldReject,
    flags,
    rejectionReason,
  };
}
