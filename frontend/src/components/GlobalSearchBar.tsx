'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  Search,
  X,
  Package,
  Users,
  ReceiptIndianRupee,
  UserCheck,
  Wallet,
  Compass,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { apiFetch, formatINR } from '@/lib/api';
import { UserRole } from '@/lib/auth-context';
import { useGlobalLoading } from '@/lib/loading-context';

interface QuickPageDef {
  href: string;
  label: string;
  keywords: string;
  roles: UserRole[];
}

const QUICK_PAGES: QuickPageDef[] = [
  { href: '/dashboard', label: 'Dashboard', keywords: 'dashboard home kpi summary overview analytics', roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/products', label: 'Products & Categories', keywords: 'products items sku price stock category catalog', roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/inventory', label: 'Inventory & Suppliers', keywords: 'inventory stock suppliers reorder purchase', roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/billing', label: 'Billing & Smart POS', keywords: 'billing pos invoice bill receipt checkout sale', roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/customers', label: 'Customers & Khata', keywords: 'customers khata due balance phone excel dob', roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/people', label: 'Customer & Staff Details', keywords: 'customer staff details birthday wish team whatsapp', roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/expenses', label: 'Expenses & Cash', keywords: 'expenses power bi charts profit cash drawer spend', roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/reports', label: 'Auditor Reports', keywords: 'reports auditor pdf excel gst pnl profit loss', roles: ['ADMIN', 'AUDITOR'] },
  { href: '/settings', label: 'Users & Settings', keywords: 'settings users admin logo theme color gstin upi', roles: ['ADMIN', 'AUDITOR'] },
];

interface FlatSuggestion {
  id: string;
  section: 'pages' | 'products' | 'customers' | 'invoices' | 'staff' | 'expenses';
  href: string;
  item: any;
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const safeText = String(text || '');
  const q = query.trim();
  if (!q) return <>{safeText}</>;

  const lower = safeText.toLowerCase();
  const qLower = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;

  while (cursor < safeText.length) {
    const idx = lower.indexOf(qLower, cursor);
    if (idx === -1) {
      parts.push(safeText.slice(cursor));
      break;
    }
    if (idx > cursor) parts.push(safeText.slice(cursor, idx));
    parts.push(
      <mark key={`${idx}-${cursor}`} className="bg-teal-100 text-teal-900 rounded px-0.5 font-semibold">
        {safeText.slice(idx, idx + q.length)}
      </mark>,
    );
    cursor = idx + q.length;
  }

  return <>{parts}</>;
}

export function GlobalSearchBar({ userRole }: { userRole: UserRole }) {
  const router = useRouter();
  const pathname = usePathname();
  const { startNavigation } = useGlobalLoading();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [results, setResults] = useState<{
    products: any[];
    customers: any[];
    invoices: any[];
    staff: any[];
    expenses: any[];
  }>({
    products: [],
    customers: [],
    invoices: [],
    staff: [],
    expenses: [],
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reqSeqRef = useRef(0);

  // Debounce typing (180ms)
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      setResults({ products: [], customers: [], invoices: [], staff: [], expenses: [] });
      setLoading(false);
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 180);
    return () => clearTimeout(timer);
  }, [query]);

  // Fetch unified search API when debouncedQuery updates
  useEffect(() => {
    if (!debouncedQuery) return;
    const seq = ++reqSeqRef.current;
    setLoading(true);

    apiFetch<any>(`/search?q=${encodeURIComponent(debouncedQuery)}`, { silent: true })
      .then((res) => {
        if (reqSeqRef.current !== seq) return;
        setResults({
          products: res?.products || [],
          customers: res?.customers || [],
          invoices: res?.invoices || [],
          staff: res?.staff || [],
          expenses: res?.expenses || [],
        });
      })
      .catch(() => {
        if (reqSeqRef.current !== seq) return;
        setResults({ products: [], customers: [], invoices: [], staff: [], expenses: [] });
      })
      .finally(() => {
        if (reqSeqRef.current === seq) setLoading(false);
      });
  }, [debouncedQuery]);

  // Close on click outside
  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const matchedPages = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return QUICK_PAGES.filter(
      (p) =>
        p.roles.includes(userRole) &&
        (p.label.toLowerCase().includes(q) || p.keywords.toLowerCase().includes(q)),
    ).slice(0, 4);
  }, [query, userRole]);

  const flatSuggestions: FlatSuggestion[] = useMemo(() => {
    const list: FlatSuggestion[] = [];
    matchedPages.forEach((p) =>
      list.push({ id: `page-${p.href}`, section: 'pages', href: p.href, item: p }),
    );
    results.products.forEach((p) =>
      list.push({
        id: `prod-${p._id}`,
        section: 'products',
        href: `/products?productId=${encodeURIComponent(p._id)}&search=${encodeURIComponent(p.sku || p.name)}`,
        item: p,
      }),
    );
    results.customers.forEach((c) =>
      list.push({
        id: `cust-${c._id}`,
        section: 'customers',
        href: `/customers?customerId=${encodeURIComponent(c._id)}`,
        item: c,
      }),
    );
    results.invoices.forEach((inv) =>
      list.push({
        id: `inv-${inv._id}`,
        section: 'invoices',
        href: `/billing?invoiceId=${encodeURIComponent(inv._id)}`,
        item: inv,
      }),
    );
    results.staff.forEach((st) =>
      list.push({
        id: `staff-${st._id}`,
        section: 'staff',
        href: `/people?tab=staff&search=${encodeURIComponent(st.name)}`,
        item: st,
      }),
    );
    results.expenses.forEach((ex) =>
      list.push({
        id: `exp-${ex._id}`,
        section: 'expenses',
        href: `/expenses?search=${encodeURIComponent(ex.description || ex.category || '')}`,
        item: ex,
      }),
    );
    return list;
  }, [matchedPages, results]);

  // Reset highlighted index when query or results change
  useEffect(() => {
    setActiveIndex(-1);
  }, [query, results.products.length, results.customers.length, results.invoices.length]);

  const navigateToSuggestion = useCallback(
    (href: string) => {
      setOpen(false);
      setActiveIndex(-1);
      startNavigation(href);
      router.push(href);
    },
    [router, startNavigation],
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;

    if (activeIndex >= 0 && flatSuggestions[activeIndex]) {
      navigateToSuggestion(flatSuggestions[activeIndex].href);
      return;
    }

    const searchAwarePages = ['/products', '/customers', '/people', '/expenses'];
    const target = searchAwarePages.includes(pathname)
      ? `${pathname}?search=${encodeURIComponent(trimmed)}`
      : `/products?search=${encodeURIComponent(trimmed)}`;

    navigateToSuggestion(target);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
      inputRef.current?.blur();
      return;
    }
    if (!open && query.trim().length > 0 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatSuggestions.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % flatSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatSuggestions.length === 0) return;
      setActiveIndex((prev) => (prev <= 0 ? flatSuggestions.length - 1 : prev - 1));
    }
  };

  const getIndexFor = (id: string) => flatSuggestions.findIndex((s) => s.id === id);

  const hasAnyResults = flatSuggestions.length > 0;
  const activeQuery = query.trim();

  return (
    <div ref={containerRef} className="relative w-44 sm:w-64 lg:w-80 shrink-0">
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open && activeQuery.length > 0}
          aria-autocomplete="list"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => {
            if (query.trim().length > 0) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search products, customers, bills..."
          className="w-full pl-9 pr-8 py-1.5 rounded-lg border border-slate-200 bg-[var(--bg-canvas)] text-sm text-[#0F172A] placeholder:text-slate-400 focus:bg-white focus:border-[var(--color-accent)] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 transition-all"
        />
        {query.length > 0 && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setQuery('');
              setDebouncedQuery('');
              setResults({ products: [], customers: [], invoices: [], staff: [], expenses: [] });
              setOpen(false);
              inputRef.current?.focus();
            }}
            className="absolute right-2.5 p-0.5 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </form>

      {/* Floating Grouped Autocomplete Dropdown */}
      {open && activeQuery.length > 0 && (
        <div className="absolute right-0 mt-2 w-[min(92vw,460px)] rounded-xl bg-white border border-slate-200 shadow-2xl z-[80] overflow-hidden">
          <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>
              Results for <strong className="text-[#0F172A]">&ldquo;{activeQuery}&rdquo;</strong>
            </span>
            {loading ? (
              <span className="inline-flex items-center gap-1 text-[var(--color-accent)] font-medium">
                <Loader2 className="w-3 h-3 animate-spin" />
                Searching...
              </span>
            ) : (
              <span className="hidden sm:inline text-slate-400">↑↓ Navigate &bull; Enter Open</span>
            )}
          </div>

          <div className="max-h-[65vh] overflow-y-auto divide-y divide-slate-100">
            {!loading && !hasAnyResults ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500">
                No related results found for &ldquo;{activeQuery}&rdquo;
              </div>
            ) : (
              <>
                {/* Quick Pages */}
                {matchedPages.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Compass className="w-3 h-3" />
                      <span>Quick Pages</span>
                    </div>
                    {matchedPages.map((p) => {
                      const idx = getIndexFor(`page-${p.href}`);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={p.href}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => navigateToSuggestion(p.href)}
                          className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between text-xs transition-colors ${
                            isActive ? 'bg-teal-50 text-[#0F172A]' : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span className="font-semibold">
                            <HighlightText text={p.label} query={activeQuery} />
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Products */}
                {results.products.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Package className="w-3 h-3" />
                      <span>Products</span>
                    </div>
                    {results.products.map((p) => {
                      const id = `prod-${p._id}`;
                      const idx = getIndexFor(id);
                      const isActive = idx === activeIndex;
                      const outOfStock = p.stockQty <= 0;
                      const lowStock = p.stockQty > 0 && p.stockQty <= (p.reorderLevel ?? 5);
                      return (
                        <button
                          key={p._id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            navigateToSuggestion(
                              `/products?productId=${encodeURIComponent(p._id)}&search=${encodeURIComponent(p.sku || p.name)}`,
                            )
                          }
                          className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                            isActive ? 'bg-teal-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A] truncate">
                              <HighlightText text={p.name} query={activeQuery} />
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              <HighlightText text={p.categoryName} query={activeQuery} /> &bull; SKU:{' '}
                              <HighlightText text={p.sku} query={activeQuery} />
                            </div>
                          </div>
                          <div className="text-right shrink-0 space-y-0.5">
                            <div className="font-bold text-[#0F172A]">
                              {formatINR(p.sellingPrice)}
                            </div>
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                outOfStock
                                  ? 'bg-rose-50 text-rose-700'
                                  : lowStock
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-teal-50 text-[#0D9488]'
                              }`}
                            >
                              {outOfStock ? 'Out of stock' : `Stock: ${p.stockQty}`}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Customers */}
                {results.customers.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Users className="w-3 h-3" />
                      <span>Customers</span>
                    </div>
                    {results.customers.map((c) => {
                      const id = `cust-${c._id}`;
                      const idx = getIndexFor(id);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={c._id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            navigateToSuggestion(`/customers?customerId=${encodeURIComponent(c._id)}`)
                          }
                          className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                            isActive ? 'bg-teal-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A] truncate">
                              <HighlightText text={c.name} query={activeQuery} />
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              <HighlightText text={c.phone} query={activeQuery} />
                              {c.email ? (
                                <>
                                  {' '}
                                  &bull; <HighlightText text={c.email} query={activeQuery} />
                                </>
                              ) : null}
                            </div>
                          </div>
                          {c.totalDueBalance > 0 && (
                            <span className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700">
                              Due: {formatINR(c.totalDueBalance)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Invoices / Bills */}
                {results.invoices.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <ReceiptIndianRupee className="w-3 h-3" />
                      <span>Invoices / Bills</span>
                    </div>
                    {results.invoices.map((inv) => {
                      const id = `inv-${inv._id}`;
                      const idx = getIndexFor(id);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={inv._id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            navigateToSuggestion(`/billing?invoiceId=${encodeURIComponent(inv._id)}`)
                          }
                          className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                            isActive ? 'bg-teal-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A] truncate">
                              <HighlightText text={inv.invoiceNumber} query={activeQuery} />
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              <HighlightText text={inv.customerName || 'Walk-in Customer'} query={activeQuery} />
                            </div>
                          </div>
                          <div className="text-right shrink-0 font-bold text-[#0F172A]">
                            {formatINR(inv.grandTotal)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Staff */}
                {results.staff.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <UserCheck className="w-3 h-3" />
                      <span>Staff</span>
                    </div>
                    {results.staff.map((st) => {
                      const id = `staff-${st._id}`;
                      const idx = getIndexFor(id);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={st._id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            navigateToSuggestion(
                              `/people?tab=staff&search=${encodeURIComponent(st.name)}`,
                            )
                          }
                          className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                            isActive ? 'bg-teal-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A] truncate">
                              <HighlightText text={st.name} query={activeQuery} />
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              <HighlightText text={st.phone || st.email} query={activeQuery} />
                            </div>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-slate-700">
                            <HighlightText text={st.role} query={activeQuery} />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Expenses */}
                {results.expenses.length > 0 && (
                  <div className="p-2">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <Wallet className="w-3 h-3" />
                      <span>Expenses</span>
                    </div>
                    {results.expenses.map((ex) => {
                      const id = `exp-${ex._id}`;
                      const idx = getIndexFor(id);
                      const isActive = idx === activeIndex;
                      return (
                        <button
                          key={ex._id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() =>
                            navigateToSuggestion(
                              `/expenses?search=${encodeURIComponent(ex.description || ex.category || '')}`,
                            )
                          }
                          className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                            isActive ? 'bg-teal-50' : 'hover:bg-slate-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#0F172A] truncate">
                              <HighlightText text={ex.description || ex.category} query={activeQuery} />
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              <HighlightText text={ex.category} query={activeQuery} /> &bull;{' '}
                              {ex.date ? new Date(ex.date).toLocaleDateString('en-IN') : ''}
                            </div>
                          </div>
                          <div className="shrink-0 font-bold text-rose-600">
                            {formatINR(ex.amount)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
