"use client";

import React, { useEffect } from "react";
import L from "leaflet";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

const officeIcon = L.divIcon({
  className: "attendx-office-picker-pin",
  html: `<div style="width:18px;height:18px;border-radius:9999px;background:#4f46e5;border:3px solid #fff;box-shadow:0 3px 10px rgba(79,70,229,0.5);"></div>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function ClickHandler({ onPick }: { onPick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function CenterUpdater({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

export function LeafletOfficePicker({
  lat,
  lng,
  radiusM,
  onChange,
}: {
  lat: number;
  lng: number;
  radiusM: number;
  onChange: (lat: number, lng: number) => void;
}) {
  return (
    <div className="h-64 w-full overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-700">
      <MapContainer center={[lat, lng]} zoom={16} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ClickHandler onPick={onChange} />
        <CenterUpdater lat={lat} lng={lng} />
        <Circle
          center={[lat, lng]}
          radius={radiusM}
          pathOptions={{
            color: "#4f46e5",
            fillColor: "#6366f1",
            fillOpacity: 0.2,
            weight: 2,
          }}
        />
        <Marker position={[lat, lng]} icon={officeIcon} />
      </MapContainer>
    </div>
  );
}
