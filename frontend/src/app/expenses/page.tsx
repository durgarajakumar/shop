'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Plus,
  Upload,
  Trash2,
  Edit2,
  Calculator,
  ExternalLink,
  RotateCcw,
  FileSpreadsheet,
  TrendingUp,
  TrendingDown,
  Filter,
  Search,
  BarChart3,
  PieChart as PieChartIcon,
  Calendar,
  Wallet,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as ReTooltip,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { apiFetch, downloadWithAuth, formatINR, uploadFileToBackend } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

type DatePreset = 'ALL' | 'TODAY' | 'WEEK' | 'MONTH' | 'QUARTER' | 'CUSTOM';
type TimeGrain = 'daily' | 'weekly' | 'monthly';

interface CrossFilterState {
  category: string | null;
  paymentMethod: string | null;
  periodKey: string | null;
  periodGrain: TimeGrain | null;
  payee: string | null;
}

const CHART_COLORS = [
  '#0D9488',
  '#0F172A',
  '#2563EB',
  '#D97706',
  '#E11D48',
  '#7C3AED',
  '#059669',
  '#EA580C',
];

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  BANK: 'Bank Transfer',
  CARD: 'Card',
};

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function getDateWindow(preset: DatePreset, customFrom: string, customTo: string): { from?: Date; to?: Date } {
  const now = new Date();
  const today = startOfDay(now);
  if (preset === 'TODAY') {
    const end = new Date(today);
    end.setHours(23, 59, 59, 999);
    return { from: today, to: end };
  }
  if (preset === 'WEEK') {
    const dayOfWeek = today.getDay();
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const from = new Date(today);
    from.setDate(today.getDate() - diffToMon);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    return { from, to: end };
  }
  if (preset === 'MONTH') {
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    return { from, to: end };
  }
  if (preset === 'QUARTER') {
    const qStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const from = new Date(now.getFullYear(), qStartMonth, 1);
    const end = new Date(now.getFullYear(), qStartMonth + 3, 0, 23, 59, 59, 999);
    return { from, to: end };
  }
  if (preset === 'CUSTOM') {
    const res: { from?: Date; to?: Date } = {};
    if (customFrom) res.from = new Date(`${customFrom}T00:00:00`);
    if (customTo) res.to = new Date(`${customTo}T23:59:59.999`);
    return res;
  }
  return {};
}

function getBucketInfo(dateInput: string | Date, grain: TimeGrain): { key: string; label: string } {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return { key: 'unknown', label: 'Unknown' };

  if (grain === 'monthly') {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return {
      key: `${y}-${m}`,
      label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
    };
  }
  if (grain === 'weekly') {
    const day = startOfDay(d);
    const diff = day.getDay() === 0 ? 6 : day.getDay() - 1;
    day.setDate(day.getDate() - diff);
    const key = day.toISOString().slice(0, 10);
    return {
      key,
      label: `Wk ${day.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`,
    };
  }
  const key = d.toISOString().slice(0, 10);
  return {
    key,
    label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
  };
}

function getPayeeName(exp: any): string {
  return (exp.vendor || exp.createdBy?.name || 'General Store').trim();
}

function ExpensesContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search');
  const canEdit = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [tab, setTab] = useState<'expenses' | 'cash'>('expenses');
  const [allExpenses, setAllExpenses] = useState<any[]>([]);
  const [revenueSeries, setRevenueSeries] = useState<any[]>([]);
  const [categories, setCategories] = useState<string[]>([
    'Purchase',
    'Salary',
    'Rent',
    'Electricity',
    'Transport',
    'Maintenance',
    'Other',
  ]);

  // Top Slicers
  const [datePreset, setDatePreset] = useState<DatePreset>('ALL');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [slicerCategory, setSlicerCategory] = useState('ALL');
  const [slicerPayment, setSlicerPayment] = useState('ALL');
  const [slicerPayee, setSlicerPayee] = useState('ALL');
  const [ledgerSearch, setLedgerSearch] = useState('');

  // Chart Toggles & Power BI Cross-Filter
  const [trendGrain, setTrendGrain] = useState<TimeGrain>('monthly');
  const [topRankMode, setTopRankMode] = useState<'CATEGORY' | 'PAYEE'>('CATEGORY');
  const [crossFilter, setCrossFilter] = useState<CrossFilterState>({
    category: null,
    paymentMethod: null,
    periodKey: null,
    periodGrain: null,
    payee: null,
  });

  // Exports
  const [exportingType, setExportingType] = useState<'xlsx' | 'csv' | null>(null);

  // Add / Edit Expense Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<any>(null);
  const [customCategory, setCustomCategory] = useState('');
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    category: 'Purchase',
    subcategory: '',
    vendor: '',
    amount: '',
    paymentMethod: 'CASH',
    description: '',
    receiptUrl: '',
  });
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState('');

  // Cash Drawer Reconciliation
  const [reconDate, setReconDate] = useState(new Date().toISOString().slice(0, 10));
  const [cashSummary, setCashSummary] = useState<any>(null);
  const [openingCash, setOpeningCash] = useState('1000');
  const [actualClosingCash, setActualClosingCash] = useState('');
  const [reconNote, setReconNote] = useState('');

  const loadAnalytics = useCallback(async () => {
    const data = await apiFetch('/expenses/analytics');
    setAllExpenses(data.expenses || []);
    setRevenueSeries(data.revenueSeries || []);
    if (data?.categories?.length) {
      setCategories(data.categories);
    }
  }, []);

  const loadCashSummary = useCallback(async () => {
    const res = await apiFetch(`/expenses/cash-reconciliation?date=${reconDate}`);
    setCashSummary(res);
  }, [reconDate]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  useEffect(() => {
    loadCashSummary();
  }, [loadCashSummary]);

  useEffect(() => {
    if (urlSearch !== null) {
      setTab('expenses');
      setLedgerSearch(urlSearch);
    }
  }, [urlSearch]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>(categories);
    allExpenses.forEach((e) => {
      if (e.category) set.add(e.category);
    });
    return Array.from(set);
  }, [categories, allExpenses]);

  const availablePayees = useMemo(() => {
    const set = new Set<string>();
    allExpenses.forEach((e) => set.add(getPayeeName(e)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [allExpenses]);

  const dateWindow = useMemo(
    () => getDateWindow(datePreset, customFrom, customTo),
    [datePreset, customFrom, customTo],
  );

  const matchesSlicers = useCallback(
    (exp: any, includeDate = true) => {
      if (includeDate) {
        const d = new Date(exp.date);
        if (dateWindow.from && d < dateWindow.from) return false;
        if (dateWindow.to && d > dateWindow.to) return false;
      }
      if (slicerCategory !== 'ALL' && exp.category !== slicerCategory) return false;
      if (slicerPayment !== 'ALL' && exp.paymentMethod !== slicerPayment) return false;
      if (slicerPayee !== 'ALL' && getPayeeName(exp) !== slicerPayee) return false;
      if (ledgerSearch.trim()) {
        const q = ledgerSearch.trim().toLowerCase();
        const hay = `${exp.category} ${exp.subcategory || ''} ${getPayeeName(exp)} ${exp.paymentMethod} ${exp.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    },
    [dateWindow, slicerCategory, slicerPayment, slicerPayee, ledgerSearch],
  );

  const matchesCrossFilter = useCallback(
    (exp: any, omit?: keyof CrossFilterState) => {
      if (omit !== 'category' && crossFilter.category && exp.category !== crossFilter.category) {
        return false;
      }
      if (
        omit !== 'paymentMethod' &&
        crossFilter.paymentMethod &&
        exp.paymentMethod !== crossFilter.paymentMethod
      ) {
        return false;
      }
      if (omit !== 'payee' && crossFilter.payee && getPayeeName(exp) !== crossFilter.payee) {
        return false;
      }
      if (omit !== 'periodKey' && crossFilter.periodKey && crossFilter.periodGrain) {
        const bucket = getBucketInfo(exp.date, crossFilter.periodGrain);
        if (bucket.key !== crossFilter.periodKey) return false;
      }
      return true;
    },
    [crossFilter],
  );

  // Filtered datasets
  const slicerExpenses = useMemo(
    () => allExpenses.filter((e) => matchesSlicers(e, true)),
    [allExpenses, matchesSlicers],
  );

  const filteredExpenses = useMemo(
    () => slicerExpenses.filter((e) => matchesCrossFilter(e)),
    [slicerExpenses, matchesCrossFilter],
  );

  const filteredRevenueSeries = useMemo(() => {
    return revenueSeries.filter((rev) => {
      const d = new Date(rev.date);
      if (dateWindow.from && d < dateWindow.from) return false;
      if (dateWindow.to && d > dateWindow.to) return false;
      if (crossFilter.periodKey && crossFilter.periodGrain) {
        const bucket = getBucketInfo(rev.date, crossFilter.periodGrain);
        if (bucket.key !== crossFilter.periodKey) return false;
      }
      return true;
    });
  }, [revenueSeries, dateWindow, crossFilter]);

  // Power BI KPI Calculations
  const kpis = useMemo(() => {
    const totalFiltered = filteredExpenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    // Month-over-Month variance (current calendar month vs previous month, respecting category/payment/payee slicers & cross-filters)
    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth();
    const prevDate = new Date(curY, curM - 1, 1);
    const prevY = prevDate.getFullYear();
    const prevM = prevDate.getMonth();

    let curMonthSpend = 0;
    let prevMonthSpend = 0;
    allExpenses.forEach((e) => {
      if (!matchesSlicers(e, false) || !matchesCrossFilter(e, 'periodKey')) return;
      const d = new Date(e.date);
      if (d.getFullYear() === curY && d.getMonth() === curM) curMonthSpend += Number(e.amount || 0);
      if (d.getFullYear() === prevY && d.getMonth() === prevM) prevMonthSpend += Number(e.amount || 0);
    });

    const momVariancePct =
      prevMonthSpend > 0
        ? ((curMonthSpend - prevMonthSpend) / prevMonthSpend) * 100
        : curMonthSpend > 0
        ? 100
        : 0;

    // Average Daily Spend across unique days present (or span)
    const uniqueDays = new Set(
      filteredExpenses.map((e) => new Date(e.date).toISOString().slice(0, 10)),
    );
    const avgDailySpend = uniqueDays.size > 0 ? totalFiltered / uniqueDays.size : 0;

    // Highest Spend Category
    const catTotals = new Map<string, number>();
    filteredExpenses.forEach((e) => {
      catTotals.set(e.category, (catTotals.get(e.category) || 0) + Number(e.amount || 0));
    });
    let topCategory = 'None';
    let topCategoryAmount = 0;
    catTotals.forEach((amt, cat) => {
      if (amt > topCategoryAmount) {
        topCategory = cat;
        topCategoryAmount = amt;
      }
    });
    const topCategoryShare = totalFiltered > 0 ? (topCategoryAmount / totalFiltered) * 100 : 0;

    // Expense-to-Revenue Ratio
    const totalSales = filteredRevenueSeries.reduce((s, r) => s + Number(r.grandTotal || 0), 0);
    const expenseToRevenuePct = totalSales > 0 ? (totalFiltered / totalSales) * 100 : 0;

    return {
      totalFiltered,
      curMonthSpend,
      prevMonthSpend,
      momVariancePct,
      avgDailySpend,
      activeDays: uniqueDays.size,
      topCategory,
      topCategoryAmount,
      topCategoryShare,
      totalSales,
      expenseToRevenuePct,
    };
  }, [filteredExpenses, filteredRevenueSeries, allExpenses, matchesSlicers, matchesCrossFilter]);

  // Chart 1 Data: Category Donut
  const categoryChartData = useMemo(() => {
    const base = slicerExpenses.filter((e) => matchesCrossFilter(e, 'category'));
    const map = new Map<string, number>();
    base.forEach((e) => {
      map.set(e.category, (map.get(e.category) || 0) + Number(e.amount || 0));
    });
    const totalSum = Array.from(map.values()).reduce((s, v) => s + v, 0);
    return Array.from(map.entries())
      .map(([name, value], idx) => ({
        name,
        value: Number(value.toFixed(2)),
        pct: totalSum > 0 ? Number(((value / totalSum) * 100).toFixed(1)) : 0,
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value);
  }, [slicerExpenses, matchesCrossFilter]);

  // Chart 2 Data: Expense Trend (Daily / Weekly / Monthly)
  const trendChartData = useMemo(() => {
    const base = slicerExpenses.filter((e) => matchesCrossFilter(e, 'periodKey'));
    const map = new Map<string, { key: string; label: string; amount: number }>();
    base.forEach((e) => {
      const b = getBucketInfo(e.date, trendGrain);
      const existing = map.get(b.key);
      if (existing) existing.amount += Number(e.amount || 0);
      else map.set(b.key, { key: b.key, label: b.label, amount: Number(e.amount || 0) });
    });
    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map((item) => ({ ...item, amount: Number(item.amount.toFixed(2)) }));
  }, [slicerExpenses, matchesCrossFilter, trendGrain]);

  // Chart 3 Data: Expense vs Sales / Net Profit Comparison (always respects trendGrain or monthly)
  const comparisonChartData = useMemo(() => {
    const expBase = slicerExpenses.filter((e) => matchesCrossFilter(e, 'periodKey'));
    const revBase = revenueSeries.filter((rev) => {
      const d = new Date(rev.date);
      if (dateWindow.from && d < dateWindow.from) return false;
      if (dateWindow.to && d > dateWindow.to) return false;
      return true;
    });

    const bucketMap = new Map<
      string,
      { key: string; label: string; sales: number; expenses: number; netProfit: number }
    >();

    revBase.forEach((r) => {
      const b = getBucketInfo(r.date, trendGrain);
      const cur = bucketMap.get(b.key) || {
        key: b.key,
        label: b.label,
        sales: 0,
        expenses: 0,
        netProfit: 0,
      };
      cur.sales += Number(r.grandTotal || 0);
      cur.netProfit += Number(r.netAmount || 0) - Number(r.cogs || 0);
      bucketMap.set(b.key, cur);
    });

    expBase.forEach((e) => {
      const b = getBucketInfo(e.date, trendGrain);
      const cur = bucketMap.get(b.key) || {
        key: b.key,
        label: b.label,
        sales: 0,
        expenses: 0,
        netProfit: 0,
      };
      cur.expenses += Number(e.amount || 0);
      cur.netProfit -= Number(e.amount || 0);
      bucketMap.set(b.key, cur);
    });

    return Array.from(bucketMap.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-12)
      .map((item) => ({
        ...item,
        sales: Number(item.sales.toFixed(2)),
        expenses: Number(item.expenses.toFixed(2)),
        netProfit: Number(item.netProfit.toFixed(2)),
      }));
  }, [slicerExpenses, revenueSeries, dateWindow, matchesCrossFilter, trendGrain]);

  // Chart 4 Data: Top Categories or Payees (Horizontal Bar)
  const topRankData = useMemo(() => {
    const omitKey = topRankMode === 'CATEGORY' ? 'category' : 'payee';
    const base = slicerExpenses.filter((e) => matchesCrossFilter(e, omitKey));
    const map = new Map<string, number>();
    base.forEach((e) => {
      const key = topRankMode === 'CATEGORY' ? e.category : getPayeeName(e);
      map.set(key, (map.get(key) || 0) + Number(e.amount || 0));
    });
    return Array.from(map.entries())
      .map(([name, amount]) => ({ name, amount: Number(amount.toFixed(2)) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 7);
  }, [slicerExpenses, matchesCrossFilter, topRankMode]);

  const toggleCrossCategory = (cat: string) => {
    setCrossFilter((prev) => ({
      ...prev,
      category: prev.category === cat ? null : cat,
    }));
  };

  const toggleCrossPayee = (payee: string) => {
    setCrossFilter((prev) => ({
      ...prev,
      payee: prev.payee === payee ? null : payee,
    }));
  };

  const toggleCrossPeriod = (key: string) => {
    setCrossFilter((prev) =>
      prev.periodKey === key && prev.periodGrain === trendGrain
        ? { ...prev, periodKey: null, periodGrain: null }
        : { ...prev, periodKey: key, periodGrain: trendGrain },
    );
  };

  const hasActiveFilters =
    datePreset !== 'ALL' ||
    slicerCategory !== 'ALL' ||
    slicerPayment !== 'ALL' ||
    slicerPayee !== 'ALL' ||
    ledgerSearch.trim().length > 0 ||
    Boolean(
      crossFilter.category ||
        crossFilter.paymentMethod ||
        crossFilter.periodKey ||
        crossFilter.payee,
    );

  const resetAllSlicers = () => {
    setDatePreset('ALL');
    setCustomFrom('');
    setCustomTo('');
    setSlicerCategory('ALL');
    setSlicerPayment('ALL');
    setSlicerPayee('ALL');
    setLedgerSearch('');
    setCrossFilter({
      category: null,
      paymentMethod: null,
      periodKey: null,
      periodGrain: null,
      payee: null,
    });
  };

  const handleExportPowerBi = async (format: 'xlsx' | 'csv') => {
    setExportingType(format);
    try {
      const qs = new URLSearchParams({ format });
      if (filteredExpenses.length > 0 && filteredExpenses.length < allExpenses.length) {
        qs.set('ids', filteredExpenses.map((e) => e._id).join(','));
      }
      const stamp = new Date().toISOString().slice(0, 10);
      await downloadWithAuth(
        `/expenses/export/powerbi?${qs.toString()}`,
        `glorry-bibbles-expenses-powerbi-${stamp}.${format}`,
      );
    } catch (err: any) {
      alert(err.message || 'Power BI export failed');
    } finally {
      setExportingType(null);
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadNote('');
    try {
      const res = await uploadFileToBackend(file, 'receipts');
      setForm((prev) => ({ ...prev, receiptUrl: res.url }));
      setUploadNote(
        res.storage === 'cloudinary'
          ? 'Receipt uploaded to Cloudinary'
          : 'Saved locally (Add Cloudinary keys in backend/.env for cloud upload)',
      );
    } catch (err: any) {
      setUploadNote(err.message);
    } finally {
      setUploading(false);
    }
  };

  const openAddModal = () => {
    setEditingExpense(null);
    setCustomCategory('');
    setUploadNote('');
    setForm({
      date: new Date().toISOString().slice(0, 10),
      category: availableCategories[0] || 'Purchase',
      subcategory: '',
      vendor: '',
      amount: '',
      paymentMethod: 'CASH',
      description: '',
      receiptUrl: '',
    });
    setModalOpen(true);
  };

  const openEditModal = (exp: any) => {
    setEditingExpense(exp);
    setCustomCategory('');
    setUploadNote('');
    setForm({
      date: exp.date ? new Date(exp.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      category: exp.category || 'Purchase',
      subcategory: exp.subcategory || '',
      vendor: exp.vendor || '',
      amount: String(exp.amount ?? ''),
      paymentMethod: exp.paymentMethod || 'CASH',
      description: exp.description || '',
      receiptUrl: exp.receiptUrl || '',
    });
    setModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenCat = form.category === '__CUSTOM__' ? customCategory.trim() : form.category;
    if (!chosenCat) return alert('Enter a category name');

    const payload = {
      date: form.date,
      category: chosenCat,
      subcategory: form.subcategory.trim(),
      vendor: form.vendor.trim(),
      amount: Number(form.amount),
      paymentMethod: form.paymentMethod,
      description: form.description,
      receiptUrl: form.receiptUrl,
    };

    if (editingExpense) {
      await apiFetch(`/expenses/${editingExpense._id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    } else {
      await apiFetch('/expenses', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    setModalOpen(false);
    setEditingExpense(null);
    await loadAnalytics();
    await loadCashSummary();
  };

  const handleDeleteExpense = async (id: string) => {
    if (!confirm('Delete this expense record?')) return;
    await apiFetch(`/expenses/${id}`, { method: 'DELETE' });
    await loadAnalytics();
    await loadCashSummary();
  };

  const expectedClosing =
    (Number(openingCash) || 0) +
    (cashSummary?.cashSales || 0) -
    (cashSummary?.cashExpenses || 0);

  const handleSaveRecon = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/expenses/cash-reconciliation', {
      method: 'POST',
      body: JSON.stringify({
        date: reconDate,
        openingCash: Number(openingCash) || 0,
        actualClosingCash: Number(actualClosingCash) || 0,
        note: reconNote,
      }),
    });
    setActualClosingCash('');
    setReconNote('');
    await loadCashSummary();
  };

  return (
    <AppShell
      title="Expenses & Power BI Analytics"
      subtitle="Interactive BI cross-filtering workspace, KPI tracking, cash reconciliation & Power BI exports"
    >
      <div className="space-y-5 min-w-0">
        {/* Top Mode Tabs & Primary Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
            <button
              type="button"
              onClick={() => setTab('expenses')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium inline-flex items-center gap-1.5 ${
                tab === 'expenses' ? 'bg-[#0F172A] text-white' : 'text-slate-600'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              <span>Expense BI Workspace</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('cash')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium inline-flex items-center gap-1.5 ${
                tab === 'cash' ? 'bg-[#0F172A] text-white' : 'text-slate-600'
              }`}
            >
              <Calculator className="w-4 h-4" />
              <span>Cash Drawer Reconciliation</span>
            </button>
          </div>

          {tab === 'expenses' && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={exportingType !== null || filteredExpenses.length === 0}
                onClick={() => handleExportPowerBi('csv')}
              >
                <FileSpreadsheet className="w-4 h-4 text-slate-600" />
                <span>{exportingType === 'csv' ? 'Exporting...' : 'Power BI (.csv)'}</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={exportingType !== null || filteredExpenses.length === 0}
                onClick={() => handleExportPowerBi('xlsx')}
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>{exportingType === 'xlsx' ? 'Exporting...' : 'Export for Power BI (.xlsx)'}</span>
              </Button>
              {canEdit && (
                <Button onClick={openAddModal}>
                  <Plus className="w-4 h-4" />
                  <span>Log Expense</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {tab === 'expenses' ? (
          <>
            {/* Interactive Power BI Slicer Bar */}
            <Card className="p-4 space-y-3 bg-gradient-to-r from-white to-slate-50/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                  <Filter className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                  <span>Interactive BI Slicers</span>
                </div>
                {hasActiveFilters && (
                  <Button size="sm" variant="outline" onClick={resetAllSlicers}>
                    <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                    <span>Reset Slicers</span>
                  </Button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <Select
                  label="Date Range"
                  value={datePreset}
                  onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                >
                  <option value="ALL">All Time</option>
                  <option value="TODAY">Today</option>
                  <option value="WEEK">This Week</option>
                  <option value="MONTH">This Month</option>
                  <option value="QUARTER">This Quarter</option>
                  <option value="CUSTOM">Custom Range</option>
                </Select>

                <Select
                  label="Expense Category"
                  value={slicerCategory}
                  onChange={(e) => setSlicerCategory(e.target.value)}
                >
                  <option value="ALL">All Categories</option>
                  {availableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>

                <Select
                  label="Payment Mode"
                  value={slicerPayment}
                  onChange={(e) => setSlicerPayment(e.target.value)}
                >
                  <option value="ALL">All Payment Modes</option>
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="BANK">Bank Transfer</option>
                  <option value="CARD">Card</option>
                </Select>

                <Select
                  label="Staff / Vendor"
                  value={slicerPayee}
                  onChange={(e) => setSlicerPayee(e.target.value)}
                >
                  <option value="ALL">All Staff &amp; Vendors</option>
                  {availablePayees.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </Select>
              </div>

              {datePreset === 'CUSTOM' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <Input
                    label="Custom From Date"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                  />
                  <Input
                    label="Custom To Date"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                  />
                </div>
              )}

              {/* Active Chart Cross-Filter Pills */}
              {(crossFilter.category || crossFilter.payee || crossFilter.periodKey) && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 text-xs">
                  <span className="font-semibold text-slate-500">Chart Cross-Filters:</span>
                  {crossFilter.category && (
                    <button
                      type="button"
                      onClick={() => setCrossFilter((p) => ({ ...p, category: null }))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 border border-teal-300 text-teal-800 font-semibold"
                    >
                      <span>Category: {crossFilter.category}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {crossFilter.periodKey && (
                    <button
                      type="button"
                      onClick={() =>
                        setCrossFilter((p) => ({ ...p, periodKey: null, periodGrain: null }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-300 text-blue-800 font-semibold"
                    >
                      <span>
                        Period ({crossFilter.periodGrain}): {crossFilter.periodKey}
                      </span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                  {crossFilter.payee && (
                    <button
                      type="button"
                      onClick={() => setCrossFilter((p) => ({ ...p, payee: null }))}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 font-semibold"
                    >
                      <span>Payee/Staff: {crossFilter.payee}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </Card>

            {/* 5 Power BI-Style KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
              <Card className="p-4 border-l-4 border-l-[#0F172A]">
                <div className="text-[11px] font-semibold uppercase text-slate-500 flex items-center justify-between">
                  <span>Total Expenses</span>
                  <Wallet className="w-4 h-4 text-[#0F172A]" />
                </div>
                <div className="text-xl font-bold text-[#0F172A] mt-1.5">
                  {formatINR(kpis.totalFiltered)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {filteredExpenses.length} expense transaction(s)
                </div>
              </Card>

              <Card className="p-4 border-l-4 border-l-[var(--color-accent)]">
                <div className="text-[11px] font-semibold uppercase text-slate-500 flex items-center justify-between">
                  <span>This Month vs Last</span>
                  {kpis.momVariancePct <= 0 ? (
                    <TrendingDown className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <TrendingUp className="w-4 h-4 text-rose-600" />
                  )}
                </div>
                <div className="text-xl font-bold text-[#0F172A] mt-1.5">
                  {formatINR(kpis.curMonthSpend)}
                </div>
                <div className="flex items-center gap-1.5 mt-1">
                  <span
                    className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      kpis.momVariancePct <= 0
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {kpis.momVariancePct >= 0 ? '+' : ''}
                    {kpis.momVariancePct.toFixed(1)}%
                  </span>
                  <span className="text-[11px] text-slate-400">
                    vs {formatINR(kpis.prevMonthSpend)}
                  </span>
                </div>
              </Card>

              <Card className="p-4 border-l-4 border-l-blue-600">
                <div className="text-[11px] font-semibold uppercase text-slate-500 flex items-center justify-between">
                  <span>Average Daily Spend</span>
                  <Calendar className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-xl font-bold text-[#0F172A] mt-1.5">
                  {formatINR(kpis.avgDailySpend)}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Across {kpis.activeDays} active spend day(s)
                </div>
              </Card>

              <Card className="p-4 border-l-4 border-l-amber-500">
                <div className="text-[11px] font-semibold uppercase text-slate-500 flex items-center justify-between">
                  <span>Highest Spend Category</span>
                  <PieChartIcon className="w-4 h-4 text-amber-500" />
                </div>
                <div className="text-lg font-bold text-[#0F172A] mt-1.5 truncate">
                  {kpis.topCategory}
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  {formatINR(kpis.topCategoryAmount)} ({kpis.topCategoryShare.toFixed(1)}%)
                </div>
              </Card>

              <Card className="p-4 border-l-4 border-l-rose-600">
                <div className="text-[11px] font-semibold uppercase text-slate-500 flex items-center justify-between">
                  <span>Expense / Revenue Ratio</span>
                  <BarChart3 className="w-4 h-4 text-rose-600" />
                </div>
                <div className="text-xl font-bold text-[#0F172A] mt-1.5">
                  {kpis.expenseToRevenuePct.toFixed(1)}%
                </div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Sales: {formatINR(kpis.totalSales)}
                </div>
              </Card>
            </div>

            {/* 4 Interactive Cross-Filtering Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Visual 1: Expense Breakdown by Category (Donut) */}
              <Card className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Expense Breakdown by Category
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Click any slice to cross-filter dashboard (click again to clear)
                    </p>
                  </div>
                  {crossFilter.category && (
                    <Badge tone="teal">{crossFilter.category}</Badge>
                  )}
                </div>

                {categoryChartData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                    No category data for selected filters
                  </div>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryChartData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={86}
                          paddingAngle={2}
                          onClick={(entry: any) => {
                            if (entry?.name) toggleCrossCategory(entry.name);
                          }}
                          className="cursor-pointer outline-none"
                        >
                          {categoryChartData.map((entry) => {
                            const dimmed =
                              crossFilter.category && crossFilter.category !== entry.name;
                            return (
                              <Cell
                                key={entry.name}
                                fill={entry.color}
                                fillOpacity={dimmed ? 0.28 : 1}
                                stroke={crossFilter.category === entry.name ? '#0F172A' : '#FFFFFF'}
                                strokeWidth={crossFilter.category === entry.name ? 2 : 1}
                              />
                            );
                          })}
                        </Pie>
                        <ReTooltip
                          formatter={(value: any, _name: any, item: any) => [
                            `${formatINR(Number(value))} (${item?.payload?.pct || 0}%)`,
                            item?.payload?.name || 'Category',
                          ]}
                        />
                        <Legend
                          verticalAlign="bottom"
                          height={32}
                          formatter={(value: string) => (
                            <span className="text-xs text-slate-700">{value}</span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              {/* Visual 2: Daily / Weekly / Monthly Expense Trend */}
              <Card className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Expense Trend ({trendGrain.charAt(0).toUpperCase() + trendGrain.slice(1)})
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Click any point or column to filter by time period
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                    {(['daily', 'weekly', 'monthly'] as TimeGrain[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setTrendGrain(g)}
                        className={`px-2.5 py-1 rounded-md font-semibold capitalize ${
                          trendGrain === g
                            ? 'bg-[var(--color-accent)] text-white'
                            : 'text-slate-600 hover:text-[#0F172A]'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                {trendChartData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                    No trend data for selected filters
                  </div>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={trendChartData}
                        onClick={(state: any) => {
                          const key = state?.activePayload?.[0]?.payload?.key;
                          if (key) toggleCrossPeriod(key);
                        }}
                        className="cursor-pointer"
                      >
                        <defs>
                          <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#0D9488" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                        />
                        <ReTooltip formatter={(v: any) => [formatINR(Number(v)), 'Expenses']} />
                        <Area
                          type="monotone"
                          dataKey="amount"
                          stroke="#0D9488"
                          strokeWidth={2.5}
                          fill="url(#expGrad)"
                          activeDot={{ r: 6 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              {/* Visual 3: Expense vs. Sales / Net Profit Comparison */}
              <Card className="p-5 space-y-3">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Expense vs. Sales &amp; Net Profit
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Click any period bar cluster to cross-filter
                  </p>
                </div>

                {comparisonChartData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                    No sales or expense records for comparison
                  </div>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={comparisonChartData}
                        onClick={(state: any) => {
                          const key = state?.activePayload?.[0]?.payload?.key;
                          if (key) toggleCrossPeriod(key);
                        }}
                        className="cursor-pointer"
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                        />
                        <ReTooltip formatter={(v: any, name: string) => [formatINR(Number(v)), name]} />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Bar dataKey="sales" name="Sales" fill="#0F172A" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="expenses" name="Expenses" fill="#E11D48" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="netProfit" name="Net Profit" fill="#0D9488" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>

              {/* Visual 4: Top Expense Categories or Payees (Horizontal Bar) */}
              <Card className="p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      Top {topRankMode === 'CATEGORY' ? 'Expense Categories' : 'Payees & Staff'}
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Click any horizontal bar to cross-filter
                    </p>
                  </div>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setTopRankMode('CATEGORY')}
                      className={`px-2.5 py-1 rounded-md font-semibold ${
                        topRankMode === 'CATEGORY'
                          ? 'bg-[#0F172A] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Categories
                    </button>
                    <button
                      type="button"
                      onClick={() => setTopRankMode('PAYEE')}
                      className={`px-2.5 py-1 rounded-md font-semibold ${
                        topRankMode === 'PAYEE'
                          ? 'bg-[#0F172A] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Payees / Staff
                    </button>
                  </div>
                </div>

                {topRankData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-400">
                    No ranking data available
                  </div>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={topRankData}
                        layout="vertical"
                        margin={{ left: 16, right: 20 }}
                        onClick={(state: any) => {
                          const name = state?.activePayload?.[0]?.payload?.name;
                          if (!name) return;
                          if (topRankMode === 'CATEGORY') toggleCrossCategory(name);
                          else toggleCrossPayee(name);
                        }}
                        className="cursor-pointer"
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 11, fill: '#64748B' }}
                          tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={105}
                          tick={{ fontSize: 11, fill: '#0F172A' }}
                        />
                        <ReTooltip formatter={(v: any) => [formatINR(Number(v)), 'Spend']} />
                        <Bar dataKey="amount" radius={[0, 4, 4, 0]}>
                          {topRankData.map((entry, idx) => {
                            const activeVal =
                              topRankMode === 'CATEGORY'
                                ? crossFilter.category
                                : crossFilter.payee;
                            const dimmed = activeVal && activeVal !== entry.name;
                            return (
                              <Cell
                                key={entry.name}
                                fill={CHART_COLORS[idx % CHART_COLORS.length]}
                                fillOpacity={dimmed ? 0.3 : 1}
                              />
                            );
                          })}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Card>
            </div>

            {/* Searchable Single-Line Expense Ledger Underneath */}
            <Card className="overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Expense Ledger ({filteredExpenses.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Synchronized with all slicers &amp; Power BI chart cross-filters
                  </p>
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={ledgerSearch}
                    onChange={(e) => setLedgerSearch(e.target.value)}
                    placeholder="Search notes, payee, category..."
                    className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-sm focus:border-[var(--color-accent)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="overflow-x-auto custom-scrollbar-x">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 whitespace-nowrap">Date</th>
                      <th className="px-4 py-3 whitespace-nowrap">Category</th>
                      <th className="px-4 py-3 whitespace-nowrap">Subcategory</th>
                      <th className="px-4 py-3 whitespace-nowrap">Payee / Staff</th>
                      <th className="px-4 py-3 whitespace-nowrap">Payment Mode</th>
                      <th className="px-4 py-3 whitespace-nowrap">Notes</th>
                      <th className="px-4 py-3 whitespace-nowrap">Receipt</th>
                      <th className="px-4 py-3 text-right whitespace-nowrap">Amount</th>
                      {canEdit && <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={canEdit ? 9 : 8} className="px-4 py-10 text-center text-slate-500">
                          No expense records match the active slicers / cross-filters.
                        </td>
                      </tr>
                    ) : (
                      filteredExpenses.map((e) => (
                        <tr key={e._id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                            {new Date(e.date).toLocaleDateString('en-IN')}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <Badge tone="navy">{e.category}</Badge>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                            {e.subcategory || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#0F172A] whitespace-nowrap">
                            {getPayeeName(e)}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                            {PAYMENT_LABELS[e.paymentMethod] || e.paymentMethod}
                          </td>
                          <td className="px-4 py-3 text-slate-700 whitespace-nowrap max-w-xs truncate">
                            {e.description || '—'}
                          </td>
                          <td className="px-4 py-3 text-xs whitespace-nowrap">
                            {e.receiptUrl ? (
                              <a
                                href={e.receiptUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#0D9488] hover:underline whitespace-nowrap"
                              >
                                <span>View Receipt</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span className="text-slate-400">No file</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-rose-600 whitespace-nowrap">
                            {formatINR(e.amount)}
                          </td>
                          {canEdit && (
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Edit Expense"
                                onClick={() => openEditModal(e)}
                              >
                                <Edit2 className="w-3.5 h-3.5 text-slate-600" />
                              </Button>
                              {user?.role === 'ADMIN' && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  title="Delete Expense"
                                  onClick={() => handleDeleteExpense(e._id)}
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                                </Button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        ) : (
          /* Daily Cash Drawer Reconciliation */
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Calculator className="w-4 h-4 text-[#0D9488]" />
                <h2 className="text-sm font-bold text-[#0F172A]">Daily Shift Cash Drawer Formula</h2>
              </div>
              <p className="text-xs text-slate-500">
                Opening Cash + Cash Sales &minus; Cash Expenses = Expected Closing Cash
              </p>

              <form onSubmit={handleSaveRecon} className="space-y-3">
                <Input label="Shift Date" type="date" value={reconDate} onChange={(e) => setReconDate(e.target.value)} />
                <div className="grid grid-cols-2 gap-3 text-xs bg-[#F8FAFC] p-3 rounded-lg border border-slate-200">
                  <div>
                    <span className="text-slate-500">Today&apos;s Cash Sales:</span>
                    <div className="text-base font-bold text-[#0D9488]">
                      {formatINR(cashSummary?.cashSales)}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Today&apos;s Cash Expenses:</span>
                    <div className="text-base font-bold text-rose-600">
                      {formatINR(cashSummary?.cashExpenses)}
                    </div>
                  </div>
                </div>

                <Input
                  label="Opening Cash in Drawer (₹)"
                  type="number"
                  min={0}
                  required
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                />

                <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 flex justify-between items-center text-sm font-bold text-[#0F172A]">
                  <span>Expected Closing Cash:</span>
                  <span className="text-[#0D9488]">{formatINR(expectedClosing)}</span>
                </div>

                <Input
                  label="Actual Physical Cash Counted (₹)"
                  type="number"
                  min={0}
                  required
                  value={actualClosingCash}
                  onChange={(e) => setActualClosingCash(e.target.value)}
                />
                <Input label="Shift Note" value={reconNote} onChange={(e) => setReconNote(e.target.value)} />

                {canEdit && (
                  <Button type="submit" className="w-full">
                    Close Shift &amp; Save Reconciliation
                  </Button>
                )}
              </form>
            </Card>

            <Card className="p-5">
              <h2 className="text-sm font-bold text-[#0F172A] mb-3">Recent Shift Reconciliations</h2>
              <div className="space-y-2.5">
                {(cashSummary?.history || []).map((h: any) => (
                  <div key={h._id} className="p-3 rounded-lg border border-slate-200 text-xs flex justify-between items-center">
                    <div>
                      <div className="font-bold text-[#0F172A]">{h.date}</div>
                      <div className="text-slate-500">
                        Open: {formatINR(h.openingCash)} &bull; Expected: {formatINR(h.expectedClosingCash)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">Actual: {formatINR(h.actualClosingCash)}</div>
                      <Badge tone={h.variance === 0 ? 'teal' : 'amber'}>
                        Variance: {formatINR(h.variance)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        )}
      </div>

      {/* Add / Edit Expense Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingExpense ? 'Edit Operating Expense' : 'Log Operating Expense'}
      >
        <form onSubmit={handleSaveExpense} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Date"
              type="date"
              required
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
            />
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="__CUSTOM__">+ Custom Category</option>
            </Select>
          </div>

          {form.category === '__CUSTOM__' && (
            <Input
              label="Custom Category Name"
              required
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="e.g., Internet / Marketing"
            />
          )}

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Subcategory (Optional)"
              value={form.subcategory}
              onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
              placeholder="e.g., Packaging / EB Bill"
            />
            <Input
              label="Vendor / Staff Payee (Optional)"
              value={form.vendor}
              onChange={(e) => setForm({ ...form, vendor: e.target.value })}
              placeholder="e.g., TANGEDCO / Staff"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Amount (₹)"
              type="number"
              min={0}
              step="0.01"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
            <Select
              label="Payment Method"
              value={form.paymentMethod}
              onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
            >
              <option value="CASH">Cash</option>
              <option value="UPI">UPI</option>
              <option value="BANK">Bank Transfer</option>
              <option value="CARD">Card</option>
            </Select>
          </div>

          <Input
            label="Notes / Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Details of expense..."
          />

          <div className="rounded-lg border border-dashed border-slate-300 p-3 bg-slate-50 space-y-2">
            <label className="block text-xs font-medium text-slate-700">Receipt Upload (Cloudinary)</label>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-medium cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#0D9488]" />
                <span>{uploading ? 'Uploading...' : 'Upload Receipt'}</span>
                <input type="file" accept="image/*,.pdf" className="hidden" onChange={handleReceiptUpload} />
              </label>
              <input
                type="text"
                placeholder="Or paste receipt URL"
                value={form.receiptUrl}
                onChange={(e) => setForm({ ...form, receiptUrl: e.target.value })}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
            {uploadNote && <p className="text-[11px] text-[#0D9488]">{uploadNote}</p>}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">{editingExpense ? 'Update Expense' : 'Save Expense'}</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

export default function ExpensesPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Expenses & Power BI Analytics">
          <div className="py-12 text-center text-sm text-slate-500">Loading expenses analytics...</div>
        </AppShell>
      }
    >
      <ExpensesContent />
    </Suspense>
  );
}
