'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Cake,
  CheckCircle2,
  Edit2,
  MessageCircle,
  Phone,
  Search,
  Send,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal } from '@/components/ui';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';

interface PersonRow {
  _id: string;
  kind: 'customer' | 'staff';
  name: string;
  phone: string;
  email: string;
  dateOfBirth: string;
  roleOrCategory: string;
  birthdayWishedDate?: string;
  birthdayWishedYear?: number | null;
  raw: any;
}

function getBirthdayInfo(dobStr: string) {
  if (!dobStr) {
    return { hasDob: false, daysUntil: 9999, displayDate: 'Not set', badgeText: 'No DOB', tone: 'slate' as const };
  }
  const parts = dobStr.split('-');
  if (parts.length < 3) {
    return { hasDob: true, daysUntil: 9999, displayDate: dobStr, badgeText: dobStr, tone: 'slate' as const };
  }
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (Number.isNaN(month) || Number.isNaN(day)) {
    return { hasDob: true, daysUntil: 9999, displayDate: dobStr, badgeText: dobStr, tone: 'slate' as const };
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let nextBday = new Date(today.getFullYear(), month, day);
  if (nextBday < today) nextBday = new Date(today.getFullYear() + 1, month, day);

  const daysUntil = Math.round((nextBday.getTime() - today.getTime()) / 86400000);
  const displayDate = nextBday.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });

  if (daysUntil === 0) {
    return { hasDob: true, daysUntil, displayDate, badgeText: 'Birthday Today!', tone: 'rose' as const };
  }
  if (daysUntil <= 3) {
    return {
      hasDob: true,
      daysUntil,
      displayDate,
      badgeText: daysUntil === 1 ? 'Tomorrow' : `In ${daysUntil} days`,
      tone: 'amber' as const,
    };
  }
  return { hasDob: true, daysUntil, displayDate, badgeText: displayDate, tone: 'navy' as const };
}

