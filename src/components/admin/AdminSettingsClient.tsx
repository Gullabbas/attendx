"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Paintbrush,
  Palette,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  UserCog,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  GlassCard,
  Input,
  Modal,
  Select,
} from "@/components/ui/primitives";
import { useTheme } from "@/components/providers/ThemeProvider";
import { useToast } from "@/components/providers/ToastProvider";
import { canEditPlatformDesign, canManageTeamRoles, ROLE_META } from "@/lib/auth/roles";
import type { Company, PlatformSettings, Profile, UserRole } from "@/types/database";

export interface TeamMemberRow extends Profile {
  company?: { id: string; name: string } | { id: string; name: string }[] | null;
}

const COLOR_PRESETS = [
  { name: "Indigo Cyber", primary: "#4f46e5", secondary: "#7c3aed", accent: "#06b6d4" },
  { name: "Emerald Pulse", primary: "#059669", secondary: "#0d9488", accent: "#38bdf8" },
  { name: "Royal Crimson", primary: "#e11d48", secondary: "#9333ea", accent: "#f59e0b" },
  { name: "Oceanic Slate", primary: "#2563eb", secondary: "#4f46e5", accent: "#22d3ee" },
];

export function AdminSettingsClient({
  profile,
  companies,
  teamMembers,
  platformSettings,
}: {
  profile: Profile;
  companies: Company[];
  teamMembers: TeamMemberRow[];
  platformSettings: PlatformSettings;
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const isSuperAdmin = profile.role === "super_admin";
  const isPrimaryOwner = Boolean(profile.is_primary_owner);
  const canEditDesign = canEditPlatformDesign(profile.role);
  const canManageTeam = canManageTeamRoles(profile.role);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Account Credentials (Profile, ID, Email, Password)
  const [fullName, setFullName] = useState(profile.full_name);
  const [adminCode, setAdminCode] = useState(profile.employee_code || "");
  const [email, setEmail] = useState(profile.email);
  const [newPassword, setNewPassword] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);

  // Platform Graphic UI & Theme Studio (Super Admin only)
  const [uiDraft, setUiDraft] = useState<PlatformSettings>(platformSettings);
  const [savingUi, setSavingUi] = useState(false);

  // Team Member Modal
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMemberRow | null>(null);
  const [mName, setMName] = useState("");
  const [mEmail, setMEmail] = useState("");
  const [mPassword, setMPassword] = useState("TeamPass@123");
  const [mRole, setMRole] = useState<"super_admin" | "company_admin" | "manager" | "supervisor">(
    isSuperAdmin ? "company_admin" : "manager"
  );
  const [mCompanyId, setMCompanyId] = useState(companies[0]?.id || profile.company_id || "");
  const [savingMember, setSavingMember] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TeamMemberRow | null>(null);

  const handleAccountSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const payload: Record<string, string | null> = {
        full_name: fullName,
        employee_code: adminCode.trim() || null,
      };
      if (isSuperAdmin) payload.email = email;
      if (newPassword.trim()) payload.new_password = newPassword.trim();

      const res = await fetch("/api/admin/account", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Update failed", description: data.error, type: "error" });
        return;
      }
      toast({
        title: "Account updated",
        description: "Your profile, ID, and credentials are saved.",
        type: "success",
      });
      setNewPassword("");
      router.refresh();
    } finally {
      setSavingAccount(false);
    }
  };

  const handleLogoUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setUiDraft((p) => ({ ...p, logo_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePlatformUi = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingUi(true);
    try {
      const res = await fetch("/api/admin/platform", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(uiDraft),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Design save failed", description: data.error, type: "error" });
        return;
      }
      toast({
        title: "Graphic UI & Theme updated",
        description: "Changes are live across the entire platform.",
        type: "success",
      });
      router.refresh();
    } finally {
      setSavingUi(false);
    }
  };

  const openCreateMember = () => {
    setEditingMember(null);
    setMName("");
    setMEmail("");
    setMPassword("TeamPass@123");
    setMRole(isSuperAdmin ? "company_admin" : "manager");
    setMCompanyId(companies[0]?.id || profile.company_id || "");
    setTeamModalOpen(true);
  };

  const openEditMember = (member: TeamMemberRow) => {
    setEditingMember(member);
    setMName(member.full_name);
    setMEmail(member.email);
    setMPassword("");
    setMRole(
      member.role === "super_admin" ||
        member.role === "company_admin" ||
        member.role === "manager" ||
        member.role === "supervisor"
        ? member.role
        : "supervisor"
    );
    setMCompanyId(member.company_id || (member.role === "manager" ? "" : companies[0]?.id || ""));
    setTeamModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMember(true);
    try {
      const resolvedCompanyId =
        mRole === "super_admin"
          ? null
          : mRole === "manager"
            ? isSuperAdmin
              ? mCompanyId || null
              : profile.company_id
            : isSuperAdmin
              ? mCompanyId
              : profile.company_id;

      if (editingMember) {
        const res = await fetch(`/api/admin/team/${editingMember.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: mName,
            email: mEmail,
            role: mRole,
            company_id: resolvedCompanyId,
            reset_password: mPassword.trim() || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast({ title: "Update failed", description: data.error, type: "error" });
          return;
        }
        toast({ title: "Team member updated", type: "success" });
      } else {
        const res = await fetch("/api/admin/team", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: mName,
            email: mEmail,
            temporary_password: mPassword,
            role: mRole,
            company_id: resolvedCompanyId,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast({ title: "Create failed", description: data.error, type: "error" });
          return;
        }
        toast({
          title: `${ROLE_META[mRole].shortLabel} created`,
          description: `${mEmail} can sign in immediately.`,
          type: "success",
        });
      }
      setTeamModalOpen(false);
      router.refresh();
    } finally {
      setSavingMember(false);
    }
  };

  const toggleMemberStatus = async (member: TeamMemberRow) => {
    const nextStatus = member.status === "active" ? "inactive" : "active";
    const res = await fetch(`/api/admin/team/${member.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Action blocked", description: data.error, type: "error" });
      return;
    }
    toast({ title: `Account marked ${nextStatus}`, type: "info" });
    router.refresh();
  };

  const handleDeleteMember = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/team/${deleteTarget.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Delete blocked", description: data.error, type: "error" });
      return;
    }
    toast({ title: "Team member removed", type: "info" });
    setDeleteTarget(null);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Settings, Design Studio & Access</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Manage your profile, ID & credentials, platform graphic UI/theme, and multi-company team roles
        </p>
      </div>

      {/* Account & Theme Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <GlassCard interactive className="min-w-0 space-y-4 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-indigo-500" />
            <h2 className="text-base font-bold">Account Overview & Theme</h2>
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Current Name</p>
              <p className="truncate font-semibold">{profile.full_name}</p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Admin / Staff ID</p>
              <p className="truncate font-mono font-semibold">{profile.employee_code || "—"}</p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Login Email</p>
              <p className="truncate font-semibold">{profile.email}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Role</p>
              <div className="mt-1 flex flex-wrap gap-1">
                <Badge tone="violet">{ROLE_META[profile.role]?.shortLabel || profile.role}</Badge>
                {profile.is_primary_owner && (
                  <Badge tone="success">
                    <Lock className="h-3 w-3" />
                    Primary Owner
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <div className="mb-2 flex items-center gap-2">
              <Palette className="h-4 w-4 text-cyan-500" />
              <span className="text-xs font-bold">Personal Display Mode</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={theme === "light" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setTheme("light")}
              >
                Light Glass
              </Button>
              <Button
                variant={theme === "dark" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setTheme("dark")}
              >
                Dark Obsidian
              </Button>
            </div>
          </div>
        </GlassCard>

        <GlassCard interactive className="min-w-0 lg:col-span-7">
          <div className="mb-4 flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-500" />
            <h2 className="text-base font-bold">
              {isPrimaryOwner
                ? "Update Super Admin Profile, ID, Email & Password"
                : isSuperAdmin
                  ? "Update Profile, ID & Email"
                  : "Update Profile & Staff ID"}
            </h2>
          </div>
          <form onSubmit={handleAccountSave} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Full Name</label>
                <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Admin / Staff ID</label>
                <Input
                  placeholder="e.g. OWNER-001"
                  value={adminCode}
                  onChange={(e) => setAdminCode(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {isSuperAdmin ? "Login Email" : "Login Email (Managed by Admin)"}
                </label>
                <Input
                  type="email"
                  required
                  disabled={!isSuperAdmin}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              {isPrimaryOwner ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    New Password (optional)
                  </label>
                  <Input
                    type="password"
                    minLength={8}
                    placeholder="Min 8 chars, 1 uppercase, 1 number"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </div>
              ) : (
                <div className="flex items-center rounded-xl border border-slate-200/70 bg-slate-50/70 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
                  Self-service password resets are disabled. Contact the{" "}
                  <strong className="mx-1 text-slate-800 dark:text-slate-200">
                    Main Super Admin
                  </strong>{" "}
                  to reset your password.
                </div>
              )}
            </div>
            <Button type="submit" disabled={savingAccount}>
              {savingAccount ? "Saving..." : "Save Profile & Credentials"}
            </Button>
          </form>
        </GlassCard>
      </div>

      {/* Super Admin Only: Graphic UI, Theme & Design Studio */}
      {canEditDesign && (
        <GlassCard interactive>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Paintbrush className="h-5 w-5 text-indigo-500" />
              <div>
                <h2 className="text-base font-bold">Platform Graphic UI & Theme Studio</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Customize global SaaS branding, color palette, 3D glass depth, and login visuals
                </p>
              </div>
            </div>
            <Badge tone="violet">
              <Sparkles className="h-3 w-3" />
              Super Admin Exclusive
            </Badge>
          </div>

          <form onSubmit={handleSavePlatformUi} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Product Name</label>
                <Input
                  required
                  value={uiDraft.app_name}
                  onChange={(e) => setUiDraft((p) => ({ ...p, app_name: e.target.value }))}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">Tagline</label>
                <Input
                  required
                  value={uiDraft.tagline}
                  onChange={(e) => setUiDraft((p) => ({ ...p, tagline: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Platform Logo URL or Upload</label>
                <Input
                  placeholder="https://... or upload image"
                  value={uiDraft.logo_url || ""}
                  onChange={(e) => setUiDraft((p) => ({ ...p, logo_url: e.target.value }))}
                />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleLogoUpload(e.target.files?.[0])}
                  className="mt-2 block text-xs text-slate-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Color Presets</label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        setUiDraft((p) => ({
                          ...p,
                          primary_color: preset.primary,
                          secondary_color: preset.secondary,
                          accent_color: preset.accent,
                        }))
                      }
                      className="flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white/70 px-2.5 py-1.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900/70 cursor-pointer"
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{
                          background: `linear-gradient(135deg, ${preset.primary}, ${preset.accent})`,
                        }}
                      />
                      {preset.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-semibold">Primary Color</label>
                <Input
                  type="color"
                  value={uiDraft.primary_color}
                  onChange={(e) => setUiDraft((p) => ({ ...p, primary_color: e.target.value }))}
                  className="h-10 p-1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Secondary Color</label>
                <Input
                  type="color"
                  value={uiDraft.secondary_color}
                  onChange={(e) => setUiDraft((p) => ({ ...p, secondary_color: e.target.value }))}
                  className="h-10 p-1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Accent Color</label>
                <Input
                  type="color"
                  value={uiDraft.accent_color}
                  onChange={(e) => setUiDraft((p) => ({ ...p, accent_color: e.target.value }))}
                  className="h-10 p-1"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Default Theme</label>
                <Select
                  value={uiDraft.default_theme}
                  onChange={(e) =>
                    setUiDraft((p) => ({
                      ...p,
                      default_theme: e.target.value as "light" | "dark" | "system",
                    }))
                  }
                >
                  <option value="dark">Dark Obsidian</option>
                  <option value="light">Light Glass</option>
                  <option value="system">System Auto</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Glass Intensity</label>
                <Select
                  value={uiDraft.glass_intensity}
                  onChange={(e) =>
                    setUiDraft((p) => ({
                      ...p,
                      glass_intensity: e.target.value as "subtle" | "balanced" | "intense",
                    }))
                  }
                >
                  <option value="subtle">Subtle Blur</option>
                  <option value="balanced">Balanced Glass</option>
                  <option value="intense">Deep Frost</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Login Visual</label>
                <Select
                  value={uiDraft.login_bg_style}
                  onChange={(e) =>
                    setUiDraft((p) => ({
                      ...p,
                      login_bg_style: e.target.value as "mesh" | "aurora" | "minimal",
                    }))
                  }
                >
                  <option value="mesh">3D Floating Mesh</option>
                  <option value="aurora">Soft Aurora</option>
                  <option value="minimal">Clean Minimal</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Dashboard UI Look</label>
                <Select
                  value={uiDraft.dashboard_style || "crystal_gloss"}
                  onChange={(e) =>
                    setUiDraft((p) => ({
                      ...p,
                      dashboard_style: e.target.value as "crystal_gloss" | "classic_glass",
                    }))
                  }
                >
                  <option value="crystal_gloss">Crystal Glossy 3D</option>
                  <option value="classic_glass">Classic Glass</option>
                </Select>
              </div>
            </div>

            <div className="flex flex-wrap gap-5 text-xs">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={uiDraft.enable_3d_effects}
                  onChange={(e) =>
                    setUiDraft((p) => ({ ...p, enable_3d_effects: e.target.checked }))
                  }
                />
                Enable 3D Perspective & Depth Hover Effects
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={uiDraft.enable_animations}
                  onChange={(e) =>
                    setUiDraft((p) => ({ ...p, enable_animations: e.target.checked }))
                  }
                />
                Enable Motion Animations
              </label>
            </div>

            <Button type="submit" disabled={savingUi}>
              <Paintbrush className="h-4 w-4" />
              {savingUi ? "Applying Design..." : "Save & Apply Global Design"}
            </Button>
          </form>
        </GlassCard>
      )}

      {/* Role Definitions + Team Management (Super Admin & Company Admin) */}
      {canManageTeam && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {(["super_admin", "company_admin", "manager", "supervisor"] as UserRole[]).map(
              (rKey) => {
                const info = ROLE_META[rKey];
                return (
                  <GlassCard key={rKey} interactive className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold">{info.label}</h3>
                      <UserCog className="h-4 w-4 shrink-0 text-indigo-500" />
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {info.description}
                    </p>
                    <ul className="mt-3 space-y-1 text-[11px]">
                      {info.permissions.map((perm) => (
                        <li key={perm} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          <span>{perm}</span>
                        </li>
                      ))}
                    </ul>
                  </GlassCard>
                );
              }
            )}
          </div>

          <GlassCard>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-500" />
                <div>
                  <h2 className="text-base font-bold">
                    {isSuperAdmin
                      ? "Super Admins, Company Admins, Managers & Supervisors"
                      : "Company Managers & Supervisors"}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isSuperAdmin
                      ? "Add new Super Admins (removable) or per-company Admins, Managers & Supervisors. Primary Owner cannot be removed."
                      : "Manage Managers and Supervisors inside your assigned company."}
                  </p>
                </div>
              </div>
              <Button size="sm" onClick={openCreateMember}>
                <Plus className="h-4 w-4" />
                {isSuperAdmin ? "Add Super Admin / Staff" : "Add Manager / Supervisor"}
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200/70 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 pr-4">Name & Email</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Company Scope</th>
                    <th className="py-2.5 pr-4">Password</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                  {teamMembers.map((m) => {
                    const comp = Array.isArray(m.company) ? m.company[0] : m.company;
                    const isSelf = m.id === profile.id;
                    const isLockedPrimary = Boolean(m.is_primary_owner);
                    return (
                      <tr key={m.id}>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold">
                              {m.full_name} {isSelf && <span className="text-indigo-500">(You)</span>}
                            </p>
                            {isLockedPrimary && (
                              <Badge tone="success">
                                <Lock className="h-2.5 w-2.5" />
                                Primary Owner
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">{m.email}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge
                            tone={
                              m.role === "super_admin"
                                ? "violet"
                                : m.role === "company_admin"
                                  ? "success"
                                  : m.role === "manager"
                                    ? "info"
                                    : "warning"
                            }
                          >
                            {ROLE_META[m.role]?.shortLabel || m.role}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">
                          {m.company_id ? comp?.name || "Assigned Company" : "All Companies"}
                        </td>
                        <td className="py-3 pr-4">
                          {m.stored_password ? (
                            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white/70 px-2 py-1 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-800/70">
                              <span>{revealedIds[m.id] ? m.stored_password : "••••••••"}</span>
                              <button
                                type="button"
                                aria-label={revealedIds[m.id] ? "Hide password" : "Reveal password"}
                                onClick={() =>
                                  setRevealedIds((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                                }
                                className="text-slate-400 hover:text-indigo-500 cursor-pointer"
                              >
                                {revealedIds[m.id] ? (
                                  <EyeOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label="Copy password"
                                onClick={() => {
                                  navigator.clipboard.writeText(m.stored_password || "");
                                  toast({ title: "Password copied", type: "info" });
                                }}
                                className="text-slate-400 hover:text-indigo-500 cursor-pointer"
                              >
                                <Copy className="h-3 w-3" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400">
                              {isLockedPrimary && !isPrimaryOwner ? "Protected" : "Set/Reset to view"}
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={m.status === "active" ? "success" : "danger"}>
                            {m.status}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1">
                            {!isLockedPrimary && (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openEditMember(m)}
                              >
                                Edit
                              </Button>
                            )}
                            {!isSelf && !isLockedPrimary && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => toggleMemberStatus(m)}
                                >
                                  {m.status === "active" ? "Deactivate" : "Activate"}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setDeleteTarget(m)}
                                  title="Delete member"
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                                </Button>
                              </>
                            )}
                            {isLockedPrimary && (
                              <span className="text-[11px] font-medium text-slate-400">
                                Protected
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </>
      )}

      {/* Add / Edit Team Member Modal */}
      <Modal
        open={teamModalOpen}
        onClose={() => setTeamModalOpen(false)}
        title={editingMember ? `Edit ${editingMember.full_name}` : "Add Portal Team Account"}
        size="lg"
      >
        <form onSubmit={handleSaveMember} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold">Full Name</label>
              <Input required value={mName} onChange={(e) => setMName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Email Address</label>
              <Input
                type="email"
                required
                value={mEmail}
                onChange={(e) => setMEmail(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Role</label>
              <Select
                value={mRole}
                onChange={(e) =>
                  setMRole(
                    e.target.value as "super_admin" | "company_admin" | "manager" | "supervisor"
                  )
                }
              >
                {isSuperAdmin && (
                  <>
                    <option value="super_admin">Super Admin — Full Product Access (Removable)</option>
                    <option value="company_admin">Company Admin — Full Access for Assigned Company</option>
                  </>
                )}
                <option value="manager">Manager — Employees &amp; Calculated Salary (If Enabled)</option>
                <option value="supervisor">
                  Supervisor — Assigned Company Monthly Graph &amp; Details Only
                </option>
              </Select>
            </div>
            {isSuperAdmin && mRole !== "super_admin" && (
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {mRole === "manager" ? "Company Scope" : "Assigned Company"}
                </label>
                <Select
                  required={mRole !== "manager"}
                  value={mCompanyId}
                  onChange={(e) => setMCompanyId(e.target.value)}
                >
                  {mRole === "manager" && <option value="">All Companies (Global Manager)</option>}
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {(!editingMember || isPrimaryOwner || (profile.role === "company_admin" && editingMember.id !== profile.id)) && (
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">
                  {editingMember
                    ? "Reset Password (optional, min 8 chars)"
                    : "Temporary Password (min 8 chars — prompt change on 1st login)"}
                </label>
                <Input
                  type="password"
                  required={!editingMember}
                  minLength={editingMember ? undefined : 8}
                  value={mPassword}
                  onChange={(e) => setMPassword(e.target.value)}
                />
              </div>
            )}
          </div>
          <Button type="submit" disabled={savingMember} className="w-full">
            {savingMember
              ? "Saving..."
              : editingMember
                ? "Save Changes"
                : "Create Account"}
          </Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Remove Team Member?"
        message={`Permanently delete ${deleteTarget?.full_name} (${deleteTarget?.email})?`}
        confirmLabel="Delete"
        danger
        onConfirm={handleDeleteMember}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
