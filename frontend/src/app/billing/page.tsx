'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Search,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  QrCode,
  Printer,
  Share2,
  FileDown,
  XCircle,
  CheckCircle2,
  Store,
  User,
  Percent,
  CreditCard,
  Wallet,
  X,
  Phone,
  Cake,
  History,
  UserPlus,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Select } from '@/components/ui';
import { ProductImage } from '@/components/ProductImage';
import { API_BASE, apiFetch, formatINR, getAuthToken } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { useTheme } from '@/lib/theme-context';

interface CartItem {
  productId: string;
  name: string;
  sku: string;
  unitPrice: number;
  stockQty: number;
  qty: number;
  imageUrl?: string;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function BillingContent() {
  const { user } = useAuth();
  const { shopSettings } = useTheme();
  const searchParams = useSearchParams();
  const targetInvoiceId = searchParams.get('invoiceId');
  const canBill = user?.role === 'ADMIN' || user?.role === 'STAFF';
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'pos' | 'history'>(canBill ? 'pos' : 'history');
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);

  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerDob, setCustomerDob] = useState('');
  const [lookupResult, setLookupResult] = useState<any>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [offerType, setOfferType] = useState<'NONE' | 'FLAT' | 'PERCENTAGE'>('NONE');
  const [offerValue, setOfferValue] = useState('0');
  const [gstApplied, setGstApplied] = useState(true);
  const [gstRate, setGstRate] = useState(18);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD' | 'SPLIT'>('CASH');
  const [amountPaid, setAmountPaid] = useState('');
  const [splitCash, setSplitCash] = useState('0');
  const [splitUpi, setSplitUpi] = useState('0');
  const [splitCard, setSplitCard] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  const [completedInvoice, setCompletedInvoice] = useState<any>(null);
  const [isNewlyCreated, setIsNewlyCreated] = useState(false);
  const [showUpiQr, setShowUpiQr] = useState(false);

  const loadPosData = useCallback(async () => {
    const [prods, custs, invs, sett] = await Promise.all([
      apiFetch('/products'),
      apiFetch('/customers'),
      apiFetch('/invoices'),
      apiFetch('/settings'),
    ]);
    setProducts(prods);
    setCustomers(custs);
    setInvoices(invs);
    setSettings(sett);
    if (sett?.defaultGstRate !== undefined) {
      setGstRate(sett.defaultGstRate);
    }
  }, []);

  useEffect(() => {
    loadPosData();
  }, [loadPosData]);

  useEffect(() => {
    if (!targetInvoiceId) return;
    apiFetch(`/invoices/${targetInvoiceId}`)
      .then((inv) => {
        if (inv?._id) {
          setTab('history');
          setIsNewlyCreated(false);
          setCompletedInvoice(inv);
        }
      })
      .catch(() => {
        // ignore if missing
      });
  }, [targetInvoiceId]);

  // Keyboard shortcuts: F2 (New Bill), F4 (Focus Product Search), Ctrl+P (Print Invoice)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        setCart([]);
        setOfferType('NONE');
        setOfferValue('0');
        setAmountPaid('');
        setCompletedInvoice(null);
      } else if (e.key === 'F4') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        if (completedInvoice) {
          e.preventDefault();
          window.print();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [completedInvoice]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q),
    );
  }, [products, search]);

  const addToCart = (prod: any) => {
    if (prod.stockQty <= 0) {
      alert(`"${prod.name}" is out of stock!`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === prod._id);
      if (existing) {
        if (existing.qty >= prod.stockQty) {
          alert(`Only ${prod.stockQty} units available in stock.`);
          return prev;
        }
        return prev.map((i) =>
          i.productId === prod._id ? { ...i, qty: i.qty + 1 } : i,
        );
      }
      return [
        ...prev,
        {
          productId: prod._id,
          name: prod.name,
          sku: prod.sku,
          unitPrice: prod.sellingPrice,
          stockQty: prod.stockQty,
          qty: 1,
          imageUrl: prod.imageUrl || '',
        },
      ];
    });
  };

  // Barcode / SKU Quick-Scan on Enter
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    const exactMatch = products.find((p) => p.sku.toLowerCase() === q);
    if (exactMatch) {
      addToCart(exactMatch);
      setSearch('');
    } else if (filteredProducts.length === 1) {
      addToCart(filteredProducts[0]);
      setSearch('');
    }
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId) return item;
          const next = item.qty + delta;
          if (next <= 0) return null;
          if (next > item.stockQty) {
            alert(`Only ${item.stockQty} available`);
            return item;
          }
          return { ...item, qty: next };
        })
        .filter(Boolean) as CartItem[],
    );
  };

  // Exact Billing, Offer & Inclusive GST Calculations
  const calc = useMemo(() => {
    const subtotal = round2(cart.reduce((s, i) => s + i.unitPrice * i.qty, 0));
    const val = Number(offerValue) || 0;
    let discountAmount = 0;
    if (offerType === 'FLAT') discountAmount = Math.min(subtotal, round2(val));
    if (offerType === 'PERCENTAGE') discountAmount = round2((subtotal * Math.min(100, Math.max(0, val))) / 100);

    const grandTotal = Math.max(0, round2(subtotal - discountAmount));

    let netAmount = grandTotal;
    let totalGst = 0;
    let cgst = 0;
    let sgst = 0;
    if (gstApplied && gstRate > 0) {
      netAmount = round2((grandTotal * 100) / (100 + gstRate));
      totalGst = round2(grandTotal - netAmount);
      cgst = round2(totalGst / 2);
      sgst = round2(totalGst - cgst);
    }

    const effectivePaid =
      paymentMethod === 'SPLIT'
        ? round2((Number(splitCash) || 0) + (Number(splitUpi) || 0) + (Number(splitCard) || 0))
        : amountPaid === ''
        ? grandTotal
        : Math.min(grandTotal, round2(Number(amountPaid) || 0));

    const balanceAmount = round2(Math.max(0, grandTotal - effectivePaid));

    return {
      subtotal,
      discountAmount,
      grandTotal,
      netAmount,
      totalGst,
      cgst,
      sgst,
      effectivePaid,
      balanceAmount,
    };
  }, [cart, offerType, offerValue, gstApplied, gstRate, paymentMethod, amountPaid, splitCash, splitUpi, splitCard]);

  const upiUri = `upi://pay?pa=${encodeURIComponent(settings?.upiId || shopSettings.upiId || 'glorrybibbles@okicici')}&pn=${encodeURIComponent(settings?.shopName || shopSettings.shopName || 'Glorry Bibbles')}&am=${calc.effectivePaid.toFixed(2)}&cu=INR`;

  const lookupCustomerPhone = useCallback(async (phoneVal: string) => {
    const digits = phoneVal.replace(/\D/g, '');
    if (digits.length < 8) {
      setLookupResult(null);
      setCustomerId('');
      return;
    }
    setLookingUp(true);
    try {
      const res = await apiFetch(`/customers/lookup?phone=${encodeURIComponent(phoneVal.trim())}`);
      setLookupResult(res);
      if (res?.found && res.customer) {
        setCustomerId(res.customer._id);
        setCustomerName(res.customer.name || '');
        setCustomerDob(res.customer.dateOfBirth || '');
      } else {
        setCustomerId('');
      }
    } finally {
      setLookingUp(false);
    }
  }, []);

  useEffect(() => {
    const digits = customerPhone.replace(/\D/g, '');
    if (digits.length >= 10) {
      const timer = setTimeout(() => {
        lookupCustomerPhone(customerPhone);
      }, 250);
      return () => clearTimeout(timer);
    } else if (digits.length < 8) {
      setLookupResult(null);
      setCustomerId('');
    }
  }, [customerPhone, lookupCustomerPhone]);

  const clearCustomer = () => {
    setCustomerId('');
    setCustomerPhone('');
    setCustomerName('');
    setCustomerDob('');
    setLookupResult(null);
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return alert('Add products to cart first');
    const cleanDigits = customerPhone.replace(/\D/g, '');
    if (calc.balanceAmount > 0 && !customerId && cleanDigits.length < 5) {
      return alert('Enter Customer Mobile Number & Name to record a partial/unpaid Khata balance.');
    }

    setSubmitting(true);
    try {
      const invoice = await apiFetch('/invoices', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customerId || undefined,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          customerDob: customerDob || undefined,
          items: cart.map((i) => ({ productId: i.productId, qty: i.qty })),
          offerType,
          offerValue: Number(offerValue) || 0,
          gstApplied,
          gstRate,
          amountPaid: calc.effectivePaid,
          paymentMethod,
          paymentDetails:
            paymentMethod === 'SPLIT'
              ? {
                  cash: Number(splitCash) || 0,
                  upi: Number(splitUpi) || 0,
                  card: Number(splitCard) || 0,
                }
              : undefined,
        }),
      });
      setCompletedInvoice(invoice);
      setIsNewlyCreated(true);
      setCart([]);
      setOfferType('NONE');
      setOfferValue('0');
      setAmountPaid('');
      clearCustomer();
      await loadPosData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const downloadPdf = async (invoiceId: string, invoiceNumber: string) => {
    const token = getAuthToken();
    const res = await fetch(`${API_BASE}/invoices/${invoiceId}/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invoiceNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareWhatsApp = (inv: any) => {
    const digits = (inv.customerPhone || '').replace(/\D/g, '');
    const waPhone = digits.length === 10 ? `91${digits}` : digits;
    const msg = [
      `*${shopSettings.shopName || 'Glorry Bibbles'} - Invoice ${inv.invoiceNumber}*`,
      `Customer: ${inv.customerName}`,
      inv.discountAmount > 0 ? `Special Offer Saved: Rs. ${inv.discountAmount.toFixed(2)}` : '',
      `Total: Rs. ${inv.grandTotal.toFixed(2)} (Paid: Rs. ${inv.amountPaid.toFixed(2)}, Balance: Rs. ${inv.balanceAmount.toFixed(2)})`,
      inv.pdfUrl ? `Invoice PDF: ${inv.pdfUrl}` : '',
      `Thank you for shopping with us!`,
    ]
      .filter(Boolean)
      .join('\n');
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  const handleCancelInvoice = async (id: string) => {
    if (!confirm('Cancel this invoice and restore stock?')) return;
    await apiFetch(`/invoices/${id}/cancel`, { method: 'POST' });
    await loadPosData();
  };

  const activeShopName = settings?.shopName || shopSettings.shopName || 'GLORRY BIBBLES';
  const activeLogo = settings?.logoUrl ?? shopSettings.logoUrl;
  const activeGstin = settings?.gstin || shopSettings.gstin;
  const activeAddress = settings?.address || shopSettings.address;
  const activePhone = settings?.phone || shopSettings.phone;

  return (
    <AppShell
      title="Smart POS & GST Billing"
      subtitle="Shortcuts: F2 New Bill • F4 Search/Barcode • Ctrl+P Print Invoice"
    >
      <div className={`space-y-4 ${completedInvoice ? 'no-print' : ''}`}>
        <div className="no-print flex items-center justify-between">
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
            {canBill && (
              <button
                onClick={() => setTab('pos')}
                className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                  tab === 'pos' ? 'bg-[var(--color-primary)] text-white' : 'text-slate-600'
                }`}
              >
                POS Counter
              </button>
            )}
            <button
              onClick={() => setTab('history')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                tab === 'history' ? 'bg-[var(--color-primary)] text-white' : 'text-slate-600'
              }`}
            >
              Billing History ({invoices.length})
            </button>
          </div>
        </div>

        {tab === 'pos' && canBill ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Product Catalog + Barcode Scan */}
            <div className="lg:col-span-7 space-y-4">
              <Card className="p-3">
                <form onSubmit={handleBarcodeSubmit} className="relative flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Scan Barcode / SKU & press Enter, or search product..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[var(--color-accent)] focus:outline-none"
                    />
                  </div>
                  <Button type="submit" variant="navy">
                    Quick Add
                  </Button>
                </form>
              </Card>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {filteredProducts.map((p) => (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => addToCart(p)}
                    disabled={p.stockQty <= 0}
                    className="text-left bg-white border border-slate-200 hover:border-[var(--color-accent)] rounded-xl p-3 transition-all shadow-sm disabled:opacity-50 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <ProductImage
                        src={p.imageUrl}
                        alt={p.name}
                        categoryName={p.categoryId?.name}
                        size="card"
                      />
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-[11px] font-mono text-slate-400">{p.sku}</div>
                        <Badge tone={p.stockQty <= p.reorderLevel ? 'rose' : 'teal'}>
                          Qty: {p.stockQty}
                        </Badge>
                      </div>
                      <div className="text-sm font-semibold text-[#0F172A] line-clamp-2">
                        {p.name}
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between">
                      <span
                        style={{ color: shopSettings.accentColor || '#0D9488' }}
                        className="text-base font-bold"
                      >
                        {formatINR(p.sellingPrice)}
                      </span>
                      <span className="text-[11px] text-slate-500 font-medium">+ Add</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Right POS Cart & Exact GST Engine */}
            <Card className="lg:col-span-5 p-4 flex flex-col space-y-4 h-fit sticky top-20">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-[var(--color-accent)]" />
                  <h2 className="text-sm font-bold text-[#0F172A]">Current Bill</h2>
                </div>
                {cart.length > 0 && (
                  <button
                    onClick={() => setCart([])}
                    className="text-xs text-rose-600 hover:underline"
                  >
                    Clear (F2)
                  </button>
                )}
              </div>

              {/* Step 1: Customer Mobile Lookup, Name, DOB & Purchase History */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0F172A] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                    <span>Customer Lookup (Mobile #)</span>
                  </span>
                  {(customerPhone || customerId) && (
                    <button
                      type="button"
                      onClick={clearCustomer}
                      className="text-[11px] text-slate-500 hover:text-rose-600"
                    >
                      Reset Customer
                    </button>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Enter 10-digit mobile number..."
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-[#0F172A] focus:border-[var(--color-accent)] focus:outline-none"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => lookupCustomerPhone(customerPhone)}
                    disabled={lookingUp}
                  >
                    {lookingUp ? '...' : 'Find'}
                  </Button>
                </div>

                {/* Returning Customer Found: Auto-filled Details + Purchase History */}
                {lookupResult?.found && lookupResult.customer ? (
                  <div className="rounded-lg bg-white border border-teal-200 p-2.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#0F172A]">
                          {lookupResult.customer.name}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2">
                          <span>{lookupResult.customer.phone}</span>
                          {lookupResult.customer.dateOfBirth && (
                            <span className="inline-flex items-center gap-1 text-[var(--color-accent)] font-medium">
                              <Cake className="w-3 h-3" />
                              {lookupResult.customer.dateOfBirth}
                            </span>
                          )}
                        </div>
                      </div>
                      <Badge tone={lookupResult.customer.totalDueBalance > 0 ? 'rose' : 'teal'}>
                        {lookupResult.customer.totalDueBalance > 0
                          ? `Due: ${formatINR(lookupResult.customer.totalDueBalance)}`
                          : 'Returning'}
                      </Badge>
                    </div>

                    {lookupResult.purchasedItems?.length > 0 ? (
                      <div className="pt-1.5 border-t border-slate-100">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1 mb-1">
                          <History className="w-3 h-3" />
                          <span>
                            Previously Purchased ({lookupResult.recentInvoices?.length || 0} bills)
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                          {lookupResult.purchasedItems.map((pi: any, idx: number) => (
                            <span
                              key={`${pi.sku}-${idx}`}
                              className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-medium text-[#0F172A]"
                            >
                              {pi.name} × {pi.totalQty}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400">No previous items purchased yet.</div>
                    )}
                  </div>
                ) : (
                  /* New Customer / Or Quick Select */
                  <div className="space-y-2">
                    {customerPhone.replace(/\D/g, '').length >= 5 && (
                      <div className="text-[11px] font-medium text-amber-700 flex items-center gap-1">
                        <UserPlus className="w-3 h-3" />
                        <span>New customer — enter Name &amp; DOB (auto-saved on bill):</span>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        label="Customer Name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Name (or Walk-in)"
                      />
                      <Input
                        label="Date of Birth (DOB)"
                        type="date"
                        value={customerDob}
                        onChange={(e) => setCustomerDob(e.target.value)}
                      />
                    </div>
                    <Select
                      value={customerId}
                      onChange={(e) => {
                        const cid = e.target.value;
                        setCustomerId(cid);
                        const found = customers.find((c) => c._id === cid);
                        if (found) {
                          setCustomerPhone(found.phone);
                          setCustomerName(found.name);
                          setCustomerDob(found.dateOfBirth || '');
                        }
                      }}
                    >
                      <option value="">Or pick existing customer...</option>
                      {customers.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} ({c.phone})
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>

              {/* Cart Items */}
              <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {cart.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">
                    Click products or scan SKU to add items.
                  </p>
                ) : (
                  cart.map((item) => (
                    <div key={item.productId} className="py-2 flex items-center justify-between gap-2">
                      <ProductImage src={item.imageUrl} alt={item.name} size="xs" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[#0F172A] truncate">{item.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {formatINR(item.unitPrice)} × {item.qty}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => updateQty(item.productId, -1)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-xs font-semibold w-5 text-center">{item.qty}</span>
                        <button
                          onClick={() => updateQty(item.productId, 1)}
                          className="p-1 rounded border border-slate-200 hover:bg-slate-100"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-xs font-bold text-[#0F172A] w-20 text-right">
                        {formatINR(item.unitPrice * item.qty)}
                      </div>
                      <button
                        onClick={() => updateQty(item.productId, -item.qty)}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              {/* Offer & GST Controls */}
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200">
                <Select
                  label="Offer / Discount"
                  value={offerType}
                  onChange={(e) => setOfferType(e.target.value as any)}
                >
                  <option value="NONE">No Offer</option>
                  <option value="FLAT">Flat Discount (₹)</option>
                  <option value="PERCENTAGE">Percentage (%)</option>
                </Select>
                <Input
                  label={offerType === 'PERCENTAGE' ? 'Discount %' : 'Discount ₹'}
                  type="number"
                  min={0}
                  disabled={offerType === 'NONE'}
                  value={offerValue}
                  onChange={(e) => setOfferValue(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between text-xs bg-slate-50 rounded-lg px-3 py-2">
                <label className="flex items-center gap-2 font-medium text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gstApplied}
                    onChange={(e) => setGstApplied(e.target.checked)}
                    className="accent-[var(--color-accent)]"
                  />
                  <span>Inclusive GST ({gstRate}%)</span>
                </label>
                {gstApplied && (
                  <input
                    type="number"
                    min={0}
                    max={28}
                    value={gstRate}
                    onChange={(e) => setGstRate(Number(e.target.value))}
                    className="w-16 text-right rounded border border-slate-300 px-2 py-0.5 text-xs bg-white"
                  />
                )}
              </div>

              {/* Exact Inclusive GST Breakdown */}
              <div className="bg-[var(--bg-canvas)] rounded-lg p-3 space-y-1 text-xs border border-slate-200">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatINR(calc.subtotal)}</span>
                </div>
                {calc.discountAmount > 0 && (
                  <div className="flex justify-between text-[var(--color-accent)]">
                    <span>Discount</span>
                    <span>- {formatINR(calc.discountAmount)}</span>
                  </div>
                )}
                {gstApplied && (
                  <>
                    <div className="flex justify-between text-slate-600">
                      <span>Net Amount (Taxable Value)</span>
                      <span>{formatINR(calc.netAmount)}</span>
                    </div>
                    <div className="flex justify-between text-slate-500">
                      <span>CGST ({gstRate / 2}%) + SGST ({gstRate / 2}%)</span>
                      <span>
                        {formatINR(calc.cgst)} + {formatINR(calc.sgst)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>Total GST</span>
                      <span>{formatINR(calc.totalGst)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between text-base font-bold text-[#0F172A] pt-1.5 border-t border-slate-200">
                  <span>Grand Total</span>
                  <span>{formatINR(calc.grandTotal)}</span>
                </div>
              </div>

              {/* Payment & Partial Tracking */}
              <div className="grid grid-cols-2 gap-2">
                <Select
                  label="Payment Method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as any)}
                >
                  <option value="CASH">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">Card</option>
                  <option value="SPLIT">Split Payment</option>
                </Select>
                {paymentMethod !== 'SPLIT' && (
                  <Input
                    label="Amount Paid (₹)"
                    type="number"
                    min={0}
                    placeholder={String(calc.grandTotal)}
                    value={amountPaid}
                    onChange={(e) => setAmountPaid(e.target.value)}
                  />
                )}
              </div>

              {paymentMethod === 'SPLIT' && (
                <div className="grid grid-cols-3 gap-2">
                  <Input label="Cash ₹" type="number" min={0} value={splitCash} onChange={(e) => setSplitCash(e.target.value)} />
                  <Input label="UPI ₹" type="number" min={0} value={splitUpi} onChange={(e) => setSplitUpi(e.target.value)} />
                  <Input label="Card ₹" type="number" min={0} value={splitCard} onChange={(e) => setSplitCard(e.target.value)} />
                </div>
              )}

              {calc.balanceAmount > 0 && (
                <div className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 flex justify-between">
                  <span>Balance Due (Added to Customer Khata):</span>
                  <span>{formatINR(calc.balanceAmount)}</span>
                </div>
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowUpiQr((v) => !v)}
                  disabled={calc.effectivePaid <= 0}
                >
                  <QrCode className="w-4 h-4 text-[var(--color-accent)]" />
                  <span>UPI QR</span>
                </Button>
                <Button
                  type="button"
                  className="flex-1"
                  size="lg"
                  disabled={cart.length === 0 || submitting}
                  onClick={handleCheckout}
                >
                  {submitting ? 'Processing...' : `Complete Bill (${formatINR(calc.grandTotal)})`}
                </Button>
              </div>

              {showUpiQr && calc.effectivePaid > 0 && (
                <div className="p-3 bg-white border border-slate-200 rounded-xl text-center space-y-2">
                  <QRCodeSVG value={upiUri} size={140} className="mx-auto" />
                  <div className="text-xs font-semibold text-[#0F172A]">
                    Scan to Pay {formatINR(calc.effectivePaid)}
                  </div>
                  <div className="text-[11px] text-slate-500">{settings?.upiId || shopSettings.upiId}</div>
                </div>
              )}
            </Card>
          </div>
        ) : (
          /* Billing History */
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3 text-right">Net</th>
                    <th className="px-4 py-3 text-right">GST</th>
                    <th className="px-4 py-3 text-right">Grand Total</th>
                    <th className="px-4 py-3 text-right">Balance</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoices.map((inv) => (
                    <tr key={inv._id} className={inv.isCancelled ? 'opacity-50 bg-slate-50' : ''}>
                      <td className="px-4 py-3 font-semibold text-[#0F172A]">{inv.invoiceNumber}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {new Date(inv.createdAt).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">{inv.customerName}</td>
                      <td className="px-4 py-3 text-right text-slate-600">{formatINR(inv.netAmount)}</td>
                      <td className="px-4 py-3 text-right text-slate-600">{formatINR(inv.totalGst)}</td>
                      <td className="px-4 py-3 text-right font-bold">{formatINR(inv.grandTotal)}</td>
                      <td className="px-4 py-3 text-right text-rose-600">{formatINR(inv.balanceAmount)}</td>
                      <td className="px-4 py-3 text-center">
                        <Badge tone={inv.isCancelled ? 'rose' : inv.paymentStatus === 'PAID' ? 'teal' : 'amber'}>
                          {inv.isCancelled ? 'CANCELLED' : inv.paymentStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          title="View & Print A4 Invoice"
                          onClick={() => {
                            setCompletedInvoice(inv);
                            setIsNewlyCreated(false);
                          }}
                        >
                          <Printer className="w-3.5 h-3.5 text-[#0F172A]" />
                        </Button>
                        <Button size="sm" variant="ghost" title="Download PDF" onClick={() => downloadPdf(inv._id, inv.invoiceNumber)}>
                          <FileDown className="w-3.5 h-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" title="Share on WhatsApp" onClick={() => shareWhatsApp(inv)}>
                          <Share2 className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                        </Button>
                        {user?.role === 'ADMIN' && !inv.isCancelled && (
                          <Button size="sm" variant="ghost" title="Cancel Invoice" onClick={() => handleCancelInvoice(inv._id)}>
                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* A4 Tax Invoice Summary & Print Sheet Overlay (Matches Reference Print Layout) */}
      {completedInvoice && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] overflow-y-auto p-4 sm:p-6 print:static print:bg-white print:p-0 print:overflow-visible">
          <div className="max-w-3xl mx-auto space-y-5 print:max-w-none print:space-y-0">
            {/* Top Success Banner (Hidden on Print) */}
            {isNewlyCreated && (
              <div className="no-print flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 shadow-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Invoice Successfully Generated &amp; Saved</span>
              </div>
            )}

            {/* Summary Action Card (Hidden on Print) */}
            <div className="no-print bg-white rounded-2xl border border-slate-200 shadow-lg p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Invoice Generated — {completedInvoice.invoiceNumber}
                </h2>
                <button
                  onClick={() => setCompletedInvoice(null)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100"
                  title="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-lg font-semibold text-[#0F172A]">
                  <User className="w-5 h-5 text-slate-500" />
                  <span>{completedInvoice.customerName}</span>
                </div>
                <div className="text-2xl font-extrabold text-[#0F172A]">
                  {formatINR(completedInvoice.grandTotal)}
                </div>
              </div>

              {/* 4 Breakdown Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Percent className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Net Taxable Value:{' '}
                      <strong className="text-[#0F172A]">{formatINR(completedInvoice.netAmount)}</strong>
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    Base amount: Total × 100 / {100 + (completedInvoice.gstRate || 0)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                    <Percent className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Total GST ({completedInvoice.gstRate || 0}%):{' '}
                      <strong className="text-[#0F172A]">{formatINR(completedInvoice.totalGst)}</strong>
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">
                    CGST: {formatINR(completedInvoice.cgst)} | SGST: {formatINR(completedInvoice.sgst)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                    <Wallet className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Paid ({completedInvoice.paymentMethod}):{' '}
                      <strong className="text-[#0F172A]">{formatINR(completedInvoice.amountPaid)}</strong>
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                    <CreditCard className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      Balance:{' '}
                      <strong className="text-[#0F172A]">{formatINR(completedInvoice.balanceAmount)}</strong>
                    </span>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      completedInvoice.balanceAmount <= 0
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {completedInvoice.balanceAmount <= 0 ? 'Fully Paid' : completedInvoice.paymentStatus}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => downloadPdf(completedInvoice._id, completedInvoice.invoiceNumber)}
                >
                  <FileDown className="w-4 h-4" />
                  <span>Download PDF</span>
                </Button>
                <Button className="w-full" onClick={() => window.print()}>
                  <Printer className="w-4 h-4" />
                  <span>Print (Ctrl+P)</span>
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => shareWhatsApp(completedInvoice)}
                >
                  <Share2 className="w-4 h-4 text-[var(--color-accent)]" />
                  <span>WhatsApp Share</span>
                </Button>
              </div>
            </div>

            {/* A4 Printable Tax Invoice Sheet (Visible in Preview AND Prints Cleanly on 1 A4 Sheet) */}
            <div className="print-only-sheet bg-white rounded-2xl border border-slate-200 shadow-lg p-8 text-[#0F172A]">
              {/* Shop Header with Optional Logo */}
              <div className="flex items-start justify-between border-b border-slate-200 pb-5">
                <div className="flex items-center gap-3.5">
                  {activeLogo ? (
                    <img
                      src={activeLogo}
                      alt={activeShopName}
                      className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-white p-1"
                    />
                  ) : (
                    <div
                      style={{ backgroundColor: shopSettings.primaryColor || '#0F172A' }}
                      className="w-11 h-11 rounded-xl flex items-center justify-center text-white"
                    >
                      <Store className="w-6 h-6" />
                    </div>
                  )}
                  <div>
                    <div className="text-base font-extrabold uppercase tracking-wide text-[#0F172A]">
                      {activeShopName}
                    </div>
                    {activeGstin && (
                      <div className="text-[11px] font-mono text-slate-500">GSTIN: {activeGstin}</div>
                    )}
                    {activeAddress && (
                      <div className="text-[11px] text-slate-500 max-w-md">{activeAddress}</div>
                    )}
                    {activePhone && (
                      <div className="text-[11px] text-slate-500">Phone: {activePhone}</div>
                    )}
                  </div>
                </div>

                <div className="text-right text-xs">
                  <div className="font-bold uppercase tracking-wider text-[var(--color-accent)]">
                    TAX INVOICE
                  </div>
                  <div className="font-mono font-semibold text-[#0F172A] mt-0.5">
                    {completedInvoice.invoiceNumber}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {new Date(completedInvoice.createdAt || Date.now()).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </div>
                </div>
              </div>

              {/* Centered Invoice Banner + Customer Info */}
              <div className="py-4 text-center border-b border-slate-200">
                <div className="text-sm font-bold tracking-wide text-[#0F172A]">
                  TAX INVOICE — {completedInvoice.invoiceNumber}
                </div>
                <div className="flex flex-wrap justify-between text-xs text-slate-600 mt-3 text-left">
                  <div>
                    <span className="font-semibold text-[#0F172A]">Billed To:</span>{' '}
                    {completedInvoice.customerName}
                    {completedInvoice.customerPhone ? ` (${completedInvoice.customerPhone})` : ''}
                  </div>
                  <div>
                    <span className="font-semibold text-[#0F172A]">Payment:</span>{' '}
                    {completedInvoice.paymentMethod} &bull; {completedInvoice.paymentStatus}
                  </div>
                </div>
              </div>

              {/* Itemized Table */}
              <table className="w-full text-left text-xs mt-4 border-collapse">
                <thead>
                  <tr className="border-y border-slate-300 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-2.5 px-2 w-10">No</th>
                    <th className="py-2.5 px-2">Description</th>
                    <th className="py-2.5 px-2">Item Code</th>
                    <th className="py-2.5 px-2 text-right">Quantity</th>
                    <th className="py-2.5 px-2 text-right">Price</th>
                    <th className="py-2.5 px-2 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(completedInvoice.items || []).map((item: any, idx: number) => {
                    const matchedProd = products.find(
                      (p) => p._id === item.productId || p.sku === item.sku,
                    );
                    const itemImg = item.imageUrl || matchedProd?.imageUrl || '';
                    return (
                      <tr key={`${item.productId}-${idx}`}>
                        <td className="py-2.5 px-2 font-mono text-slate-500">
                          {String(idx + 1).padStart(2, '0')}
                        </td>
                        <td className="py-2.5 px-2 font-medium text-[#0F172A]">
                          <div className="flex items-center gap-2.5">
                            <ProductImage src={itemImg} alt={item.name} size="xs" />
                            <span>{item.name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 font-mono text-slate-600">{item.sku || '—'}</td>
                        <td className="py-2.5 px-2 text-right">{item.qty}</td>
                        <td className="py-2.5 px-2 text-right">{formatINR(item.unitPrice)}</td>
                        <td className="py-2.5 px-2 text-right font-semibold">{formatINR(item.lineTotal)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* Totals & Tax Breakdown */}
              <div className="mt-6 flex justify-end">
                <div className="w-full max-w-xs space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span>{formatINR(completedInvoice.subtotal)}</span>
                  </div>
                  {completedInvoice.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Offer / Discount</span>
                      <span>- {formatINR(completedInvoice.discountAmount)}</span>
                    </div>
                  )}
                  {completedInvoice.gstApplied && (
                    <>
                      <div className="flex justify-between text-slate-600">
                        <span>Net Taxable Value</span>
                        <span>{formatINR(completedInvoice.netAmount)}</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>CGST ({(completedInvoice.gstRate || 0) / 2}%)</span>
                        <span>{formatINR(completedInvoice.cgst)}</span>
                      </div>
                      <div className="flex justify-between text-slate-500">
                        <span>SGST ({(completedInvoice.gstRate || 0) / 2}%)</span>
                        <span>{formatINR(completedInvoice.sgst)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between text-sm font-bold text-[#0F172A] pt-2 border-t border-slate-300">
                    <span>Grand Total</span>
                    <span>{formatINR(completedInvoice.grandTotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Amount Paid</span>
                    <span>{formatINR(completedInvoice.amountPaid)}</span>
                  </div>
                  {completedInvoice.balanceAmount > 0 && (
                    <div className="flex justify-between font-bold text-rose-600">
                      <span>Balance Due</span>
                      <span>{formatINR(completedInvoice.balanceAmount)}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-10 pt-4 border-t border-slate-200 text-center text-[11px] text-slate-500">
                Thank you for shopping with {activeShopName}! Computer-generated A4 GST Tax Invoice.
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}

export default function BillingPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Billing & Smart POS">
          <div className="py-12 text-center text-sm text-slate-500">Loading billing workspace...</div>
        </AppShell>
      }
    >
      <BillingContent />
    </Suspense>
  );
}