function CustomerAndStaffDetailsContent() {
  const { user } = useAuth();
  const { shopSettings } = useTheme();
  const searchParams = useSearchParams();
  const urlTab = searchParams.get('tab');
  const urlSearch = searchParams.get('search');
  const canSend = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [tab, setTab] = useState<'customers' | 'staff'>('customers');
  const [customers, setCustomers] = useState<any[]>([]);
  const [staff, setStaff] = useState<any[]>([]);
  const [cloudApiConfigured, setCloudApiConfigured] = useState(false);

  const [search, setSearch] = useState('');
  const [bdayFilter, setBdayFilter] = useState<'ALL' | 'SOON' | 'WISHED' | 'PENDING'>('ALL');

  // Wish Modal
  const [wishTarget, setWishTarget] = useState<PersonRow | null>(null);
  const [wishMessage, setWishMessage] = useState('');
  const [wishError, setWishError] = useState('');
  const [wishFeedback, setWishFeedback] = useState('');
  const [sendingWish, setSendingWish] = useState(false);

  // Edit Staff Contact Modal
  const [editStaffTarget, setEditStaffTarget] = useState<any>(null);
  const [staffPhone, setStaffPhone] = useState('');
  const [staffDob, setStaffDob] = useState('');
  const [savingStaff, setSavingStaff] = useState(false);

  const todayYmd = new Date().toISOString().slice(0, 10);

  const loadData = useCallback(async () => {
    const [custList, staffList, offerStatus] = await Promise.all([
      apiFetch<any[]>('/customers'),
      apiFetch<any[]>('/auth/staff'),
      apiFetch<{ cloudApiConfigured?: boolean }>('/customers/offers/status'),
    ]);
    setCustomers(custList || []);
    setStaff(staffList || []);
    setCloudApiConfigured(Boolean(offerStatus?.cloudApiConfigured));
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (urlTab === 'staff' || urlTab === 'customers') {
      setTab(urlTab);
    }
    if (urlSearch !== null) {
      setSearch(urlSearch);
    }
  }, [urlTab, urlSearch]);

  const customerRows: PersonRow[] = useMemo(
    () =>
      customers.map((c) => ({
        _id: c._id,
        kind: 'customer',
        name: c.name || '',
        phone: c.phone || '',
        email: c.email || '',
        dateOfBirth: c.dateOfBirth || '',
        roleOrCategory:
          c.totalDueBalance > 0
            ? 'Customer • Khata Account'
            : c.invoiceCount > 0
            ? `Customer • ${c.invoiceCount} Order(s)`
            : 'Registered Customer',
        birthdayWishedDate: c.birthdayWishedDate || '',
        birthdayWishedYear: c.birthdayWishedYear || null,
        raw: c,
      })),
    [customers],
  );

  const staffRows: PersonRow[] = useMemo(
    () =>
      staff.map((s) => ({
        _id: s._id,
        kind: 'staff',
        name: s.name || '',
        phone: s.phone || '',
        email: s.email || '',
        dateOfBirth: s.dateOfBirth || '',
        roleOrCategory: s.role || 'STAFF',
        birthdayWishedDate: s.birthdayWishedDate || '',
        birthdayWishedYear: s.birthdayWishedYear || null,
        raw: s,
      })),
    [staff],
  );

  const activeList = tab === 'customers' ? customerRows : staffRows;

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeList
      .filter((p) => {
        if (q) {
          const hay = `${p.name} ${p.phone} ${p.email} ${p.roleOrCategory} ${p.dateOfBirth}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        const bday = getBirthdayInfo(p.dateOfBirth);
        const wishedToday = p.birthdayWishedDate === todayYmd;
        if (bdayFilter === 'SOON') return bday.daysUntil <= 3;
        if (bdayFilter === 'WISHED') return wishedToday;
        if (bdayFilter === 'PENDING') return !wishedToday;
        return true;
      })
      .sort((a, b) => getBirthdayInfo(a.dateOfBirth).daysUntil - getBirthdayInfo(b.dateOfBirth).daysUntil);
  }, [activeList, search, bdayFilter, todayYmd]);

  const buildWishTemplate = (person: PersonRow) => {
    const shopName = shopSettings.shopName || 'Glorry Bibbles';
    if (person.kind === 'staff') {
      return [
        `Happy Birthday, ${person.name}! 🎉🎂`,
        `Wishing you joy, good health, and God's richest blessings on your special day.`,
        `Thank you for being a valued part of the *${shopName}* family!`,
      ].join('\n');
    }
    return [
      `Happy Birthday, ${person.name}! 🎉🎂`,
      `Warm wishes from *${shopName}*! May your year ahead be filled with peace and joy.`,
      `🎁 Birthday Special Gift: Enjoy *10% OFF* on your next visit to our store. Show this message at billing!`,
    ].join('\n');
  };

  const openWishModal = (person: PersonRow) => {
    setWishTarget(person);
    setWishMessage(buildWishTemplate(person));
    setWishError('');
    setWishFeedback('');
  };

  const handleSendViaWhatsApp = async () => {
    if (!wishTarget) return;
    setWishError('');
    setWishFeedback('');
    const digits = (wishTarget.phone || '').replace(/\D/g, '');
    const waPhone = digits.length === 10 ? `91${digits}` : digits;
    if (!waPhone || waPhone.length < 8) {
      setWishError('Valid phone/WhatsApp number is missing for this person. Please add a phone number first.');
      return;
    }

    const url = `https://wa.me/${waPhone}?text=${encodeURIComponent(wishMessage.trim())}`;
    window.open(url, '_blank');

    setSendingWish(true);
    try {
      const endpoint =
        wishTarget.kind === 'customer'
          ? `/customers/${wishTarget._id}/birthday-wish`
          : `/auth/users/${wishTarget._id}/birthday-wish`;
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ message: wishMessage.trim(), channel: 'WHATSAPP_WEB' }),
      });
      setWishFeedback('WhatsApp chat opened & Wish Sent status recorded for today!');
      await loadData();
    } catch (err: any) {
      setWishError(err.message || 'Could not record wish status');
    } finally {
      setSendingWish(false);
    }
  };

  const handleSendViaApi = async () => {
    if (!wishTarget) return;
    setWishError('');
    setWishFeedback('');
    setSendingWish(true);
    try {
      const endpoint =
        wishTarget.kind === 'customer'
          ? `/customers/${wishTarget._id}/birthday-wish`
          : `/auth/users/${wishTarget._id}/birthday-wish`;
      await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ message: wishMessage.trim(), channel: 'CLOUD_API' }),
      });
      setWishFeedback('Birthday wish delivered via Messaging API & marked Wish Sent for today!');
      await loadData();
    } catch (err: any) {
      setWishError(err.message || 'Messaging API delivery failed');
    } finally {
      setSendingWish(false);
    }
  };

  const openEditStaff = (person: PersonRow) => {
    setEditStaffTarget(person.raw);
    setStaffPhone(person.phone || '');
    setStaffDob(person.dateOfBirth || '');
  };

  const handleSaveStaffContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStaffTarget) return;
    setSavingStaff(true);
    try {
      await apiFetch(`/auth/users/${editStaffTarget._id}/contact`, {
        method: 'PATCH',
        body: JSON.stringify({ phone: staffPhone, dateOfBirth: staffDob }),
      });
      setEditStaffTarget(null);
      await loadData();
    } finally {
      setSavingStaff(false);
    }
  };

  const customerUpcomingCount = customerRows.filter((p) => getBirthdayInfo(p.dateOfBirth).daysUntil <= 3).length;
  const staffUpcomingCount = staffRows.filter((p) => getBirthdayInfo(p.dateOfBirth).daysUntil <= 3).length;
  const wishedTodayCount = [...customerRows, ...staffRows].filter((p) => p.birthdayWishedDate === todayYmd).length;

  return (
    <AppShell
      title="Customer & Staff Details"
      subtitle="View customers & staff profiles, upcoming birthdays, and send personalized birthday wishes"
    >
      <div className="space-y-5">
        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-4">
            <div className="text-xs text-slate-500">Registered Customers</div>
            <div className="text-2xl font-bold text-[#0F172A] mt-1">{customerRows.length}</div>
            <div className="text-[11px] text-amber-600 mt-1">{customerUpcomingCount} upcoming birthday(s)</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Team &amp; Staff Members</div>
            <div className="text-2xl font-bold text-[#0F172A] mt-1">{staffRows.length}</div>
            <div className="text-[11px] text-amber-600 mt-1">{staffUpcomingCount} upcoming birthday(s)</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Wishes Sent Today</div>
            <div className="text-2xl font-bold text-[#0D9488] mt-1">{wishedTodayCount}</div>
            <div className="text-[11px] text-slate-400 mt-1">Tracked daily per person</div>
          </Card>
          <Card className="p-4">
            <div className="text-xs text-slate-500">Messaging Channel</div>
            <div className="mt-1.5">
              <Badge tone={cloudApiConfigured ? 'teal' : 'navy'}>
                {cloudApiConfigured ? 'WhatsApp Web + Cloud API' : 'WhatsApp Web Ready'}
              </Badge>
            </div>
            <div className="text-[11px] text-slate-400 mt-1.5">Click any person to send wish</div>
          </Card>
        </div>

        {/* Tabs & Filter Controls */}
        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setTab('customers')}
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                tab === 'customers' ? 'bg-[var(--color-primary)] text-white shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Customers ({customerRows.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('staff')}
              className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                tab === 'staff' ? 'bg-[var(--color-primary)] text-white shadow-sm' : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Staff ({staffRows.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${tab}...`}
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[var(--color-accent)] focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'SOON', label: 'Upcoming (3d)' },
                  { id: 'WISHED', label: 'Wish Sent' },
                  { id: 'PENDING', label: 'Pending' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setBdayFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-md font-medium ${
                    bdayFilter === f.id
                      ? 'bg-[var(--color-accent)] text-white'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* People Table */}
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 whitespace-nowrap">Name</th>
                  <th className="px-4 py-3 whitespace-nowrap">Phone / WhatsApp</th>
                  <th className="px-4 py-3 whitespace-nowrap">Date of Birth</th>
                  <th className="px-4 py-3 whitespace-nowrap">Birthday Status</th>
                  <th className="px-4 py-3 whitespace-nowrap">
                    {tab === 'customers' ? 'Category' : 'Role'}
                  </th>
                  <th className="px-4 py-3 whitespace-nowrap">Wish Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredList.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-slate-500">
                      No matching {tab} found.
                    </td>
                  </tr>
                ) : (
                  filteredList.map((person) => {
                    const bday = getBirthdayInfo(person.dateOfBirth);
                    const wishedToday = person.birthdayWishedDate === todayYmd;

                    return (
                      <tr key={person._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-semibold text-[#0F172A]">{person.name}</div>
                          {person.email && (
                            <div className="text-[11px] text-slate-400">{person.email}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-700">
                          {person.phone ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              {person.phone}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Not set</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-600">
                          {person.dateOfBirth ? (
                            <span className="inline-flex items-center gap-1.5">
                              <Cake className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                              {person.dateOfBirth}
                            </span>
                          ) : (
                            <span className="text-slate-400">Not set</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={bday.tone}>{bday.badgeText}</Badge>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone="navy">{person.roleOrCategory}</Badge>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {wishedToday ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Wish Sent Today
                            </span>
                          ) : person.birthdayWishedDate ? (
                            <span className="text-xs text-slate-500">
                              Last: {person.birthdayWishedDate}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Not sent today</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap space-x-2">
                          {canSend && person.kind === 'staff' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openEditStaff(person)}
                              title="Edit Phone & DOB"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Edit Info</span>
                            </Button>
                          )}
                          {canSend && (
                            <Button
                              size="sm"
                              onClick={() => openWishModal(person)}
                              variant={wishedToday ? 'outline' : 'primary'}
                            >
                              <Cake className="w-3.5 h-3.5" />
                              <span>{wishedToday ? 'Wish Again' : 'Send Birthday Wish'}</span>
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Send Birthday Wish Modal */}
      <Modal
        open={Boolean(wishTarget)}
        onClose={() => setWishTarget(null)}
        title={`Send Birthday Wish — ${wishTarget?.name || ''}`}
        maxWidth="max-w-xl"
      >
        {wishTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-[#0F172A]">{wishTarget.name}</div>
                <div className="text-slate-500 mt-0.5">
                  {wishTarget.roleOrCategory} &bull; Phone: {wishTarget.phone || 'Not set'}
                </div>
              </div>
              <Badge tone={getBirthdayInfo(wishTarget.dateOfBirth).tone}>
                DOB: {wishTarget.dateOfBirth || 'Not set'}
              </Badge>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                  <span>Editable Birthday Message Template</span>
                </label>
                <button
                  type="button"
                  onClick={() => setWishMessage(buildWishTemplate(wishTarget))}
                  className="text-[11px] font-medium text-[var(--color-accent)] hover:underline"
                >
                  Reset Template
                </button>
              </div>
              <textarea
                rows={5}
                value={wishMessage}
                onChange={(e) => setWishMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
              />
            </div>

            {wishError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {wishError}
              </div>
            )}

            {wishFeedback && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700 font-medium">
                {wishFeedback}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setWishTarget(null)}>
                Close
              </Button>
              {cloudApiConfigured && (
                <Button
                  variant="navy"
                  disabled={sendingWish || !wishMessage.trim()}
                  onClick={handleSendViaApi}
                >
                  <Send className="w-4 h-4" />
                  <span>Send via Messaging API</span>
                </Button>
              )}
              <Button
                disabled={sendingWish || !wishMessage.trim()}
                onClick={handleSendViaWhatsApp}
              >
                <MessageCircle className="w-4 h-4" />
                <span>{sendingWish ? 'Sending...' : 'Send via WhatsApp'}</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Edit Staff Phone & DOB Modal */}
      <Modal
        open={Boolean(editStaffTarget)}
        onClose={() => setEditStaffTarget(null)}
        title={`Edit Staff Contact — ${editStaffTarget?.name || ''}`}
      >
        <form onSubmit={handleSaveStaffContact} className="space-y-3">
          <Input
            label="Phone / WhatsApp Number"
            placeholder="+91 98765 43210"
            value={staffPhone}
            onChange={(e) => setStaffPhone(e.target.value)}
          />
          <Input
            label="Date of Birth"
            type="date"
            value={staffDob}
            onChange={(e) => setStaffDob(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setEditStaffTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingStaff}>
              {savingStaff ? 'Saving...' : 'Save Contact'}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

export default function CustomerAndStaffDetailsPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Customer & Staff Details">
          <div className="py-12 text-center text-sm text-slate-500">Loading details...</div>
        </AppShell>
      }
    >
      <CustomerAndStaffDetailsContent />
    </Suspense>
  );
}
