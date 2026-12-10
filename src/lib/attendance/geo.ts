const EARTH_RADIUS_M = 6371000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle distance in meters using the Haversine formula.
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    throw new Error("Invalid coordinates supplied to haversineDistanceMeters.");
  }
  if (lat1 < -90 || lat1 > 90 || lat2 < -90 || lat2 > 90) {
    throw new Error("Latitude must be between -90 and 90.");
  }
  if (lng1 < -180 || lng1 > 180 || lng2 < -180 || lng2 > 180) {
    throw new Error("Longitude must be between -180 and 180.");
  }

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Number((EARTH_RADIUS_M * c).toFixed(2));
}

export interface GeofenceCheckResult {
  allowed: boolean;
  distanceMeters: number;
  allowedRadiusMeters: number;
  excessMeters: number;
}

export function isWithinGeofence(
  userLat: number,
  userLng: number,
  officeLat: number,
  officeLng: number,
  allowedRadiusMeters: number
): GeofenceCheckResult {
  const distanceMeters = haversineDistanceMeters(userLat, userLng, officeLat, officeLng);
  const allowed = distanceMeters <= allowedRadiusMeters;
  return {
    allowed,
    distanceMeters,
    allowedRadiusMeters,
    excessMeters: allowed ? 0 : Number((distanceMeters - allowedRadiusMeters).toFixed(2)),
  };
}

export function validateGpsAccuracy(
  accuracyMeters: number | null | undefined,
  maxAllowedAccuracyMeters: number
): { valid: boolean; reason?: string } {
  if (accuracyMeters === null || accuracyMeters === undefined || !Number.isFinite(accuracyMeters)) {
    return { valid: false, reason: "GPS accuracy reading is missing." };
  }
  if (accuracyMeters < 0) {
    return { valid: false, reason: "GPS accuracy cannot be negative." };
  }
  if (accuracyMeters > maxAllowedAccuracyMeters) {
    return {
      valid: false,
      reason: `GPS accuracy too low (${Math.round(accuracyMeters)} m > ${maxAllowedAccuracyMeters} m limit).`,
    };
  }
  return { valid: true };
}

export interface OfficeCoordinate {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radius_m: number;
  is_active?: boolean;
}

export function findNearestOffice<T extends OfficeCoordinate>(
  userLat: number,
  userLng: number,
  offices: T[]
): { office: T; distanceMeters: number } | null {
  const active = offices.filter((o) => o.is_active !== false);
  if (active.length === 0) return null;

  let bestOffice = active[0];
  let bestDist = haversineDistanceMeters(userLat, userLng, active[0].lat, active[0].lng);

  for (let i = 1; i < active.length; i++) {
    const dist = haversineDistanceMeters(userLat, userLng, active[i].lat, active[i].lng);
    if (dist < bestDist) {
      bestDist = dist;
      bestOffice = active[i];
    }
  }

  return { office: bestOffice, distanceMeters: bestDist };
}
