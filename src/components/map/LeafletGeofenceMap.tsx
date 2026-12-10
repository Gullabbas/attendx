"use client";

import React, { useEffect } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { Office } from "@/types/database";

function createPinIcon(color: string, pulse = false) {
  return L.divIcon({
    className: "attendx-map-pin",
    html: `<div style="position:relative;width:18px;height:18px;display:flex;align-items:center;justify-content:center;">
      ${
        pulse
          ? `<span style="position:absolute;inset:-6px;border-radius:9999px;background:${color};opacity:0.35;animation:ping 1.6s cubic-bezier(0,0,0.2,1) infinite;"></span>`
          : ""
      }
      <span style="width:14px;height:14px;border-radius:9999px;background:${color};border:2.5px solid #ffffff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></span>
    </div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function RecenterHelper({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom(), { animate: true });
  }, [center, map]);
  return null;
}

export function LeafletGeofenceMap({
  offices,
  userPosition,
  insideZone,
}: {
  offices: Office[];
  userPosition: { lat: number; lng: number; accuracy: number } | null;
  insideZone: boolean;
}) {
  const primary = offices.find((o) => o.is_primary) || offices[0];
  const center: [number, number] = userPosition
    ? [userPosition.lat, userPosition.lng]
    : primary
      ? [primary.lat, primary.lng]
      : [31.5043, 74.3306];

  return (
    <div className="relative h-64 w-full overflow-hidden rounded-2xl border border-slate-200/70 dark:border-slate-700/70 sm:h-72">
      <MapContainer center={center} zoom={17} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterHelper center={center} />

        {offices.map((office) => (
          <React.Fragment key={office.id}>
            <Circle
              center={[office.lat, office.lng]}
              radius={office.radius_m}
              pathOptions={{
                color: insideZone ? "#10b981" : "#6366f1",
                fillColor: insideZone ? "#10b981" : "#6366f1",
                fillOpacity: 0.16,
                weight: 2,
              }}
            />
            <Marker position={[office.lat, office.lng]} icon={createPinIcon("#4f46e5")}>
              <Popup>
                <div className="text-xs">
                  <p className="font-bold">{office.name}</p>
                  <p>Geofence radius: {office.radius_m} m</p>
                </div>
              </Popup>
            </Marker>
          </React.Fragment>
        ))}

        {userPosition && (
          <>
            <Circle
              center={[userPosition.lat, userPosition.lng]}
              radius={Math.min(userPosition.accuracy, 200)}
              pathOptions={{
                color: "#06b6d4",
                fillColor: "#06b6d4",
                fillOpacity: 0.12,
                dashArray: "4 4",
                weight: 1,
              }}
            />
            <Marker
              position={[userPosition.lat, userPosition.lng]}
              icon={createPinIcon(insideZone ? "#10b981" : "#06b6d4", true)}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-bold">Your Current Location</p>
                  <p>Accuracy: ±{Math.round(userPosition.accuracy)} m</p>
                </div>
              </Popup>
            </Marker>
          </>
        )}
      </MapContainer>
    </div>
  );
}
