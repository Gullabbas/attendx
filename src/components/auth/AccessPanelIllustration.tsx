"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import type { AccessPanel } from "@/lib/auth/roles";

export function BrandAttendanceEmblem({ className = "h-12 w-12" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="28" cy="28" r="21" stroke="white" strokeWidth="3.5" strokeOpacity="0.95" />
      <path
        d="M28 16V28L36 33"
        stroke="white"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="49" cy="21" r="9" fill="#38BDF8" />
      <path
        d="M45 21L47.8 23.8L53.5 18"
        stroke="white"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 48C17 43.8 20.4 40.5 24.5 40.5H31.5C35.6 40.5 39 43.8 39 48V51H17V48Z"
        fill="#60A5FA"
      />
      <circle cx="28" cy="35" r="4.5" fill="#93C5FD" />
      <path
        d="M39.5 49C39.5 45.8 42.1 43.2 45.3 43.2H49.7C52.9 43.2 55.5 45.8 55.5 49V51H39.5V49Z"
        fill="#38BDF8"
      />
      <circle cx="47.5" cy="38.2" r="3.6" fill="#BAE6FD" />
    </svg>
  );
}

export function AccessPanelIllustration({
  panel,
  animationsEnabled = true,
  enable3D = true,
}: {
  panel: AccessPanel;
  animationsEnabled?: boolean;
  enable3D?: boolean;
}) {
  const reducedMotion = useReducedMotion() || !animationsEnabled;

  return (
    <motion.div
      key={panel}
      initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      whileHover={reducedMotion || !enable3D ? undefined : { rotateY: 4, rotateX: -2, scale: 1.02 }}
      style={{ perspective: 900 }}
      className="relative mx-auto flex h-full w-full max-w-[300px] items-center justify-center py-2"
    >
      {panel === "admin" && (
        <svg viewBox="0 0 320 260" fill="none" className="h-auto w-full drop-shadow-sm" aria-hidden="true">
          {/* Soft atmospheric cloud */}
          <path
            d="M42 184C24 184 14 166 22 149C28 136 42 130 56 132C62 94 95 66 135 66C174 66 207 92 215 129C226 123 241 124 252 133C265 144 268 164 257 178C249 188 236 192 224 192H42V184Z"
            fill="url(#cloudAdmin)"
          />
          {/* Subtle decorative stars */}
          <circle cx="62" cy="78" r="3" fill="#93C5FD" />
          <path d="M236 52L239 58L245 61L239 64L236 70L233 64L227 61L233 58L236 52Z" fill="#60A5FA" />

          {/* Plant pot on left */}
          <path d="M52 195H78L74 218H56L52 195Z" fill="#60A5FA" />
          <path d="M49 191H81V197H49V191Z" rx="2" fill="#3B82F6" />
          <path d="M64 191C64 176 54 165 44 162C53 160 62 167 65 178" fill="#60A5FA" />
          <path d="M66 191C66 172 76 158 88 156C78 164 72 175 70 191" fill="#3B82F6" />
          <path d="M65 191C65 166 64 146 66 136C72 150 70 172 67 191" fill="#93C5FD" />

          {/* Monitor Stand */}
          <path d="M148 189H184L190 212H142L148 189Z" fill="#CBD5E1" />
          <rect x="128" y="211" width="76" height="8" rx="4" fill="#94A3B8" />
          <ellipse cx="166" cy="222" rx="92" ry="6" fill="#CBD5E1" fillOpacity="0.45" />

          {/* Monitor Body */}
          <rect x="86" y="96" width="160" height="98" rx="12" fill="url(#monitorFrame)" />
          <rect x="94" y="104" width="144" height="78" rx="7" fill="#F8FAFC" />

          {/* Analytics Bar Chart inside screen */}
          <rect x="108" y="148" width="12" height="22" rx="3" fill="#60A5FA" />
          <rect x="125" y="136" width="12" height="34" rx="3" fill="#3B82F6" />
          <rect x="142" y="142" width="12" height="28" rx="3" fill="#60A5FA" />
          <rect x="159" y="124" width="12" height="46" rx="3" fill="#2563EB" />
          <rect x="176" y="114" width="12" height="56" rx="3" fill="#1D4ED8" />

          {/* Metrics dots & progress bars */}
          <circle cx="200" cy="126" r="4" fill="#3B82F6" />
          <rect x="209" y="123" width="22" height="6" rx="3" fill="#CBD5E1" />
          <circle cx="200" cy="142" r="4" fill="#60A5FA" />
          <rect x="209" y="139" width="18" height="6" rx="3" fill="#CBD5E1" />
          <circle cx="200" cy="158" r="4" fill="#38BDF8" />
          <rect x="209" y="155" width="22" height="6" rx="3" fill="#CBD5E1" />

          {/* Floating Crown Emblem */}
          <circle cx="222" cy="88" r="31" fill="white" fillOpacity="0.92" />
          <circle cx="222" cy="88" r="25" fill="url(#badgeBlue)" />
          <path
            d="M210 95L208 81L215.5 87L222 77L228.5 87L236 81L234 95H210ZM211 98H233V101H211V98Z"
            fill="white"
          />

          <defs>
            <linearGradient id="cloudAdmin" x1="40" y1="70" x2="250" y2="200" gradientUnits="userSpaceOnUse">
              <stop stopColor="#DBEAFE" stopOpacity="0.85" />
              <stop offset="1" stopColor="#EFF6FF" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="monitorFrame" x1="86" y1="96" x2="246" y2="194" gradientUnits="userSpaceOnUse">
              <stop stopColor="#3B82F6" />
              <stop offset="1" stopColor="#1D4ED8" />
            </linearGradient>
            <linearGradient id="badgeBlue" x1="197" y1="63" x2="247" y2="113" gradientUnits="userSpaceOnUse">
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
        </svg>
      )}

      {panel === "management" && (
        <svg viewBox="0 0 320 260" fill="none" className="h-auto w-full drop-shadow-sm" aria-hidden="true">
          <path
            d="M42 184C24 184 14 166 22 149C28 136 42 130 56 132C62 94 95 66 135 66C174 66 207 92 215 129C226 123 241 124 252 133C265 144 268 164 257 178C249 188 236 192 224 192H42V184Z"
            fill="url(#cloudMgmt)"
          />
          <ellipse cx="160" cy="218" rx="92" ry="6" fill="#CBD5E1" fillOpacity="0.45" />

          {/* Main Dashboard Board */}
          <rect x="74" y="88" width="172" height="114" rx="14" fill="white" stroke="#BFDBFE" strokeWidth="2.5" />
          <rect x="86" y="102" width="66" height="42" rx="8" fill="#EFF6FF" />
          <path
            d="M95 133L108 122L120 128L138 110"
            stroke="#2563EB"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="138" cy="110" r="4" fill="#38BDF8" />

          {/* Shift Roster Rows */}
          <rect x="162" y="104" width="70" height="10" rx="5" fill="#DBEAFE" />
          <rect x="162" y="121" width="52" height="8" rx="4" fill="#E2E8F0" />
          <rect x="162" y="135" width="60" height="8" rx="4" fill="#E2E8F0" />

          {/* Team Avatars Bar */}
          <rect x="86" y="156" width="146" height="32" rx="8" fill="#F8FAFC" />
          <circle cx="106" cy="172" r="9" fill="#3B82F6" />
          <circle cx="128" cy="172" r="9" fill="#60A5FA" />
          <circle cx="150" cy="172" r="9" fill="#38BDF8" />
          <rect x="170" y="168" width="50" height="8" rx="4" fill="#BFDBFE" />

          {/* Floating Users Badge */}
          <circle cx="228" cy="84" r="30" fill="white" fillOpacity="0.94" />
          <circle cx="228" cy="84" r="24" fill="url(#badgeMgmt)" />
          <circle cx="224" cy="79" r="4.5" fill="white" />
          <path d="M214 94C214 89.5 218.5 86 224 86C229.5 86 234 89.5 234 94" stroke="white" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="236" cy="81" r="3.2" fill="#BAE6FD" />

          <defs>
            <linearGradient id="cloudMgmt" x1="40" y1="70" x2="250" y2="200" gradientUnits="userSpaceOnUse">
              <stop stopColor="#DBEAFE" stopOpacity="0.85" />
              <stop offset="1" stopColor="#EFF6FF" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="badgeMgmt" x1="204" y1="60" x2="252" y2="108" gradientUnits="userSpaceOnUse">
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
        </svg>
      )}

      {panel === "employee" && (
        <svg viewBox="0 0 320 260" fill="none" className="h-auto w-full drop-shadow-sm" aria-hidden="true">
          <path
            d="M42 184C24 184 14 166 22 149C28 136 42 130 56 132C62 94 95 66 135 66C174 66 207 92 215 129C226 123 241 124 252 133C265 144 268 164 257 178C249 188 236 192 224 192H42V184Z"
            fill="url(#cloudEmp)"
          />
          <ellipse cx="160" cy="220" rx="84" ry="6" fill="#CBD5E1" fillOpacity="0.45" />

          {/* Smart Phone Frame */}
          <rect x="114" y="68" width="92" height="146" rx="18" fill="url(#phoneFrame)" />
          <rect x="121" y="77" width="78" height="128" rx="12" fill="#F8FAFC" />
          <rect x="147" y="82" width="26" height="4" rx="2" fill="#CBD5E1" />

          {/* Geofence Radar Circle */}
          <circle cx="160" cy="130" r="30" fill="#DBEAFE" fillOpacity="0.7" />
          <circle cx="160" cy="130" r="20" fill="#93C5FD" fillOpacity="0.6" />
          <path
            d="M160 112C151.7 112 145 118.7 145 127C145 137.5 160 151 160 151C160 151 175 137.5 175 127C175 118.7 168.3 112 160 112Z"
            fill="#2563EB"
          />
          <circle cx="160" cy="126.5" r="5.5" fill="white" />

          {/* Check In Button Preview inside phone */}
          <rect x="132" y="172" width="56" height="16" rx="8" fill="url(#badgeEmp)" />
          <rect x="142" y="178" width="36" height="4" rx="2" fill="white" fillOpacity="0.9" />

          {/* Floating Checkmark Verification Badge */}
          <circle cx="218" cy="96" r="27" fill="white" fillOpacity="0.94" />
          <circle cx="218" cy="96" r="21" fill="url(#badgeEmp)" />
          <path
            d="M210 96.5L215.5 102L227 90"
            stroke="white"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <defs>
            <linearGradient id="cloudEmp" x1="40" y1="70" x2="250" y2="200" gradientUnits="userSpaceOnUse">
              <stop stopColor="#DBEAFE" stopOpacity="0.85" />
              <stop offset="1" stopColor="#EFF6FF" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="phoneFrame" x1="114" y1="68" x2="206" y2="214" gradientUnits="userSpaceOnUse">
              <stop stopColor="#3B82F6" />
              <stop offset="1" stopColor="#1E40AF" />
            </linearGradient>
            <linearGradient id="badgeEmp" x1="197" y1="75" x2="239" y2="117" gradientUnits="userSpaceOnUse">
              <stop stopColor="#38BDF8" />
              <stop offset="1" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
        </svg>
      )}
    </motion.div>
  );
}
