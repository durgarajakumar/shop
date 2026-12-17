'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  IndianRupee,
  History,
  Cake,
  MessageCircle,
  Edit2,
  Megaphone,
  Send,
  CheckSquare,
  Square,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal } from '@/components/ui';
import { apiFetch, formatINR } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';

const FESTIVAL_PRESETS = [
  {
    label: 'Christmas Special',
    title: 'Christmas Mega Blessing Sale!',
    discount: 'Flat 20% OFF on All Bibles, Devotionals & Gift Packs',
    note: 'Celebrate the season of joy with your family. Visit Glorry Bibbles today!',
  },
  {
    label: 'New Year Offer',
    title: 'Happy New Year 2027 Offer!',
    discount: '15% OFF + Free Scripture Bookmark on orders above ₹500',
    note: 'Start the New Year with the Word. Valid in-store!',
  },
  {
    label: 'Pongal / Harvest',
    title: 'Pongal Festival Special!',
    discount: 'Up to ₹250 Instant Discount on Study Bibles & Gift Sets',
    note: 'Warm Pongal wishes from Glorry Bibbles!',
  },
  {
    label: 'Easter Sale',
    title: 'Easter Grace Sale!',
    discount: 'Buy 2 Get 10% Extra OFF on All Books & Apparel',
    note: 'Limited-time Easter festival offer — show this message at billing!',
  },
];

