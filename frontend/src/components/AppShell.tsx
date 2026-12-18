'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  Package,
  Boxes,
  ReceiptIndianRupee,
  Users,
  Wallet,
  FileBarChart2,
  Settings,
  LogOut,
  Plus,
  Search,
  Menu,
  X,
  Store,
  PanelLeftClose,
  PanelLeftOpen,
  Bell,
  Cake,
  Loader2,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth, UserRole } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';
import { useGlobalLoading } from '@/lib/loading-context';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/products', label: 'Products & Categories', icon: Package, roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/inventory', label: 'Inventory & Suppliers', icon: Boxes, roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/billing', label: 'Billing & Smart POS', icon: ReceiptIndianRupee, roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/customers', label: 'Customers & Khata', icon: Users, roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/people', label: 'Customer & Staff Details', icon: Cake, roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/expenses', label: 'Expenses & Cash', icon: Wallet, roles: ['ADMIN', 'STAFF', 'AUDITOR'] },
  { href: '/reports', label: 'Auditor Reports', icon: FileBarChart2, roles: ['ADMIN', 'AUDITOR'] },
  { href: '/settings', label: 'Users & Settings', icon: Settings, roles: ['ADMIN', 'AUDITOR'] },
];

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const { shopSettings } = useTheme();
  const { showTopBar, showMainLoader, isNavigating, startNavigation } = useGlobalLoading();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [birthdays, setBirthdays] = useState<any[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  const loadBirthdays = React.useCallback(async () => {
    if (!user) return;
    try {
      const list = await apiFetch<any[]>('/customers/birthdays/upcoming?days=3', { silent: true });
      setBirthdays(list || []);
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    if (user) loadBirthdays();
  }, [user, loadBirthdays]);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [notifOpen]);

  const handleBirthdayCustomerClick = (customerId: string) => {
    setNotifOpen(false);
    startNavigation(`/customers?customerId=${customerId}`);
    router.push(`/customers?customerId=${encodeURIComponent(customerId)}`);
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setCollapsed(localStorage.getItem('gb_sidebar_collapsed') === 'true');
    }
  }, []);

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('gb_sidebar_collapsed', String(next));
      }
      return next;
    });
  };

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-4 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-500">Loading {shopSettings.shopName || 'Glorry Bibbles'} POS...</p>
        </div>
      </div>
    );
  }

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (globalSearch.trim()) {
      const target = `/products?search=${encodeURIComponent(globalSearch.trim())}`;
      startNavigation(target);
      router.push(target);
    }
  };

  return (
    <div className="h-screen overflow-hidden flex bg-[var(--bg-canvas)] text-[#0F172A] print:h-auto print:overflow-visible">
      {/* Global Sleek Top Progress Bar */}
      {showTopBar && (
        <div
          aria-hidden="true"
          className="no-print fixed top-0 left-0 right-0 z-[100] h-1 bg-slate-200/80 overflow-hidden pointer-events-none"
        >
          <div
            style={{ backgroundColor: shopSettings.accentColor || '#0D9488' }}
            className="h-full w-1/2 rounded-r-full gb-top-progress-bar shadow-sm"
          />
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Fixed Left Primary Sidebar (Independent of Main Page Scroll) */}
      <aside
        style={{ backgroundColor: shopSettings.primaryColor || '#0F172A' }}
        className={`no-print fixed lg:static inset-y-0 left-0 z-50 text-white flex flex-col transition-all duration-200 shrink-0 h-screen ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Brand Header + Collapse Toggle */}
        <div className="px-4 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className={`flex items-center gap-3 min-w-0 ${collapsed ? 'mx-auto' : ''}`}>
            {shopSettings.logoUrl ? (
              <img
                src={shopSettings.logoUrl}
                alt={shopSettings.shopName}
                className="w-9 h-9 rounded-lg object-cover bg-white shrink-0 border border-white/20"
              />
            ) : (
              <div
                style={{ backgroundColor: shopSettings.accentColor || '#0D9488' }}
                className="w-9 h-9 rounded-lg flex items-center justify-center shadow-sm shrink-0"
              >
                <Store className="w-5 h-5 text-white" />
              </div>
            )}
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-bold tracking-wide truncate uppercase">
                  {shopSettings.shopName || 'GLORRY BIBBLES'}
                </div>
                <div className="text-[10px] text-slate-300/80 uppercase tracking-wider">
                  Shop Management
                </div>
              </div>
            )}
          </div>

          <button
            className="lg:hidden text-slate-300 hover:text-white"
            onClick={() => setMobileOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>

          {!collapsed && (
            <button
              onClick={toggleCollapse}
              title="Collapse sidebar to icons"
              className="hidden lg:flex p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Expand button when collapsed */}
        {collapsed && (
          <div className="hidden lg:flex justify-center py-2 border-b border-white/10">
            <button
              onClick={toggleCollapse}
              title="Expand sidebar"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                onClick={() => setMobileOpen(false)}
                style={active ? { backgroundColor: shopSettings.accentColor || '#0D9488' } : undefined}
                className={`flex items-center ${
                  collapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                } py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'text-white shadow-sm'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10">
          <div
            className={`flex items-center ${
              collapsed ? 'justify-center' : 'justify-between'
            } bg-white/10 rounded-lg px-3 py-2.5`}
          >
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">{user.name}</div>
                <div
                  style={{ color: shopSettings.accentColor || '#0D9488' }}
                  className="text-[11px] font-semibold brightness-125"
                >
                  {user.role}
                </div>
              </div>
            )}
            <button
              onClick={logout}
              title="Logout"
              className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-white/10"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace (Independent Vertical Scroll Container) */}
      <div className="flex-1 h-screen overflow-y-auto flex flex-col min-w-0 relative print:h-auto print:overflow-visible">
        {/* Top Bar (Scrolls naturally with page so sticky Search Bars anchor cleanly at top: 0) */}
        <header className="no-print bg-white border-b border-slate-200 px-4 lg:px-6 py-3 flex items-center justify-between gap-4 relative z-30 shrink-0">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
              onClick={() => setMobileOpen(true)}
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              onClick={toggleCollapse}
              title={collapsed ? 'Open Sidebar' : 'Close Sidebar to Icons'}
              className="hidden lg:inline-flex p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
            <div>
              <h1 className="text-lg font-bold text-[#0F172A] leading-tight">{title}</h1>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <form onSubmit={handleSearchSubmit} className="hidden md:flex items-center relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search SKU or product..."
                className="pl-9 pr-3 py-1.5 w-56 rounded-lg border border-slate-200 bg-[var(--bg-canvas)] text-sm focus:bg-white focus:border-[var(--color-accent)] focus:outline-none"
              />
            </form>

            {/* Minimal Birthday Notification Bell Next to Search */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  loadBirthdays();
                }}
                title="Upcoming Customer Birthdays (3 days)"
                className="relative p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
              >
                <Bell className="w-4 h-4" />
                {birthdays.length > 0 && (
                  <span
                    style={{ backgroundColor: shopSettings.accentColor || '#0D9488' }}
                    className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center shadow-sm"
                  >
                    {birthdays.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl bg-white border border-slate-200 shadow-xl z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                    <div className="flex items-center gap-2">
                      <Cake className="w-4 h-4 text-[var(--color-accent)]" />
                      <span className="text-xs font-bold text-[#0F172A]">
                        Upcoming Birthdays
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-700"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {birthdays.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-slate-500">
                        No upcoming customer birthdays
                      </div>
                    ) : (
                      birthdays.map((entry) => (
                        <button
                          key={entry.customer._id}
                          type="button"
                          onClick={() => handleBirthdayCustomerClick(entry.customer._id)}
                          className="w-full text-left px-4 py-2.5 text-sm font-medium text-[#0F172A] hover:bg-teal-50 hover:text-[var(--color-accent)] transition-colors truncate block"
                        >
                          {entry.customer.name}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {user.role !== 'AUDITOR' && (
              <Link
                href="/billing"
                style={{ backgroundColor: shopSettings.accentColor || '#0D9488' }}
                className="inline-flex items-center gap-1.5 hover:opacity-90 text-white px-3.5 py-2 rounded-lg text-sm font-medium shadow-sm transition-opacity"
              >
                <Plus className="w-4 h-4" />
                <span>Create Quick Bill</span>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto relative">
          {showMainLoader && (
            <div
              role="status"
              aria-live="polite"
              className="no-print absolute inset-0 z-40 bg-slate-50/80 backdrop-blur-[2px] flex flex-col items-center justify-start pt-24 px-4"
            >
              <div className="bg-white border border-slate-200 shadow-lg rounded-2xl px-6 py-5 flex flex-col items-center gap-3 w-full max-w-sm">
                <Loader2
                  style={{ color: shopSettings.accentColor || '#0D9488' }}
                  className="w-8 h-8 animate-spin"
                />
                <div className="text-center space-y-1">
                  <div className="text-sm font-semibold text-[#0F172A]">
                    {isNavigating ? 'Loading page...' : 'Syncing shop data...'}
                  </div>
                  <div className="text-xs text-slate-500">
                    Please wait while data loads
                  </div>
                </div>
                <div className="w-full space-y-2 pt-1">
                  <div className="h-2.5 bg-slate-200 rounded-full animate-pulse w-3/4 mx-auto" />
                  <div className="h-2.5 bg-slate-100 rounded-full animate-pulse w-1/2 mx-auto" />
                </div>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
