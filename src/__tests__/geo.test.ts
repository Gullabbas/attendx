import { describe, expect, it } from "vitest";
import {
  findNearestOffice,
  haversineDistanceMeters,
  isWithinGeofence,
  validateGpsAccuracy,
} from "@/lib/attendance/geo";

const KALMA_CHOWK = { lat: 31.5043, lng: 74.3306 };

describe("Geofence & Haversine Distance", () => {
  it("returns 0m for identical coordinates", () => {
    expect(
      haversineDistanceMeters(KALMA_CHOWK.lat, KALMA_CHOWK.lng, KALMA_CHOWK.lat, KALMA_CHOWK.lng)
    ).toBe(0);
  });

  it("passes inside 50m radius (approx 22m away)", () => {
    // ~0.0002 deg lat ≈ 22.2m
    const res = isWithinGeofence(31.5045, 74.3306, KALMA_CHOWK.lat, KALMA_CHOWK.lng, 50);
    expect(res.allowed).toBe(true);
    expect(res.distanceMeters).toBeLessThan(30);
    expect(res.excessMeters).toBe(0);
  });

  it("fails at ~60m outside 50m radius", () => {
    // 0.00054 deg lat ≈ 60.0m
    const res = isWithinGeofence(31.50484, 74.3306, KALMA_CHOWK.lat, KALMA_CHOWK.lng, 50);
    expect(res.allowed).toBe(false);
    expect(res.distanceMeters).toBeGreaterThan(55);
    expect(res.distanceMeters).toBeLessThan(65);
    expect(res.excessMeters).toBeGreaterThan(5);
  });

  it("fails at 51m outside 50m radius", () => {
    // 0.00046 deg lat ≈ 51.1m
    const res = isWithinGeofence(31.50476, 74.3306, KALMA_CHOWK.lat, KALMA_CHOWK.lng, 50);
    expect(res.allowed).toBe(false);
    expect(res.distanceMeters).toBeGreaterThan(50);
  });

  it("validates GPS accuracy against threshold (default 30m)", () => {
    expect(validateGpsAccuracy(12, 30).valid).toBe(true);
    expect(validateGpsAccuracy(30, 30).valid).toBe(true);
    expect(validateGpsAccuracy(45, 30).valid).toBe(false);
    expect(validateGpsAccuracy(-1, 30).valid).toBe(false);
    expect(validateGpsAccuracy(null, 30).valid).toBe(false);
  });

  it("picks the closest active office", () => {
    const offices = [
      { id: "far", name: "Gulberg", lat: 31.5112, lng: 74.3504, radius_m: 75, is_active: true },
      { id: "near", name: "Kalma Chowk", lat: 31.5043, lng: 74.3306, radius_m: 50, is_active: true },
    ];
    const nearest = findNearestOffice(31.5044, 74.3307, offices);
    expect(nearest?.office.id).toBe("near");
    expect(nearest?.distanceMeters).toBeLessThan(20);
  });
});
