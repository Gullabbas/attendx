"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  KeyRound,
  Palette,
  Plus,
  Shield,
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
import { ROLE_META } from "@/lib/auth/roles";
import type { Company, Profile, UserRole } from "@/types/database";

export interface TeamMemberRow extends Profile {
  company?: { id: string; name: string } | { id: string; name: string }[] | null;
}

export function AdminSettingsClient({
  profile,
  companies,
  teamMembers,
}: {
  profile: Profile;
  companies: Company[];
  teamMembers: TeamMemberRow[];
}) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();

  const isSuperAdmin = profile.role === "super_admin";

  // Main Account (Email + Name + Password)
  const [fullName, setFullName] = useState(profile.full_name);
  const [email, setEmail] = useState(profile.email);
  const [newPassword, setNewPassword] = useState("");
  const [savingAccount, setSavingAccount] = useState(false);

  // Team Member Modal (Add / Edit Admin, Manager, Supervisor)
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMemberRow | null>(null);
  const [mName, setMName] = useState("");
  const [mEmail, setMEmail] = useState("");
  const [mPassword, setMPassword] = useState("TeamPass@123");
  const [mRole, setMRole] = useState<"super_admin" | "manager" | "supervisor">("manager");
  const [mCompanyId, setMCompanyId] = useState(companies[0]?.id || "");
  const [savingMember, setSavingMember] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<TeamMemberRow | null>(null);

  const handleAccountSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const payload: Record<string, string> = { full_name: fullName };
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
        title: "Account credentials updated",
        description: "Your updated email/password are active immediately.",
        type: "success",
      });
      setNewPassword("");
      router.refresh();
    } finally {
      setSavingAccount(false);
    }
  };

  const openCreateMember = () => {
    setEditingMember(null);
    setMName("");
    setMEmail("");
    setMPassword("TeamPass@123");
    setMRole("manager");
    setMCompanyId(companies[0]?.id || "");
    setTeamModalOpen(true);
  };

  const openEditMember = (member: TeamMemberRow) => {
    setEditingMember(member);
    setMName(member.full_name);
    setMEmail(member.email);
    setMPassword("");
    setMRole(
      member.role === "super_admin" || member.role === "manager" || member.role === "supervisor"
        ? member.role
        : "supervisor"
    );
    setMCompanyId(member.company_id || companies[0]?.id || "");
    setTeamModalOpen(true);
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMember(true);
    try {
      if (editingMember) {
        const res = await fetch(`/api/admin/team/${editingMember.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            full_name: mName,
            email: mEmail,
            role: mRole,
            company_id: mRole === "supervisor" ? mCompanyId : null,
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
            company_id: mRole === "supervisor" ? mCompanyId : null,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast({ title: "Create failed", description: data.error, type: "error" });
          return;
        }
        toast({
          title: `${ROLE_META[mRole].shortLabel} added`,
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
    if (res.ok) {
      toast({ title: `Account marked ${nextStatus}`, type: "info" });
      router.refresh();
    }
  };

  const handleDeleteMember = async () => {
    if (!deleteTarget) return;
    const res = await fetch(`/api/admin/team/${deleteTarget.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Delete failed", description: data.error, type: "error" });
      return;
    }
    toast({ title: "Team member removed", type: "info" });
    setDeleteTarget(null);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Settings & Access Control</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Update your login credentials, theme appearance, and manage Admin, Manager, and Supervisor roles
        </p>
      </div>

      {/* Account & Theme Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <GlassCard interactive className="min-w-0 space-y-4 lg:col-span-5">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-indigo-500" />
            <h2 className="text-base font-bold">Your Profile & Appearance</h2>
          </div>
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Current Name</p>
              <p className="truncate font-semibold">{profile.full_name}</p>
            </div>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Login Email</p>
              <p className="truncate font-semibold">{profile.email}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Assigned Role</p>
              <Badge tone="violet" className="mt-1">
                {ROLE_META[profile.role]?.shortLabel || profile.role}
              </Badge>
            </div>
            <div>
              <p className="text-xs text-slate-500">System Timezone</p>
              <p className="font-semibold">Asia/Karachi</p>
            </div>
          </div>

          <div className="border-t border-slate-200/70 pt-4 dark:border-slate-800">
            <div className="mb-2 flex items-center gap-2">
              <Palette className="h-4 w-4 text-cyan-500" />
              <span className="text-xs font-bold">Theme Preference</span>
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
              {isSuperAdmin ? "Change Main Admin Email & Password" : "Change Account Password"}
            </h2>
          </div>
          <form onSubmit={handleAccountSave} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">Full Name</label>
                <Input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  {isSuperAdmin ? "Main Admin Login Email" : "Login Email (Managed by Admin)"}
                </label>
                <Input
                  type="email"
                  required
                  disabled={!isSuperAdmin}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">
                New Password (leave blank to keep current password)
              </label>
              <Input
                type="password"
                minLength={8}
                placeholder="Min 8 chars, 1 uppercase, 1 number"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={savingAccount}>
              {savingAccount ? "Saving..." : "Save Credentials"}
            </Button>
          </form>
        </GlassCard>
      </div>

      {/* Role Definitions + Team Management (Super Admin only) */}
      {isSuperAdmin && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            {(["super_admin", "manager", "supervisor"] as UserRole[]).map((rKey) => {
              const info = ROLE_META[rKey];
              return (
                <GlassCard key={rKey} interactive className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold">{info.label}</h3>
                    <UserCog className="h-4 w-4 text-indigo-500" />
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
            })}
          </div>

          <GlassCard>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-indigo-500" />
                <div>
                  <h2 className="text-base font-bold">Admins, Managers & Supervisors</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Add additional Admins, cross-company Managers, or company-assigned Supervisors
                  </p>
                </div>
              </div>
              <Button size="sm" onClick={openCreateMember}>
                <Plus className="h-4 w-4" />
                Add Admin / Manager / Supervisor
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200/70 text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 pr-4">Name & Email</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">Company Scope</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/50 dark:divide-slate-800/70">
                  {teamMembers.map((m) => {
                    const comp = Array.isArray(m.company) ? m.company[0] : m.company;
                    const isSelf = m.id === profile.id;
                    return (
                      <tr key={m.id}>
                        <td className="py-3 pr-4">
                          <p className="font-bold">
                            {m.full_name} {isSelf && <span className="text-indigo-500">(You)</span>}
                          </p>
                          <p className="text-[11px] text-slate-500">{m.email}</p>
                        </td>
                        <td className="py-3 pr-4">
                          <Badge
                            tone={
                              m.role === "super_admin"
                                ? "violet"
                                : m.role === "manager"
                                  ? "info"
                                  : "warning"
                            }
                          >
                            {ROLE_META[m.role]?.shortLabel || m.role}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4">
                          {m.role === "supervisor"
                            ? comp?.name || "Assigned Company"
                            : "All Companies"}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge tone={m.status === "active" ? "success" : "danger"}>
                            {m.status}
                          </Badge>
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEditMember(m)}
                            >
                              Edit
                            </Button>
                            {!isSelf && (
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
        title={
          editingMember
            ? `Edit ${editingMember.full_name}`
            : "Add Admin, Manager, or Supervisor"
        }
      >
        <form onSubmit={handleSaveMember} className="space-y-3.5">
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
                setMRole(e.target.value as "super_admin" | "manager" | "supervisor")
              }
            >
              <option value="super_admin">Admin — Complete System Access</option>
              <option value="manager">Manager — All Companies + Add/Remove Employees</option>
              <option value="supervisor">
                Supervisor — Assigned Company Monthly Graph & Details Only
              </option>
            </Select>
          </div>
          {mRole === "supervisor" && (
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned Company</label>
              <Select
                required
                value={mCompanyId}
                onChange={(e) => setMCompanyId(e.target.value)}
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-semibold">
              {editingMember
                ? "Reset Password (optional, min 8 chars)"
                : "Password (min 8 chars)"}
            </label>
            <Input
              type="password"
              required={!editingMember}
              minLength={editingMember ? undefined : 8}
              value={mPassword}
              onChange={(e) => setMPassword(e.target.value)}
            />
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