export default function CustomersPage() {
  const { user } = useAuth();
  const { shopSettings } = useTheme();
  const canEdit = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [tab, setTab] = useState<'directory' | 'campaigns'>('directory');
  const [customers, setCustomers] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [cloudApiConfigured, setCloudApiConfigured] = useState(false);

  const [search, setSearch] = useState('');
  const [custModalOpen, setCustModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<any>(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    dateOfBirth: '',
    marketingConsent: true,
    optedOut: false,
    whatsappOptIn: true,
    smsOptIn: true,
  });

  const [collectTarget, setCollectTarget] = useState<any>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectNote, setCollectNote] = useState('');

  const [historyData, setHistoryData] = useState<any>(null);

  // Direct & Bulk WhatsApp Offer Modal
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerTargetCustomer, setOfferTargetCustomer] = useState<any>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sendingBulk, setSendingBulk] = useState(false);
  const [bulkResult, setBulkResult] = useState<any>(null);
  const [offerForm, setOfferForm] = useState({
    title: 'Christmas Mega Blessing Sale!',
    discount: 'Flat 20% OFF on All Bibles, Devotionals & Gift Packs',
    validTill: '',
    customNote: 'Visit Glorry Bibbles today & show this message at billing!',
  });

  const loadCustomers = useCallback(async () => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    const [custList, statusRes, campList] = await Promise.all([
      apiFetch(`/customers${qs}`),
      apiFetch('/customers/offers/status'),
      apiFetch('/customers/offers/campaigns'),
    ]);
    setCustomers(custList);
    setCloudApiConfigured(Boolean(statusRes?.cloudApiConfigured));
    setCampaigns(campList || []);
  }, [search]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openBulkOfferModal = (singleCustomer?: any) => {
    setBulkResult(null);
    if (singleCustomer) {
      setOfferTargetCustomer(singleCustomer);
      setSelectedIds([singleCustomer._id]);
    } else {
      setOfferTargetCustomer(null);
      setSelectedIds(customers.map((c) => c._id));
    }
    setOfferModalOpen(true);
  };

  const toggleSelectCustomer = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === customers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(customers.map((c) => c._id));
    }
  };

  const openNewCustomer = () => {
    setEditingCustomer(null);
    setForm({
      name: '',
      phone: '',
      email: '',
      address: '',
      dateOfBirth: '',
      marketingConsent: true,
      optedOut: false,
      whatsappOptIn: true,
      smsOptIn: true,
    });
    setCustModalOpen(true);
  };

  const openEditCustomer = (c: any) => {
    setEditingCustomer(c);
    setForm({
      name: c.name || '',
      phone: c.phone || '',
      email: c.email || '',
      address: c.address || '',
      dateOfBirth: c.dateOfBirth || '',
      marketingConsent: c.marketingConsent !== false,
      optedOut: Boolean(c.optedOut),
      whatsappOptIn: c.whatsappOptIn !== false,
      smsOptIn: c.smsOptIn !== false,
    });
    setCustModalOpen(true);
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCustomer) {
      await apiFetch(`/customers/${editingCustomer._id}`, {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
    } else {
      await apiFetch('/customers', { method: 'POST', body: JSON.stringify(form) });
    }
    setCustModalOpen(false);
    setForm({
      name: '',
      phone: '',
      email: '',
      address: '',
      dateOfBirth: '',
      marketingConsent: true,
      optedOut: false,
      whatsappOptIn: true,
      smsOptIn: true,
    });
    await loadCustomers();
  };

  const handleCollectDue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    try {
      await apiFetch(`/customers/${collectTarget._id}/collect-due`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(collectAmount), note: collectNote }),
      });
      setCollectTarget(null);
      await loadCustomers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const openHistory = async (id: string) => {
    const data = await apiFetch(`/customers/${id}`);
    setHistoryData(data);
  };

  const handleBulkBroadcast = async () => {
    if (selectedIds.length === 0) {
      return alert('Select at least one customer!');
    }
    setSendingBulk(true);
    try {
      const res = await apiFetch('/customers/offers/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: offerForm.title,
          discount: offerForm.discount,
          validTill: offerForm.validTill || undefined,
          customNote: offerForm.customNote || undefined,
          customerIds: selectedIds,
        }),
      });

      let openedCount = 0;
      let blockedCount = 0;
      if (res.mode === 'WHATSAPP_WEB' && Array.isArray(res.targets)) {
        for (const t of res.targets) {
          const win = window.open(t.waUrl, '_blank');
          if (win) openedCount++;
          else blockedCount++;
        }
      }

      setBulkResult({
        ...res,
        openedCount,
        blockedCount,
      });
      await loadCustomers();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSendingBulk(false);
    }
  };

  const totalPending = customers.reduce((s, c) => s + (c.totalDueBalance || 0), 0);

  return (
    <AppShell
      title="Customers, DOB & Bulk Festival Offers"
      subtitle="Customer directory, Date of Birth tracking, Khata & 1-Click Bulk WhatsApp Festival Offers"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-4">
            <div className="text-xs text-slate-500">Total Customers</div>
            <div className="text-2xl font-bold text-[#0F172A] mt-1">{customers.length}</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Customers with Due</div>
            <div className="text-2xl font-bold text-amber-600 mt-1">
              {customers.filter((c) => c.totalDueBalance > 0).length}
            </div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Total Receivable (Khata Due)</div>
            <div className="text-2xl font-bold text-rose-600 mt-1">{formatINR(totalPending)}</div>
          </Card>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
            <button
              onClick={() => setTab('directory')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                tab === 'directory' ? 'bg-[var(--color-primary)] text-white' : 'text-slate-600'
              }`}
            >
              Customers ({customers.length})
            </button>
            <button
              onClick={() => setTab('campaigns')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                tab === 'campaigns' ? 'bg-[var(--color-primary)] text-white' : 'text-slate-600'
              }`}
            >
              Festival Offer History ({campaigns.length})
            </button>
          </div>

          {canEdit && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => openBulkOfferModal()}>
                <Megaphone className="w-4 h-4" />
                <span>Bulk Festival Offer (All Customers)</span>
              </Button>
              <Button variant="outline" onClick={openNewCustomer}>
                <Plus className="w-4 h-4" />
                <span>Add Customer</span>
              </Button>
            </div>
          )}
        </div>

        {tab === 'directory' ? (
          <>
            <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search customer name or phone..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[var(--color-accent)] focus:outline-none"
                />
              </div>
              <Badge tone={cloudApiConfigured ? 'teal' : 'navy'}>
                {cloudApiConfigured
                  ? 'WhatsApp Cloud API: Auto Bulk Active'
                  : 'WhatsApp 1-Click Batch Mode'}
              </Badge>
            </Card>

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Phone</th>
                      <th className="px-4 py-3">Date of Birth</th>
                      <th className="px-4 py-3">Consent</th>
                      <th className="px-4 py-3">Address</th>
                      <th className="px-4 py-3 text-right">Due Balance</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => (
                      <tr key={c._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-semibold text-[#0F172A]">{c.name}</td>
                        <td className="px-4 py-3 text-slate-600">{c.phone}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {c.dateOfBirth ? (
                            <span className="inline-flex items-center gap-1">
                              <Cake className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                              {c.dateOfBirth}
                            </span>
                          ) : (
                            <span className="text-slate-400">Not set</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {c.optedOut || c.marketingConsent === false ? (
                            <Badge tone="rose">Opted Out</Badge>
                          ) : (
                            <Badge tone="teal">Opted In</Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">{c.address || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          <Badge tone={c.totalDueBalance > 0 ? 'rose' : 'teal'}>
                            {formatINR(c.totalDueBalance)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                          {canEdit && (
                            <Button
                              size="sm"
                              variant="outline"
                              title="Send WhatsApp Offer"
                              onClick={() => openBulkOfferModal(c)}
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                              <span>Offer</span>
                            </Button>
                          )}
                          <Button size="sm" variant="outline" onClick={() => openHistory(c._id)}>
                            <History className="w-3.5 h-3.5" />
                            <span>History</span>
                          </Button>
                          {canEdit && (
                            <Button size="sm" variant="ghost" onClick={() => openEditCustomer(c)}>
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                          {canEdit && c.totalDueBalance > 0 && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setCollectTarget(c);
                                setCollectAmount(String(c.totalDueBalance));
                                setCollectNote('');
                              }}
                            >
                              <IndianRupee className="w-3.5 h-3.5" />
                              <span>Collect Due</span>
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        ) : (
          /* Festival Offer Campaign History */
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Festival Offer Title</th>
                    <th className="px-4 py-3">Discount Details</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3 text-right">Targets</th>
                    <th className="px-4 py-3 text-right">Sent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {campaigns.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        No festival offer campaigns sent yet.
                      </td>
                    </tr>
                  ) : (
                    campaigns.map((camp) => (
                      <tr key={camp._id}>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Date(camp.createdAt).toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#0F172A]">{camp.title}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{camp.discount}</td>
                        <td className="px-4 py-3">
                          <Badge tone={camp.mode === 'CLOUD_API' ? 'teal' : 'navy'}>
                            {camp.mode === 'CLOUD_API' ? 'Cloud API Auto' : 'WhatsApp Web'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-medium">{camp.totalTargets}</td>
                        <td className="px-4 py-3 text-right font-bold text-[#0D9488]">
                          {camp.sentCount}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* Add / Edit Customer Modal */}
      <Modal
        open={custModalOpen}
        onClose={() => setCustModalOpen(false)}
        title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
      >
        <form onSubmit={handleSaveCustomer} className="space-y-3">
          <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input label="Mobile Number" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input label="Date of Birth (for 3-day Birthday Reminders)" type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
            <div className="font-semibold text-[#0F172A]">Messaging Consent Preferences</div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!form.optedOut && form.marketingConsent}
                onChange={(e) =>
                  setForm({
                    ...form,
                    marketingConsent: e.target.checked,
                    optedOut: !e.target.checked,
                  })
                }
                className="accent-[var(--color-accent)]"
              />
              <span>Consented to shop offers &amp; bulk announcements</span>
            </label>
            <div className="flex gap-4">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.whatsappOptIn}
                  onChange={(e) => setForm({ ...form, whatsappOptIn: e.target.checked })}
                  className="accent-[var(--color-accent)]"
                />
                <span>WhatsApp Opt-In</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.smsOptIn}
                  onChange={(e) => setForm({ ...form, smsOptIn: e.target.checked })}
                  className="accent-[var(--color-accent)]"
                />
                <span>SMS Opt-In</span>
              </label>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCustModalOpen(false)}>Cancel</Button>
            <Button type="submit">Save Customer</Button>
          </div>
        </form>
      </Modal>

      {/* 1-Click Bulk Festival Offer Modal */}
      <Modal
        open={offerModalOpen}
        onClose={() => setOfferModalOpen(false)}
        title={
          offerTargetCustomer
            ? `Send Offer to ${offerTargetCustomer.name}`
            : '1-Click Bulk Festival Offer Broadcaster'
        }
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          {/* Status Notice */}
          <div
            className={`rounded-lg px-3 py-2 text-xs border ${
              cloudApiConfigured
                ? 'bg-teal-50 border-teal-200 text-teal-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {cloudApiConfigured ? (
              <span>
                <strong>Auto Server Bulk Mode Active:</strong> Clicking Send will deliver WhatsApp messages silently to all selected customers in parallel!
              </span>
            ) : (
              <span>
                <strong>WhatsApp Web 1-Click Batch Mode:</strong> Allow pop-ups for <code>localhost:3000</code> in your browser so 1-Click Send opens WhatsApp chats for all selected customers at once (or add <code>WHATSAPP_CLOUD_TOKEN</code> &amp; <code>WHATSAPP_PHONE_NUMBER_ID</code> in <code>backend/.env</code> for silent background delivery).
              </span>
            )}
          </div>

          {/* Quick Festival Presets */}
          <div>
            <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mb-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--color-accent)]" />
              <span>Quick Festival Templates:</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {FESTIVAL_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    setOfferForm((prev) => ({
                      ...prev,
                      title: p.title,
                      discount: p.discount,
                      customNote: p.note,
                    }))
                  }
                  className="px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 hover:border-[var(--color-accent)] hover:bg-teal-50 text-xs font-medium text-[#0F172A]"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Festival Offer Title"
              value={offerForm.title}
              onChange={(e) => setOfferForm({ ...offerForm, title: e.target.value })}
            />
            <Input
              label="Valid Till (Optional)"
              type="date"
              value={offerForm.validTill}
              onChange={(e) => setOfferForm({ ...offerForm, validTill: e.target.value })}
            />
          </div>
          <Input
            label="Offer / Discount Details"
            value={offerForm.discount}
            onChange={(e) => setOfferForm({ ...offerForm, discount: e.target.value })}
          />
          <Input
            label="Custom Message / Note"
            value={offerForm.customNote}
            onChange={(e) => setOfferForm({ ...offerForm, customNote: e.target.value })}
          />

          {/* Customer Checklist */}
          {!offerTargetCustomer && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A]">
                  Select Customers ({selectedIds.length} / {customers.length} selected)
                </span>
                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="text-xs font-medium text-[var(--color-accent)] hover:underline"
                >
                  {selectedIds.length === customers.length ? 'Deselect All' : 'Select All'}
                </button>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {customers.map((c) => {
                  const checked = selectedIds.includes(c._id);
                  return (
                    <label
                      key={c._id}
                      className="px-3 py-2 flex items-center justify-between text-xs cursor-pointer hover:bg-slate-50"
                    >
                      <div className="flex items-center gap-2.5">
                        {checked ? (
                          <CheckSquare className="w-4 h-4 text-[var(--color-accent)]" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400" />
                        )}
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectCustomer(c._id)}
                          className="hidden"
                        />
                        <div>
                          <div className="font-semibold text-[#0F172A]">{c.name}</div>
                          <div className="text-slate-500">{c.phone}</div>
                        </div>
                      </div>
                      {c.dateOfBirth && (
                        <span className="text-[11px] text-slate-400">DOB: {c.dateOfBirth}</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Broadcast Result Feedback */}
          {bulkResult && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2 text-xs">
              {bulkResult.mode === 'CLOUD_API' ? (
                <div className="font-semibold text-emerald-700">
                  Delivered {bulkResult.campaign.sentCount} / {bulkResult.campaign.totalTargets} messages via WhatsApp Cloud API!
                  {bulkResult.campaign.failedCount > 0 && ` (${bulkResult.campaign.failedCount} failed)`}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="font-semibold text-[#0F172A]">
                    Campaign Saved! Launched {bulkResult.openedCount} WhatsApp tab(s)
                    {bulkResult.blockedCount > 0
                      ? ` (${bulkResult.blockedCount} blocked by browser pop-up blocker — click individual links below or allow pop-ups):`
                      : '.'}
                  </div>
                  {bulkResult.targets?.length > 0 && (
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {bulkResult.targets.map((t: any) => (
                        <div key={t.customerId} className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded border border-slate-200">
                          <span>
                            <strong>{t.name}</strong> ({t.phone})
                          </span>
                          <a
                            href={t.waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[var(--color-accent)] font-semibold hover:underline"
                          >
                            <span>Open WhatsApp</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOfferModalOpen(false)}>
              Close
            </Button>
            <Button
              onClick={handleBulkBroadcast}
              disabled={sendingBulk || selectedIds.length === 0}
            >
              <Send className="w-4 h-4" />
              <span>
                {sendingBulk
                  ? 'Sending Bulk Offer...'
                  : `Send Offer to ${selectedIds.length} Customer(s)`}
              </span>
            </Button>
          </div>
        </div>
      </Modal>

      {/* Collect Due Modal */}
      <Modal open={Boolean(collectTarget)} onClose={() => setCollectTarget(null)} title={`Collect Khata Due — ${collectTarget?.name || ''}`}>
        <form onSubmit={handleCollectDue} className="space-y-3">
          <p className="text-xs text-slate-600">
            Current Due Balance: <span className="font-bold text-rose-600">{formatINR(collectTarget?.totalDueBalance)}</span>
          </p>
          <Input
            label="Amount Received (₹)"
            type="number"
            min={1}
            max={collectTarget?.totalDueBalance}
            step="0.01"
            required
            value={collectAmount}
            onChange={(e) => setCollectAmount(e.target.value)}
          />
          <Input
            label="Note (e.g. GPay / Cash)"
            value={collectNote}
            onChange={(e) => setCollectNote(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCollectTarget(null)}>Cancel</Button>
            <Button type="submit">Record Payment</Button>
          </div>
        </form>
      </Modal>

      {/* Purchase History Modal */}
      <Modal
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={`Purchase History — ${historyData?.customer?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        {historyData && (
          <div className="space-y-3">
            {historyData.invoices.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No invoices recorded yet.</p>
            ) : (
              historyData.invoices.map((inv: any) => (
                <div key={inv._id} className="p-3 rounded-lg border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-[#0F172A]">{inv.invoiceNumber}</div>
                      <div className="text-slate-500">{new Date(inv.createdAt).toLocaleString('en-IN')}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">{formatINR(inv.grandTotal)}</div>
                      <div className="text-slate-500">Paid: {formatINR(inv.amountPaid)} &bull; Bal: {formatINR(inv.balanceAmount)}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100">
                    {(inv.items || []).map((it: any, idx: number) => (
                      <span key={idx} className="px-2 py-0.5 rounded bg-slate-100 text-[11px] text-[#0F172A]">
                        {it.name} × {it.qty}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
