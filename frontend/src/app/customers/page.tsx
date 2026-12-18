'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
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
  SlidersHorizontal,
  X,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  MoveHorizontal,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal } from '@/components/ui';
import { apiFetch, downloadWithAuth, formatINR } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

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

const EMPTY_COL_FILTERS = {
  name: '',
  phone: '',
  email: '',
  address: '',
  dob: '',
  consent: '',
  orders: '',
  spent: '',
  balance: '',
  joined: '',
};

type ColFilterKey = keyof typeof EMPTY_COL_FILTERS;

function CustomersContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const targetCustomerId = searchParams.get('customerId');
  const urlSearchParam = searchParams.get('search');
  const canEdit = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [tab, setTab] = useState<'directory' | 'campaigns'>('directory');
  const [customers, setCustomers] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [cloudApiConfigured, setCloudApiConfigured] = useState(false);

  // Search & Per-Column Search Filters
  const [search, setSearch] = useState('');
  const [showColumnSearch, setShowColumnSearch] = useState(false);
  const [colFilters, setColFilters] = useState(EMPTY_COL_FILTERS);
  const [exportingExcel, setExportingExcel] = useState(false);

  // Highlighted Customer from Birthday Notification
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const handledQueryIdRef = useRef<string | null>(null);

  // Horizontal Table Slider State
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const tableElRef = useRef<HTMLTableElement>(null);
  const [scrollPos, setScrollPos] = useState(0);
  const [maxScroll, setMaxScroll] = useState(0);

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
    const [custList, statusRes, campList] = await Promise.all([
      apiFetch('/customers'),
      apiFetch('/customers/offers/status'),
      apiFetch('/customers/offers/campaigns'),
    ]);
    setCustomers(custList || []);
    setCloudApiConfigured(Boolean(statusRes?.cloudApiConfigured));
    setCampaigns(campList || []);
  }, []);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    if (urlSearchParam !== null) {
      setTab('directory');
      setSearch(urlSearchParam);
    }
  }, [urlSearchParam]);

  const openHistory = useCallback(async (id: string) => {
    const data = await apiFetch(`/customers/${id}`);
    setHistoryData(data);
  }, []);

  // Connect /customers?customerId=<id> from Birthday Notification
  useEffect(() => {
    if (!targetCustomerId || customers.length === 0) return;
    if (handledQueryIdRef.current === targetCustomerId) return;

    const match = customers.find((c) => c._id === targetCustomerId);
    if (!match) return;

    handledQueryIdRef.current = targetCustomerId;
    setTab('directory');
    setSearch('');
    setColFilters(EMPTY_COL_FILTERS);
    setHighlightedId(targetCustomerId);

    setTimeout(() => {
      const row = rowRefs.current[targetCustomerId];
      if (row) {
        row.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
      openHistory(targetCustomerId);
    }, 120);
  }, [targetCustomerId, customers, openHistory]);

  // Real-time Main Search + Per-Column Search filtering
  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      const consentText = c.optedOut || c.marketingConsent === false ? 'opted out' : 'opted in';
      const joinedText = c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : '';
      const spentStr = `${c.totalSpent || 0} ${formatINR(c.totalSpent || 0)}`.toLowerCase();
      const balStr = `${c.totalDueBalance || 0} ${formatINR(c.totalDueBalance || 0)}`.toLowerCase();
      const ordersStr = String(c.invoiceCount || 0);
      const dobText = (c.dateOfBirth || 'not set').toLowerCase();

      if (q) {
        const globalHay = [
          c.name,
          c.phone,
          c.email,
          c.address,
          dobText,
          consentText,
          ordersStr,
          spentStr,
          balStr,
          joinedText,
        ]
          .join(' ')
          .toLowerCase();
        if (!globalHay.includes(q)) return false;
      }

      if (colFilters.name && !(c.name || '').toLowerCase().includes(colFilters.name.trim().toLowerCase())) {
        return false;
      }
      if (colFilters.phone && !(c.phone || '').toLowerCase().includes(colFilters.phone.trim().toLowerCase())) {
        return false;
      }
      if (colFilters.email && !(c.email || '').toLowerCase().includes(colFilters.email.trim().toLowerCase())) {
        return false;
      }
      if (colFilters.address && !(c.address || '').toLowerCase().includes(colFilters.address.trim().toLowerCase())) {
        return false;
      }
      if (colFilters.dob && !dobText.includes(colFilters.dob.trim().toLowerCase())) {
        return false;
      }
      if (colFilters.consent && !consentText.includes(colFilters.consent.trim().toLowerCase())) {
        return false;
      }
      if (colFilters.orders && !ordersStr.includes(colFilters.orders.trim())) {
        return false;
      }
      if (colFilters.spent && !spentStr.includes(colFilters.spent.trim().toLowerCase())) {
        return false;
      }
      if (colFilters.balance && !balStr.includes(colFilters.balance.trim().toLowerCase())) {
        return false;
      }
      if (colFilters.joined && !joinedText.toLowerCase().includes(colFilters.joined.trim().toLowerCase())) {
        return false;
      }

      return true;
    });
  }, [customers, search, colFilters]);

  const activeColFilterCount = useMemo(
    () => Object.values(colFilters).filter((v) => v.trim().length > 0).length,
    [colFilters],
  );
  const hasAnyFilter = search.trim().length > 0 || activeColFilterCount > 0;

  const clearAllFilters = () => {
    setSearch('');
    setColFilters(EMPTY_COL_FILTERS);
  };

  const setColFilter = (key: ColFilterKey, value: string) => {
    setColFilters((prev) => ({ ...prev, [key]: value }));
  };

  // Sync horizontal scroll slider with table container
  const syncScrollMetrics = useCallback(() => {
    const el = tableScrollRef.current;
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    setMaxScroll(max);
    setScrollPos(el.scrollLeft);
  }, []);

  useEffect(() => {
    syncScrollMetrics();
    const el = tableScrollRef.current;
    const tbl = tableElRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const ro = new ResizeObserver(() => syncScrollMetrics());
    ro.observe(el);
    if (tbl) ro.observe(tbl);
    window.addEventListener('resize', syncScrollMetrics);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncScrollMetrics);
    };
  }, [syncScrollMetrics, filteredCustomers.length, showColumnSearch, tab]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    setScrollPos(next);
    if (tableScrollRef.current) {
      tableScrollRef.current.scrollLeft = next;
    }
  };

  const slideBy = (delta: number) => {
    if (!tableScrollRef.current) return;
    tableScrollRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const dateStamp = new Date().toISOString().slice(0, 10);
      await downloadWithAuth('/customers/export/excel', `glorry-bibbles-customers-${dateStamp}.xlsx`);
    } catch (err: any) {
      alert(err.message || 'Excel export failed');
    } finally {
      setExportingExcel(false);
    }
  };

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
      subtitle="Customer directory, Date of Birth tracking, Khata & Excel Exports"
    >
      <div className="space-y-5 min-w-0">
        {/* Top Summary Cards (Scroll away naturally on scroll down) */}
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
              type="button"
              onClick={() => setTab('directory')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                tab === 'directory' ? 'bg-[var(--color-primary)] text-white' : 'text-slate-600'
              }`}
            >
              Customers ({customers.length})
            </button>
            <button
              type="button"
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
            {/* Sticky Main Search Bar + Column Search Toggle + Excel Export */}
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm rounded-xl border border-slate-200 shadow-sm p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full md:w-96">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search customer name, phone, email, address..."
                    className="w-full pl-9 pr-8 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      title="Clear search"
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  {hasAnyFilter && (
                    <Button size="sm" variant="ghost" onClick={clearAllFilters}>
                      <X className="w-3.5 h-3.5 text-rose-600" />
                      <span>Clear Filters ({filteredCustomers.length}/{customers.length})</span>
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleExportExcel}
                    disabled={exportingExcel || customers.length === 0}
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <span>{exportingExcel ? 'Exporting...' : 'Export to Excel'}</span>
                  </Button>

                  <Button
                    size="sm"
                    variant={showColumnSearch ? 'primary' : 'outline'}
                    onClick={() => setShowColumnSearch((v) => !v)}
                    title="Toggle individual per-column search inputs"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>
                      Column Search
                      {activeColFilterCount > 0 ? ` (${activeColFilterCount})` : ''}
                    </span>
                  </Button>

                  <Badge tone={cloudApiConfigured ? 'teal' : 'navy'}>
                    {cloudApiConfigured ? 'Cloud API Active' : 'WhatsApp Batch Ready'}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Customer Details Table Card with Horizontal Slider & Single-Line Cells */}
            <Card className="overflow-hidden min-w-0">
              {/* Synced Horizontal Slider Bar */}
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 shrink-0">
                  <MoveHorizontal className="w-4 h-4 text-[var(--color-accent)]" />
                  <span className="hidden sm:inline">Slide Columns</span>
                </div>
                <button
                  type="button"
                  onClick={() => slideBy(-260)}
                  disabled={scrollPos <= 0}
                  title="Slide left"
                  className="p-1 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  aria-label="Scroll customer columns horizontally"
                  min={0}
                  max={Math.max(1, maxScroll)}
                  value={Math.min(scrollPos, Math.max(1, maxScroll))}
                  disabled={maxScroll <= 0}
                  onChange={handleSliderChange}
                  className="flex-1 h-2 bg-slate-200 rounded-lg accent-[var(--color-accent)] cursor-pointer disabled:opacity-40"
                />
                <button
                  type="button"
                  onClick={() => slideBy(260)}
                  disabled={maxScroll <= 0 || scrollPos >= maxScroll - 2}
                  title="Slide right"
                  className="p-1 rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-mono text-slate-500 shrink-0 w-16 text-right">
                  {maxScroll > 0 ? `${Math.round((scrollPos / maxScroll) * 100)}%` : 'Full'}
                </span>
              </div>

              <div
                ref={tableScrollRef}
                onScroll={syncScrollMetrics}
                className="w-full overflow-x-auto custom-scrollbar-x"
              >
                <table ref={tableElRef} className="w-full text-left text-sm border-collapse">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    {/* Optional Per-Column Search Inputs directly above Column Headers */}
                    {showColumnSearch && (
                      <tr className="bg-teal-50/70 border-b border-teal-200">
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.name}
                            onChange={(e) => setColFilter('name', e.target.value)}
                            placeholder="Filter Name..."
                            className="w-36 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.phone}
                            onChange={(e) => setColFilter('phone', e.target.value)}
                            placeholder="Filter Phone..."
                            className="w-32 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.email}
                            onChange={(e) => setColFilter('email', e.target.value)}
                            placeholder="Filter Email..."
                            className="w-40 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.address}
                            onChange={(e) => setColFilter('address', e.target.value)}
                            placeholder="Filter Address..."
                            className="w-40 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.dob}
                            onChange={(e) => setColFilter('dob', e.target.value)}
                            placeholder="YYYY-MM-DD..."
                            className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.consent}
                            onChange={(e) => setColFilter('consent', e.target.value)}
                            placeholder="In / Out..."
                            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.orders}
                            onChange={(e) => setColFilter('orders', e.target.value)}
                            placeholder="Orders..."
                            className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.spent}
                            onChange={(e) => setColFilter('spent', e.target.value)}
                            placeholder="Spent..."
                            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.balance}
                            onChange={(e) => setColFilter('balance', e.target.value)}
                            placeholder="Balance..."
                            className="w-24 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 whitespace-nowrap">
                          <input
                            type="text"
                            value={colFilters.joined}
                            onChange={(e) => setColFilter('joined', e.target.value)}
                            placeholder="Joined..."
                            className="w-28 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-normal normal-case text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                          />
                        </th>
                        <th className="px-3 py-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={clearAllFilters}
                            className="px-2.5 py-1 rounded bg-white border border-slate-300 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 normal-case"
                          >
                            Clear Filters
                          </button>
                        </th>
                      </tr>
                    )}

                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Name</th>
                      <th className="px-4 py-3 whitespace-nowrap">Phone</th>
                      <th className="px-4 py-3 whitespace-nowrap">Email</th>
                      <th className="px-4 py-3 whitespace-nowrap">Address</th>
                      <th className="px-4 py-3 whitespace-nowrap">DOB / Birthday</th>
                      <th className="px-4 py-3 whitespace-nowrap">Consent</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Orders</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Total Spent</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Due Balance</th>
                      <th className="px-4 py-3 whitespace-nowrap">Joined Date</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCustomers.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="px-4 py-10 text-center text-slate-500 whitespace-nowrap">
                          No customers match the current search or column filters.
                        </td>
                      </tr>
                    ) : (
                      filteredCustomers.map((c) => {
                        const isHighlighted = highlightedId === c._id;
                        return (
                          <tr
                            key={c._id}
                            ref={(el) => {
                              rowRefs.current[c._id] = el;
                            }}
                            className={`transition-colors ${
                              isHighlighted
                                ? 'bg-teal-50 ring-2 ring-inset ring-[var(--color-accent)]'
                                : 'hover:bg-slate-50/70'
                            }`}
                          >
                            <td className="px-4 py-3 font-semibold text-[#0F172A] whitespace-nowrap">
                              {c.name}
                            </td>
                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{c.phone}</td>
                            <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                              {c.email || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                              {c.address || '—'}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                              {c.dateOfBirth ? (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                                  <Cake className="w-3.5 h-3.5 text-[var(--color-accent)] shrink-0" />
                                  <span>{c.dateOfBirth}</span>
                                </span>
                              ) : (
                                <span className="text-slate-400">Not set</span>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {c.optedOut || c.marketingConsent === false ? (
                                <Badge tone="rose">Opted Out</Badge>
                              ) : (
                                <Badge tone="teal">Opted In</Badge>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-medium text-slate-700 whitespace-nowrap">
                              {c.invoiceCount || 0}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold text-[#0F172A] whitespace-nowrap">
                              {formatINR(c.totalSpent || 0)}
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <Badge tone={c.totalDueBalance > 0 ? 'rose' : 'teal'}>
                                {formatINR(c.totalDueBalance)}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                              {c.createdAt ? new Date(c.createdAt).toLocaleDateString('en-IN') : '—'}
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
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setHighlightedId(c._id);
                                  openHistory(c._id);
                                }}
                              >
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
                        );
                      })
                    )}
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
                    <th className="px-4 py-3 whitespace-nowrap">Date</th>
                    <th className="px-4 py-3 whitespace-nowrap">Festival Offer Title</th>
                    <th className="px-4 py-3 whitespace-nowrap">Discount Details</th>
                    <th className="px-4 py-3 whitespace-nowrap">Mode</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Targets</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Sent</th>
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
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(camp.createdAt).toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#0F172A] whitespace-nowrap">{camp.title}</td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{camp.discount}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge tone={camp.mode === 'CLOUD_API' ? 'teal' : 'navy'}>
                            {camp.mode === 'CLOUD_API' ? 'Cloud API Auto' : 'WhatsApp Web'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-medium whitespace-nowrap">{camp.totalTargets}</td>
                        <td className="px-4 py-3 text-right font-bold text-[#0D9488] whitespace-nowrap">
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
                <strong>WhatsApp Web 1-Click Batch Mode:</strong> Allow pop-ups in your browser so 1-Click Send opens WhatsApp chats for selected customers (or configure <code>WHATSAPP_CLOUD_TOKEN</code> for silent background delivery).
              </span>
            )}
          </div>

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

      {/* Customer Details & Purchase History Modal */}
      <Modal
        open={Boolean(historyData)}
        onClose={() => setHistoryData(null)}
        title={`Customer Details & History — ${historyData?.customer?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        {historyData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-slate-400">Phone:</span>
                <div className="font-semibold text-[#0F172A]">{historyData.customer?.phone || '—'}</div>
              </div>
              <div>
                <span className="text-slate-400">Date of Birth:</span>
                <div className="font-semibold text-[#0F172A]">{historyData.customer?.dateOfBirth || 'Not set'}</div>
              </div>
              <div>
                <span className="text-slate-400">Due Balance:</span>
                <div className="font-bold text-rose-600">{formatINR(historyData.customer?.totalDueBalance)}</div>
              </div>
            </div>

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

export default function CustomersPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Customers, DOB & Bulk Festival Offers">
          <div className="py-12 text-center text-sm text-slate-500">Loading customers...</div>
        </AppShell>
      }
    >
      <CustomersContent />
    </Suspense>
  );
}
