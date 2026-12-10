"use client";

import React from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import type { Office } from "@/types/database";
import { formatTimeInZone } from "@/lib/utils";

export interface LiveEmployeeMarker {
  id: string;
  fullName: string;
  companyName: string;
  officeName: string;
  lat: number;
  lng: number;
  checkInAt: string;
  status: string;
  timezone: string;
}

function dotIcon(color: string) {
  return L.divIcon({
    className: "attendx-live-dot",
    html: `<div style="width:14px;height:14px;border-radius:9999px;background:${color};border:2.5px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.4);"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 7],
  });
}

export function LeafletLiveMap({
  offices,
  checkIns,
}: {
  offices: (Office & { company_name?: string })[];
  checkIns: LiveEmployeeMarker[];
}) {
  const defaultCenter: [number, number] = offices[0]
    ? [offices[0].lat, offices[0].lng]
    : [31.5043, 74.3306];

  return (
    <div className="h-[460px] w-full overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700/80">
      <MapContainer center={defaultCenter} zoom={12} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {offices.map((office) => (
          <React.Fragment key={office.id}>
            <Circle
              center={[office.lat, office.lng]}
              radius={office.radius_m}
              pathOptions={{
                color: "#4f46e5",
                fillColor: "#6366f1",
                fillOpacity: 0.16,
                weight: 2,
              }}
            />
            <Marker position={[office.lat, office.lng]} icon={dotIcon("#4f46e5")}>
              <Popup>
                <div className="text-xs">
                  <p className="font-bold">{office.name}</p>
                  {office.company_name && <p className="text-slate-500">{office.company_name}</p>}
                  <p>Radius: {office.radius_m} m</p>
                </div>
              </Popup>
            </Marker>
          </React.Fragment>
        ))}

        {checkIns.map((emp) => (
          <Marker
            key={emp.id}
            position={[emp.lat, emp.lng]}
            icon={dotIcon(emp.status === "late" ? "#f59e0b" : "#10b981")}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-bold">{emp.fullName}</p>
                <p>{emp.companyName}</p>
                <p>Office: {emp.officeName}</p>
                <p>Checked in: {formatTimeInZone(emp.checkInAt, emp.timezone)}</p>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
