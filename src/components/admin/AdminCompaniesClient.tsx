"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Clock,
  LocateFixed,
  MapPin,
  Pencil,
  Plus,
  Save,
  Settings2,
  Trash2,
} from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  GlassCard,
  Input,
  Modal,
  Select,
  Time12hInput,
} from "@/components/ui/primitives";
import { DynamicOfficePicker } from "@/components/map/DynamicMaps";
import { useToast } from "@/components/providers/ToastProvider";
import { formatClockTime12h } from "@/lib/utils";
import type { Company, CompanyRules, Office, Shift } from "@/types/database";

export interface CompanyBundle extends Company {
  company_rules: CompanyRules | CompanyRules[] | null;
  offices: Office[];
  shifts: Shift[];
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function AdminCompaniesClient({
  companies,
  isSuperAdmin,
}: {
  companies: CompanyBundle[];
  isSuperAdmin: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState<string>(companies[0]?.id || "");
  const activeCompany = companies.find((c) => c.id === selectedId) || companies[0] || null;

  const activeRules: CompanyRules | null = activeCompany
    ? Array.isArray(activeCompany.company_rules)
      ? activeCompany.company_rules[0] || null
      : activeCompany.company_rules
    : null;

  // Create/Edit Company modal
  const [companyModalOpen, setCompanyModalOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<CompanyBundle | null>(null);
  const [compName, setCompName] = useState("");
  const [compAddress, setCompAddress] = useState("");
  const [compTimezone, setCompTimezone] = useState("Asia/Karachi");
  const [compLogo, setCompLogo] = useState("");
  const [savingComp, setSavingComp] = useState(false);

  // Office modal with Leaflet map picker
  const [officeModalOpen, setOfficeModalOpen] = useState(false);
  const [editingOfficeId, setEditingOfficeId] = useState<string | null>(null);
  const [offName, setOffName] = useState("");
  const [offAddress, setOffAddress] = useState("");
  const [offLat, setOffLat] = useState(31.5043);
  const [offLng, setOffLng] = useState(74.3306);
  const [offRadius, setOffRadius] = useState(50);
  const [offPrimary, setOffPrimary] = useState(false);
  const [savingOffice, setSavingOffice] = useState(false);

  // Shift modal
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shiftName, setShiftName] = useState("");
  const [shiftStart, setShiftStart] = useState("09:00");
  const [shiftEnd, setShiftEnd] = useState("18:00");
  const [shiftOvernight, setShiftOvernight] = useState(false);
  const [shiftGrace, setShiftGrace] = useState("15");
  const [shiftDefault, setShiftDefault] = useState(false);
  const [savingShift, setSavingShift] = useState(false);

  // Rules form state
  const [rulesDraft, setRulesDraft] = useState<Partial<CompanyRules>>({});
  const [savingRules, setSavingRules] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<{ type: "company" | "office" | "shift"; id: string; name: string } | null>(null);

  const currentRules = {
    allowed_radius_m: rulesDraft.allowed_radius_m ?? activeRules?.allowed_radius_m ?? 50,
    max_gps_accuracy_m: rulesDraft.max_gps_accuracy_m ?? activeRules?.max_gps_accuracy_m ?? 30,
    allow_checkout_anywhere: rulesDraft.allow_checkout_anywhere ?? activeRules?.allow_checkout_anywhere ?? false,
    allow_multiple_sessions: rulesDraft.allow_multiple_sessions ?? activeRules?.allow_multiple_sessions ?? false,
    require_device_binding: rulesDraft.require_device_binding ?? activeRules?.require_device_binding ?? false,
    grace_period_minutes: rulesDraft.grace_period_minutes ?? activeRules?.grace_period_minutes ?? 15,
    half_day_threshold_minutes: rulesDraft.half_day_threshold_minutes ?? activeRules?.half_day_threshold_minutes ?? 120,
    min_full_day_hours: rulesDraft.min_full_day_hours ?? activeRules?.min_full_day_hours ?? 8,
    min_half_day_hours: rulesDraft.min_half_day_hours ?? activeRules?.min_half_day_hours ?? 4,
    checkin_earliest_minutes_before:
      rulesDraft.checkin_earliest_minutes_before ?? activeRules?.checkin_earliest_minutes_before ?? 120,
    checkin_latest_minutes_after:
      rulesDraft.checkin_latest_minutes_after ?? activeRules?.checkin_latest_minutes_after ?? 360,
    weekly_off_days: rulesDraft.weekly_off_days ?? activeRules?.weekly_off_days ?? [0],
    session_timeout_minutes: rulesDraft.session_timeout_minutes ?? activeRules?.session_timeout_minutes ?? 60,
    show_salary_to_manager:
      rulesDraft.show_salary_to_manager ?? activeRules?.show_salary_to_manager ?? true,
    salary_currency: rulesDraft.salary_currency ?? activeRules?.salary_currency ?? "PKR",
  };

  const openCompanyModal = (comp?: CompanyBundle) => {
    if (comp) {
      setEditingCompany(comp);
      setCompName(comp.name);
      setCompAddress(comp.address || "");
      setCompTimezone(comp.timezone);
      setCompLogo(comp.logo_url || "");
    } else {
      setEditingCompany(null);
      setCompName("");
      setCompAddress("");
      setCompTimezone("Asia/Karachi");
      setCompLogo("");
    }
    setCompanyModalOpen(true);
  };

  const handleLogoFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setCompLogo(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingComp(true);
    try {
      const url = editingCompany
        ? `/api/admin/companies/${editingCompany.id}`
        : "/api/admin/companies";
      const method = editingCompany ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: compName,
          address: compAddress,
          timezone: compTimezone,
          logo_url: compLogo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Save failed", description: data.error, type: "error" });
        return;
      }
      toast({ title: editingCompany ? "Company updated" : "Company created", type: "success" });
      setCompanyModalOpen(false);
      if (data.company?.id) setSelectedId(data.company.id);
      router.refresh();
    } finally {
      setSavingComp(false);
    }
  };

  const openOfficeModal = (office?: Office) => {
    if (office) {
      setEditingOfficeId(office.id);
      setOffName(office.name);
      setOffAddress(office.address || "");
      setOffLat(office.lat);
      setOffLng(office.lng);
      setOffRadius(office.radius_m);
      setOffPrimary(office.is_primary);
    } else {
      setEditingOfficeId(null);
      setOffName("");
      setOffAddress("");
      setOffLat(31.5043);
      setOffLng(74.3306);
      setOffRadius(50);
      setOffPrimary((activeCompany?.offices?.length || 0) === 0);
    }
    setOfficeModalOpen(true);
  };

  const useCurrentLocation = () => {
    if (!("geolocation" in navigator)) {
      toast({ title: "Geolocation unavailable", type: "error" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOffLat(Number(pos.coords.latitude.toFixed(6)));
        setOffLng(Number(pos.coords.longitude.toFixed(6)));
        toast({ title: "Pinned to your current GPS position", type: "success" });
      },
      (err) => toast({ title: "Location error", description: err.message, type: "error" }),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSaveOffice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSavingOffice(true);
    try {
      const url = editingOfficeId ? `/api/admin/offices/${editingOfficeId}` : "/api/admin/offices";
      const method = editingOfficeId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: activeCompany.id,
          name: offName,
          address: offAddress,
          lat: Number(offLat),
          lng: Number(offLng),
          radius_m: Number(offRadius),
          is_primary: offPrimary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Office save failed", description: data.error, type: "error" });
        return;
      }
      toast({ title: editingOfficeId ? "Office updated" : "Office added", type: "success" });
      setOfficeModalOpen(false);
      router.refresh();
    } finally {
      setSavingOffice(false);
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSavingRules(true);
    try {
      const res = await fetch("/api/admin/rules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: activeCompany.id,
          ...currentRules,
          allowed_radius_m: Number(currentRules.allowed_radius_m),
          max_gps_accuracy_m: Number(currentRules.max_gps_accuracy_m),
          grace_period_minutes: Number(currentRules.grace_period_minutes),
          half_day_threshold_minutes: Number(currentRules.half_day_threshold_minutes),
          min_full_day_hours: Number(currentRules.min_full_day_hours),
          min_half_day_hours: Number(currentRules.min_half_day_hours),
          checkin_earliest_minutes_before: Number(currentRules.checkin_earliest_minutes_before),
          checkin_latest_minutes_after: Number(currentRules.checkin_latest_minutes_after),
          session_timeout_minutes: Number(currentRules.session_timeout_minutes),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Rules save failed", description: data.error, type: "error" });
        return;
      }
      toast({ title: "Company rules updated", type: "success" });
      setRulesDraft({});
      router.refresh();
    } finally {
      setSavingRules(false);
    }
  };

  const openCreateShift = () => {
    setEditingShiftId(null);
    setShiftName("");
    setShiftStart("09:00");
    setShiftEnd("18:00");
    setShiftOvernight(false);
    setShiftGrace("15");
    setShiftDefault(false);
    setShiftModalOpen(true);
  };

  const openEditShift = (sh: Shift) => {
    setEditingShiftId(sh.id);
    setShiftName(sh.name);
    setShiftStart(sh.start_time.slice(0, 5));
    setShiftEnd(sh.end_time.slice(0, 5));
    setShiftOvernight(Boolean(sh.is_overnight));
    setShiftGrace(sh.grace_minutes !== null && sh.grace_minutes !== undefined ? String(sh.grace_minutes) : "");
    setShiftDefault(Boolean(sh.is_default));
    setShiftModalOpen(true);
  };

  const handleSaveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSavingShift(true);
    try {
      const payload = {
        company_id: activeCompany.id,
        name: shiftName,
        start_time: shiftStart,
        end_time: shiftEnd,
        is_overnight: shiftOvernight,
        grace_minutes: shiftGrace ? Number(shiftGrace) : null,
        is_default: shiftDefault,
      };
      const res = editingShiftId
        ? await fetch(`/api/admin/shifts/${editingShiftId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/admin/shifts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Shift error", description: data.error, type: "error" });
        return;
      }
      toast({
        title: editingShiftId ? "Shift updated" : "Shift created",
        type: "success",
      });
      setShiftModalOpen(false);
      setEditingShiftId(null);
      setShiftName("");
      router.refresh();
    } finally {
      setSavingShift(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const endpoint =
      deleteTarget.type === "company"
        ? `/api/admin/companies/${deleteTarget.id}`
        : deleteTarget.type === "office"
          ? `/api/admin/offices/${deleteTarget.id}`
          : `/api/admin/shifts/${deleteTarget.id}`;

    const res = await fetch(endpoint, { method: "DELETE" });
    if (res.ok) {
      toast({ title: `${deleteTarget.type} deleted`, type: "info" });
      setDeleteTarget(null);
      router.refresh();
    } else {
      const data = await res.json();
      toast({ title: "Delete failed", description: data.error, type: "error" });
    }
  };

  const toggleOffDay = (day: number) => {
    const existing = currentRules.weekly_off_days;
    const next = existing.includes(day) ? existing.filter((d) => d !== day) : [...existing, day];
    setRulesDraft((prev) => ({ ...prev, weekly_off_days: next }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Companies, Offices & Rules</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure multi-company separation, interactive geofences, working rules, and shifts
          </p>
        </div>
        {isSuperAdmin && (
          <Button onClick={() => openCompanyModal()}>
            <Plus className="h-4 w-4" />
            New Company
          </Button>
        )}
      </div>

      {/* Company Tabs */}
      <div className="flex flex-wrap gap-2">
        {companies.map((comp) => (
          <button
            key={comp.id}
            type="button"
            onClick={() => {
              setSelectedId(comp.id);
              setRulesDraft({});
            }}
            className={`flex items-center gap-2 rounded-2xl border px-4 py-2 text-xs font-bold transition cursor-pointer ${
              activeCompany?.id === comp.id
                ? "brand-gradient border-transparent text-white shadow-md"
                : "glass-card text-slate-700 hover:border-indigo-500/40 dark:text-slate-200"
            }`}
          >
            <Building2 className="h-4 w-4" />
            {comp.name}
          </button>
        ))}
      </div>

      {activeCompany && (
        <div className="space-y-6">
          {/* Company Header Card */}
          <GlassCard className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              {activeCompany.logo_url ? (
                <img
                  src={activeCompany.logo_url}
                  alt={activeCompany.name}
                  className="h-14 w-14 rounded-2xl object-cover ring-2 ring-indigo-500/30"
                />
              ) : (
                <div className="brand-gradient flex h-14 w-14 items-center justify-center rounded-2xl text-white">
                  <Building2 className="h-7 w-7" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold">{activeCompany.name}</h2>
                  <Badge tone="info">{activeCompany.timezone}</Badge>
                </div>
                <p className="text-xs text-slate-500">{activeCompany.address || "No address set"}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => openCompanyModal(activeCompany)}>
                Edit Company
              </Button>
              {isSuperAdmin && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() =>
                    setDeleteTarget({ type: "company", id: activeCompany.id, name: activeCompany.name })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </GlassCard>

          {/* Offices / Geofences */}
          <GlassCard>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-indigo-500" />
                <h3 className="text-base font-bold">Office Locations & Geofences</h3>
              </div>
              <Button size="sm" onClick={() => openOfficeModal()}>
                <Plus className="h-4 w-4" />
                Add Office
              </Button>
            </div>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {activeCompany.offices.map((off) => (
                <div
                  key={off.id}
                  className="rounded-2xl border border-slate-200/70 bg-white/50 p-4 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold">{off.name}</p>
                      <p className="text-[11px] text-slate-500">{off.address || "—"}</p>
                    </div>
                    {off.is_primary && <Badge tone="success">Primary</Badge>}
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-indigo-500">
                    {off.lat.toFixed(5)}, {off.lng.toFixed(5)} · Radius {off.radius_m} m
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Button variant="secondary" size="sm" onClick={() => openOfficeModal(off)}>
                      Edit Map Pin
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget({ type: "office", id: off.id, name: off.name })}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          {/* Working Rules & Shifts */}
          <div className="grid gap-6 lg:grid-cols-12">
            <GlassCard className="lg:col-span-7">
              <div className="mb-4 flex items-center gap-2">
                <Settings2 className="h-4 w-4 text-indigo-500" />
                <h3 className="text-base font-bold">Attendance & Anti-Spoofing Rules</h3>
              </div>
              <form onSubmit={handleSaveRules} className="space-y-4 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold">Default Radius (m)</label>
                    <Input
                      type="number"
                      min={10}
                      max={5000}
                      value={currentRules.allowed_radius_m}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, allowed_radius_m: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Max GPS Accuracy (m)</label>
                    <Input
                      type="number"
                      min={5}
                      max={500}
                      value={currentRules.max_gps_accuracy_m}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, max_gps_accuracy_m: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Grace Period (mins)</label>
                    <Input
                      type="number"
                      min={0}
                      max={180}
                      value={currentRules.grace_period_minutes}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, grace_period_minutes: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Half-Day Threshold (late mins)</label>
                    <Input
                      type="number"
                      min={15}
                      max={720}
                      value={currentRules.half_day_threshold_minutes}
                      onChange={(e) =>
                        setRulesDraft((p) => ({
                          ...p,
                          half_day_threshold_minutes: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Min Full-Day Hours</label>
                    <Input
                      type="number"
                      step="0.5"
                      min={1}
                      max={24}
                      value={currentRules.min_full_day_hours}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, min_full_day_hours: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Min Half-Day Hours</label>
                    <Input
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={12}
                      value={currentRules.min_half_day_hours}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, min_half_day_hours: Number(e.target.value) }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Check-In Earliest Before (mins)</label>
                    <Input
                      type="number"
                      min={0}
                      max={720}
                      value={currentRules.checkin_earliest_minutes_before}
                      onChange={(e) =>
                        setRulesDraft((p) => ({
                          ...p,
                          checkin_earliest_minutes_before: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Check-In Latest After (mins)</label>
                    <Input
                      type="number"
                      min={15}
                      max={720}
                      value={currentRules.checkin_latest_minutes_after}
                      onChange={(e) =>
                        setRulesDraft((p) => ({
                          ...p,
                          checkin_latest_minutes_after: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Session Timeout (mins)</label>
                    <Input
                      type="number"
                      min={5}
                      max={1440}
                      value={currentRules.session_timeout_minutes}
                      onChange={(e) =>
                        setRulesDraft((p) => ({
                          ...p,
                          session_timeout_minutes: Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold">Payroll Currency</label>
                    <Select
                      value={currentRules.salary_currency}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, salary_currency: e.target.value }))
                      }
                    >
                      <option value="PKR">PKR (Rs)</option>
                      <option value="USD">USD ($)</option>
                      <option value="AED">AED</option>
                      <option value="SAR">SAR</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="EUR">EUR (€)</option>
                    </Select>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 font-semibold">Weekly Off Days</p>
                  <div className="flex flex-wrap gap-1.5">
                    {DAYS.map((dayName, idx) => {
                      const active = currentRules.weekly_off_days.includes(idx);
                      return (
                        <button
                          key={dayName}
                          type="button"
                          onClick={() => toggleOffDay(idx)}
                          className={`rounded-xl border px-3 py-1.5 font-semibold transition cursor-pointer ${
                            active
                              ? "brand-gradient border-transparent text-white"
                              : "border-slate-300/70 bg-white/50 dark:border-slate-700 dark:bg-slate-900/50"
                          }`}
                        >
                          {dayName}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2.5 font-medium">
                    <input
                      type="checkbox"
                      checked={currentRules.allow_checkout_anywhere}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, allow_checkout_anywhere: e.target.checked }))
                      }
                    />
                    Allow check-out from outside office geofence
                  </label>
                  <label className="flex items-center gap-2.5 font-medium">
                    <input
                      type="checkbox"
                      checked={currentRules.allow_multiple_sessions}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, allow_multiple_sessions: e.target.checked }))
                      }
                    />
                    Allow multiple check-in / check-out sessions per day
                  </label>
                  <label className="flex items-center gap-2.5 font-medium">
                    <input
                      type="checkbox"
                      checked={currentRules.require_device_binding}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, require_device_binding: e.target.checked }))
                      }
                    />
                    Enforce one bound device per employee (anti-buddy-punching)
                  </label>
                  <label className="flex items-center gap-2.5 font-medium text-indigo-600 dark:text-cyan-300">
                    <input
                      type="checkbox"
                      checked={currentRules.show_salary_to_manager}
                      onChange={(e) =>
                        setRulesDraft((p) => ({ ...p, show_salary_to_manager: e.target.checked }))
                      }
                    />
                    Show employee salary & calculated pay to Managers (uncheck to hide from Managers)
                  </label>
                </div>

                <Button type="submit" disabled={savingRules}>
                  <Save className="h-4 w-4" />
                  {savingRules ? "Saving..." : "Save Rules"}
                </Button>
              </form>
            </GlassCard>

            {/* Shifts */}
            <GlassCard className="lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-indigo-500" />
                  <h3 className="text-base font-bold">Shifts</h3>
                </div>
                <Button size="sm" onClick={openCreateShift}>
                  <Plus className="h-4 w-4" />
                  Add Shift
                </Button>
              </div>
              <div className="space-y-2.5">
                {activeCompany.shifts.map((sh) => (
                  <div
                    key={sh.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-white/50 p-3 text-xs dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="font-bold">{sh.name}</p>
                        {sh.is_default && <Badge tone="info">Default</Badge>}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {formatClockTime12h(sh.start_time)} – {formatClockTime12h(sh.end_time)}
                        {sh.is_overnight ? " (Overnight)" : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditShift(sh)}
                        title="Edit Shift"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget({ type: "shift", id: sh.id, name: sh.name })}
                        title="Delete Shift"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        </div>
      )}

      {/* Company Modal */}
      <Modal
        open={companyModalOpen}
        onClose={() => setCompanyModalOpen(false)}
        title={editingCompany ? "Edit Company" : "Create Company"}
        size="lg"
      >
        <form onSubmit={handleSaveCompany} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Company Name</label>
              <Input required value={compName} onChange={(e) => setCompName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Timezone</label>
              <Select value={compTimezone} onChange={(e) => setCompTimezone(e.target.value)}>
                <option value="Asia/Karachi">Asia/Karachi (PKT UTC+5)</option>
                <option value="Asia/Dubai">Asia/Dubai (GST UTC+4)</option>
                <option value="Asia/Riyadh">Asia/Riyadh (AST UTC+3)</option>
                <option value="Europe/London">Europe/London</option>
                <option value="America/New_York">America/New_York</option>
                <option value="UTC">UTC</option>
              </Select>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Address</label>
              <Input value={compAddress} onChange={(e) => setCompAddress(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold">Logo URL or Upload Image</label>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input
                  placeholder="https://... or choose file"
                  value={compLogo}
                  onChange={(e) => setCompLogo(e.target.value)}
                  className="flex-1"
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleLogoFile(e.target.files?.[0])}
                  className="block shrink-0 text-xs text-slate-500"
                />
              </div>
            </div>
          </div>
          <Button type="submit" disabled={savingComp} className="w-full">
            {savingComp ? "Saving..." : "Save Company"}
          </Button>
        </form>
      </Modal>

      {/* Office Map Picker Modal */}
      <Modal
        open={officeModalOpen}
        onClose={() => setOfficeModalOpen(false)}
        title={editingOfficeId ? "Edit Office Geofence" : "Add Office Geofence"}
        description="Click anywhere on the OpenStreetMap or use your live GPS to set the office center."
        size="xl"
      >
        <form onSubmit={handleSaveOffice} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-2 lg:col-span-7">
              <DynamicOfficePicker
                lat={offLat}
                lng={offLng}
                radiusM={offRadius}
                onChange={(lat, lng) => {
                  setOffLat(lat);
                  setOffLng(lng);
                }}
              />
            </div>
            <div className="flex flex-col justify-between space-y-3 lg:col-span-5">
              <div className="space-y-3">
                <div className="flex justify-end">
                  <Button type="button" variant="secondary" size="sm" onClick={useCurrentLocation}>
                    <LocateFixed className="h-3.5 w-3.5" />
                    Use my current location
                  </Button>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Office Name</label>
                  <Input
                    required
                    value={offName}
                    onChange={(e) => setOffName(e.target.value)}
                    placeholder="e.g. Kalma Chowk HQ"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Address</label>
                  <Input value={offAddress} onChange={(e) => setOffAddress(e.target.value)} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Latitude</label>
                    <Input
                      type="number"
                      step="0.000001"
                      required
                      value={offLat}
                      onChange={(e) => setOffLat(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Longitude</label>
                    <Input
                      type="number"
                      step="0.000001"
                      required
                      value={offLng}
                      onChange={(e) => setOffLng(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold">Radius (m)</label>
                    <Input
                      type="number"
                      min={10}
                      max={5000}
                      required
                      value={offRadius}
                      onChange={(e) => setOffRadius(Number(e.target.value))}
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={offPrimary}
                    onChange={(e) => setOffPrimary(e.target.checked)}
                  />
                  Primary office for this company
                </label>
              </div>
              <Button type="submit" disabled={savingOffice} className="w-full">
                {savingOffice ? "Saving..." : "Save Office Geofence"}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Shift Modal */}
      <Modal
        open={shiftModalOpen}
        onClose={() => {
          setShiftModalOpen(false);
          setEditingShiftId(null);
        }}
        title={editingShiftId ? "Edit Shift" : "Create Shift"}
        size="lg"
      >
        <form onSubmit={handleSaveShift} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Shift Name</label>
              <Input
                required
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
                placeholder="e.g. Morning Shift"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Grace Period Override (mins)</label>
              <Input
                type="number"
                min={0}
                max={180}
                value={shiftGrace}
                onChange={(e) => setShiftGrace(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Start Time (12h)</label>
              <Time12hInput value={shiftStart} onChange={setShiftStart} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">End Time (12h)</label>
              <Time12hInput value={shiftEnd} onChange={setShiftEnd} />
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shiftOvernight}
                onChange={(e) => setShiftOvernight(e.target.checked)}
              />
              Overnight / crosses midnight
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shiftDefault}
                onChange={(e) => setShiftDefault(e.target.checked)}
              />
              Default company shift
            </label>
          </div>
          <Button type="submit" disabled={savingShift} className="w-full">
            {savingShift ? "Saving..." : editingShiftId ? "Save Shift Changes" : "Create Shift"}
          </Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.type}?`}
        message={`Are you sure you want to permanently delete "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
