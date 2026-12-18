'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Save, UserPlus, Trash2, Shield, Cloud, Upload, Palette, RotateCcw, ImageOff } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { apiFetch, uploadFileToBackend } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';

const THEME_PRESETS = [
  {
    name: 'Navy & Teal (Default)',
    primaryColor: '#0F172A',
    accentColor: '#0D9488',
    backgroundColor: '#F8FAFC',
  },
  {
    name: 'Royal Indigo & Emerald',
    primaryColor: '#1E1B4B',
    accentColor: '#059669',
    backgroundColor: '#F8FAFC',
  },
  {
    name: 'Charcoal & Warm Amber',
    primaryColor: '#18181B',
    accentColor: '#D97706',
    backgroundColor: '#FAF9F6',
  },
  {
    name: 'Deep Plum & Rose',
    primaryColor: '#3B0764',
    accentColor: '#E11D48',
    backgroundColor: '#FDF8FA',
  },
];

export default function SettingsPage() {
  const { user } = useAuth();
  const { refreshSettings, applyColors } = useTheme();
  const isAdmin = user?.role === 'ADMIN';

  const [tab, setTab] = useState<'shop' | 'users' | 'audit'>(isAdmin ? 'shop' : 'audit');
  const [settings, setSettings] = useState<any>({});
  const [cloudStatus, setCloudStatus] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'STAFF',
    phone: '',
    dateOfBirth: '',
  });

  const loadAll = useCallback(async () => {
    const [sett, logs, cloud] = await Promise.all([
      apiFetch('/settings'),
      apiFetch('/settings/audit-logs'),
      apiFetch('/upload/status'),
    ]);
    setSettings({
      ...sett,
      primaryColor: sett.primaryColor || '#0F172A',
      accentColor: sett.accentColor || '#0D9488',
      backgroundColor: sett.backgroundColor || '#F8FAFC',
    });
    setAuditLogs(logs);
    setCloudStatus(cloud);

    if (isAdmin) {
      const u = await apiFetch('/auth/users');
      setUsers(u);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const persistSettings = async (override: Record<string, any> = {}, showAlert = true) => {
    setSaving(true);
    try {
      const next = { ...settings, ...override };
      const updated = await apiFetch('/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          shopName: next.shopName,
          address: next.address,
          phone: next.phone,
          gstin: next.gstin,
          upiId: next.upiId,
          logoUrl: next.logoUrl ?? '',
          invoicePrefix: next.invoicePrefix,
          defaultGstRate: Number(next.defaultGstRate),
          primaryColor: next.primaryColor,
          accentColor: next.accentColor,
          backgroundColor: next.backgroundColor,
          auditorEmail: next.auditorEmail,
          auditorWhatsapp: next.auditorWhatsapp,
          reportSchedule: next.reportSchedule,
        }),
      });
      setSettings(updated);
      await refreshSettings();
      if (showAlert) alert('Shop settings & theme saved!');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistSettings();
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const res = await uploadFileToBackend(file, 'logos');
      setSettings((prev: any) => ({ ...prev, logoUrl: res.url }));
      await persistSettings({ logoUrl: res.url }, false);
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    setSettings((prev: any) => ({ ...prev, logoUrl: '' }));
    await persistSettings({ logoUrl: '' }, false);
  };

  const updateThemeColor = (key: 'primaryColor' | 'accentColor' | 'backgroundColor', value: string) => {
    setSettings((prev: any) => {
      const next = { ...prev, [key]: value };
      applyColors({
        primaryColor: next.primaryColor,
        accentColor: next.accentColor,
        backgroundColor: next.backgroundColor,
      });
      return next;
    });
  };

  const applyPreset = (preset: (typeof THEME_PRESETS)[0]) => {
    setSettings((prev: any) => ({
      ...prev,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      backgroundColor: preset.backgroundColor,
    }));
    applyColors(preset);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/auth/users', { method: 'POST', body: JSON.stringify(userForm) });
      setUserModalOpen(false);
      setUserForm({ name: '', email: '', password: '', role: 'STAFF', phone: '', dateOfBirth: '' });
      await loadAll();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const toggleUserActive = async (u: any) => {
    await apiFetch(`/auth/users/${u._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    await loadAll();
  };

  const handleClearDummyData = async () => {
    if (
      !confirm(
        'WARNING: This will permanently delete all sample products, categories, suppliers, customers, invoices, expenses & stock movements so you can start with live shop data. Continue?',
      )
    ) {
      return;
    }
    const res = await apiFetch('/settings/clear-dummy-data', { method: 'POST' });
    alert(res.message);
  };

  return (
    <AppShell
      title="Users, Shop Settings & Theme"
      subtitle="Customize Website Colors, Shop Logo (Add/Remove), Billing Config & RBAC Roles"
    >
      <div className="space-y-5">
        <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
          {isAdmin && (
            <>
              <button
                onClick={() => setTab('shop')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                  tab === 'shop' ? 'bg-[var(--color-primary)] text-white' : 'text-slate-600'
                }`}
              >
                Shop Profile, Logo &amp; Theme
              </button>
              <button
                onClick={() => setTab('users')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                  tab === 'users' ? 'bg-[var(--color-primary)] text-white' : 'text-slate-600'
                }`}
              >
                Role Management ({users.length})
              </button>
            </>
          )}
          <button
            onClick={() => setTab('audit')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium ${
              tab === 'audit' ? 'bg-[var(--color-primary)] text-white' : 'text-slate-600'
            }`}
          >
            Audit Logs ({auditLogs.length})
          </button>
        </div>

        {tab === 'shop' && isAdmin && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 lg:col-span-2">
              <form onSubmit={handleSaveSettings} className="space-y-5">
                <h2 className="text-sm font-bold text-[#0F172A] border-b border-slate-200 pb-2">
                  Shop Profile &amp; Billing Config
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Shop Name"
                    value={settings.shopName || ''}
                    onChange={(e) => setSettings({ ...settings, shopName: e.target.value })}
                  />
                  <Input
                    label="Phone"
                    value={settings.phone || ''}
                    onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                  />
                  <Input
                    label="GSTIN"
                    value={settings.gstin || ''}
                    onChange={(e) => setSettings({ ...settings, gstin: e.target.value })}
                  />
                  <Input
                    label="UPI ID (for POS Dynamic QR)"
                    value={settings.upiId || ''}
                    onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                  />
                  <Input
                    label="Invoice Number Prefix"
                    value={settings.invoicePrefix || ''}
                    onChange={(e) => setSettings({ ...settings, invoicePrefix: e.target.value })}
                  />
                  <Input
                    label="Default Inclusive GST Rate (%)"
                    type="number"
                    min={0}
                    max={28}
                    value={settings.defaultGstRate ?? 18}
                    onChange={(e) => setSettings({ ...settings, defaultGstRate: e.target.value })}
                  />
                </div>
                <Input
                  label="Shop Address"
                  value={settings.address || ''}
                  onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    label="Auditor Email"
                    value={settings.auditorEmail || ''}
                    onChange={(e) => setSettings({ ...settings, auditorEmail: e.target.value })}
                  />
                  <Input
                    label="Auditor WhatsApp"
                    value={settings.auditorWhatsapp || ''}
                    onChange={(e) => setSettings({ ...settings, auditorWhatsapp: e.target.value })}
                  />
                  <Select
                    label="Periodic Report Schedule"
                    value={settings.reportSchedule || 'WEEKLY'}
                    onChange={(e) => setSettings({ ...settings, reportSchedule: e.target.value })}
                  >
                    <option value="NONE">Manual Only</option>
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly</option>
                  </Select>
                </div>

                {/* Shop Logo Add / Change / Remove */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="text-xs font-bold text-[#0F172A]">
                    Shop Logo (Shown on Sidebar &amp; A4 Tax Invoices)
                  </div>
                  <div className="flex flex-wrap items-center gap-4">
                    {settings.logoUrl ? (
                      <img
                        src={settings.logoUrl}
                        alt="Shop Logo"
                        className="w-14 h-14 rounded-xl object-contain border border-slate-300 bg-white p-1"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-xl border border-dashed border-slate-300 bg-white flex items-center justify-center text-[11px] text-slate-400">
                        No Logo
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium cursor-pointer hover:bg-slate-50">
                        <Upload className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                        <span>
                          {uploadingLogo
                            ? 'Uploading...'
                            : settings.logoUrl
                            ? 'Change Logo'
                            : 'Add Shop Logo'}
                        </span>
                        <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                      </label>

                      {settings.logoUrl && (
                        <Button type="button" variant="outline" size="sm" onClick={handleRemoveLogo}>
                          <ImageOff className="w-3.5 h-3.5 text-rose-600" />
                          <span>Remove Logo</span>
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* 3-Color Website Theme Customizer */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Palette className="w-4 h-4 text-[var(--color-accent)]" />
                      <span className="text-xs font-bold text-[#0F172A]">
                        Website Color Theme (Customize 3 Colors)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyPreset(THEME_PRESETS[0])}
                      className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#0F172A]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset Default</span>
                    </button>
                  </div>

                  {/* Quick Presets */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {THEME_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className="p-2 rounded-lg border border-slate-200 bg-white hover:border-[var(--color-accent)] text-left space-y-1.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-4 h-4 rounded-full border border-slate-200"
                            style={{ backgroundColor: preset.primaryColor }}
                          />
                          <span
                            className="w-4 h-4 rounded-full border border-slate-200"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                          <span
                            className="w-4 h-4 rounded-full border border-slate-200"
                            style={{ backgroundColor: preset.backgroundColor }}
                          />
                        </div>
                        <div className="text-[11px] font-medium text-[#0F172A] truncate">{preset.name}</div>
                      </button>
                    ))}
                  </div>

                  {/* 3 Custom Color Pickers */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="bg-white rounded-lg border border-slate-200 p-2.5 space-y-1.5">
                      <label className="block text-[11px] font-medium text-slate-600">
                        1. Sidebar &amp; Primary Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={settings.primaryColor || '#0F172A'}
                          onChange={(e) => updateThemeColor('primaryColor', e.target.value)}
                          className="w-9 h-8 rounded cursor-pointer border border-slate-200"
                        />
                        <input
                          type="text"
                          value={settings.primaryColor || '#0F172A'}
                          onChange={(e) => updateThemeColor('primaryColor', e.target.value)}
                          className="w-full font-mono text-xs border border-slate-200 rounded px-2 py-1"
                        />
                      </div>
                    </div>

                    <div className="bg-white rounded-lg border border-slate-200 p-2.5 space-y-1.5">
                      <label className="block text-[11px] font-medium text-slate-600">
                        2. Buttons &amp; Accent Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={settings.accentColor || '#0D9488'}
                          onChange={(e) => updateThemeColor('accentColor', e.target.value)}
                          className="w-9 h-8 rounded cursor-pointer border border-slate-200"
                        />
                        <input
                          type="text"
                          value={settings.accentColor || '#0D9488'}
                          onChange={(e) => updateThemeColor('accentColor', e.target.value)}
                          className="w-full font-mono text-xs border border-slate-200 rounded px-2 py-1"
                        />
                      </div>
                    </div>

                    <div className="bg-white rounded-lg border border-slate-200 p-2.5 space-y-1.5">
                      <label className="block text-[11px] font-medium text-slate-600">
                        3. Page Background Color
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={settings.backgroundColor || '#F8FAFC'}
                          onChange={(e) => updateThemeColor('backgroundColor', e.target.value)}
                          className="w-9 h-8 rounded cursor-pointer border border-slate-200"
                        />
                        <input
                          type="text"
                          value={settings.backgroundColor || '#F8FAFC'}
                          onChange={(e) => updateThemeColor('backgroundColor', e.target.value)}
                          className="w-full font-mono text-xs border border-slate-200 rounded px-2 py-1"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={saving}>
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Settings & Theme'}</span>
                  </Button>
                </div>
              </form>
            </Card>

            <div className="space-y-4">
              <Card className="p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-[var(--color-accent)]" />
                  <h3 className="text-sm font-bold text-[#0F172A]">Cloud Integrations Status</h3>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600">MongoDB Atlas</span>
                    <Badge tone="teal">Connected</Badge>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600">Cloudinary Storage</span>
                    <Badge tone={cloudStatus?.configured ? 'teal' : 'amber'}>
                      {cloudStatus?.configured ? 'Cloud Active' : 'Local Fallback'}
                    </Badge>
                  </div>
                </div>
              </Card>

              <Card className="p-5 space-y-3 border-rose-200">
                <h3 className="text-sm font-bold text-rose-700">Go-Live Data Cleanup</h3>
                <p className="text-xs text-slate-600">
                  Clear all pre-loaded dummy products, invoices, expenses, and customers before entering real shop inventory.
                </p>
                <Button variant="danger" className="w-full" onClick={handleClearDummyData}>
                  <Trash2 className="w-4 h-4" />
                  <span>Clear Dummy Seed Data</span>
                </Button>
              </Card>
            </div>
          </div>
        )}

        {tab === 'users' && isAdmin && (
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0F172A]">User Accounts &amp; RBAC Roles</h2>
              <Button onClick={() => setUserModalOpen(true)}>
                <UserPlus className="w-4 h-4" />
                <span>Add User</span>
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Email</th>
                    <th className="px-4 py-2.5">Role</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u._id}>
                      <td className="px-4 py-3 font-semibold">{u.name}</td>
                      <td className="px-4 py-3 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3">
                        <Badge tone={u.role === 'ADMIN' ? 'navy' : u.role === 'STAFF' ? 'teal' : 'amber'}>
                          {u.role}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={u.isActive ? 'teal' : 'rose'}>
                          {u.isActive ? 'Active' : 'Disabled'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button size="sm" variant="outline" onClick={() => toggleUserActive(u)}>
                          {u.isActive ? 'Disable' : 'Enable'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === 'audit' && (
          <Card className="overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center gap-2">
              <Shield className="w-4 h-4 text-[var(--color-accent)]" />
              <h2 className="text-sm font-bold text-[#0F172A]">Security &amp; Action Audit Trail</h2>
            </div>
            <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Timestamp</th>
                    <th className="px-4 py-2.5">User</th>
                    <th className="px-4 py-2.5">Action</th>
                    <th className="px-4 py-2.5">Entity</th>
                    <th className="px-4 py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log._id}>
                      <td className="px-4 py-2.5 text-slate-500">
                        {new Date(log.timestamp).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-[#0F172A]">{log.userName}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone="navy">{log.action}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">{log.entity}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 max-w-md truncate">
                        {JSON.stringify(log.newValue || log.oldValue || {})}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* Create User Modal */}
      <Modal open={userModalOpen} onClose={() => setUserModalOpen(false)} title="Create Staff / Auditor Account">
        <form onSubmit={handleCreateUser} className="space-y-3">
          <Input label="Full Name" required value={userForm.name} onChange={(e) => setUserForm({ ...userForm, name: e.target.value })} />
          <Input label="Email" type="email" required value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} />
          <Input label="Phone / WhatsApp (Optional)" value={userForm.phone} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} />
          <Input label="Date of Birth (Optional)" type="date" value={userForm.dateOfBirth} onChange={(e) => setUserForm({ ...userForm, dateOfBirth: e.target.value })} />
          <Input label="Password (min 6 chars)" type="password" minLength={6} required value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} />
          <Select label="Role" value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}>
            <option value="STAFF">STAFF (POS &amp; Inventory)</option>
            <option value="AUDITOR">AUDITOR (Read-Only Reports &amp; Exports)</option>
            <option value="ADMIN">ADMIN (Full Access)</option>
          </Select>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setUserModalOpen(false)}>Cancel</Button>
            <Button type="submit">Create User</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
