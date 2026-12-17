'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  IndianRupee,
  TrendingUp,
  Package,
  Boxes,
  Wallet,
  AlertTriangle,
  RefreshCw,
  Tag,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal } from '@/components/ui';
import { ProductImage } from '@/components/ProductImage';
import { apiFetch, formatINR } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function DashboardPage() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('weekly');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [restockProduct, setRestockProduct] = useState<any>(null);
  const [restockQty, setRestockQty] = useState('15');
  const [restocking, setRestocking] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`/reports/dashboard?period=${period}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleQuickRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockProduct) return;
    setRestocking(true);
    try {
      await apiFetch('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          productId: restockProduct._id,
          type: 'IN',
          quantity: Number(restockQty),
          referenceId: 'QUICK_RESTOCK',
          note: '1-click restock from Dashboard low-stock alert',
        }),
      });
      setRestockProduct(null);
      await loadDashboard();
    } finally {
      setRestocking(false);
    }
  };

  const kpis = data?.kpis || {
    totalSales: 0,
    todayRevenue: 0,
    totalProducts: 0,
    totalStockValue: 0,
    totalExpenses: 0,
    estimatedProfit: 0,
  };

  const kpiCards = [
    { label: 'Total Sales', value: formatINR(kpis.totalSales), icon: IndianRupee, accent: 'text-[#0D9488] bg-teal-50' },
    { label: "Today's Revenue", value: formatINR(kpis.todayRevenue), icon: TrendingUp, accent: 'text-[#0D9488] bg-teal-50' },
    { label: 'Active Products', value: String(kpis.totalProducts), icon: Package, accent: 'text-[#0F172A] bg-slate-100' },
    { label: 'Total Stock Value', value: formatINR(kpis.totalStockValue), icon: Boxes, accent: 'text-[#0F172A] bg-slate-100' },
    { label: 'Total Expenses', value: formatINR(kpis.totalExpenses), icon: Wallet, accent: 'text-amber-700 bg-amber-50' },
    { label: 'Estimated Profit', value: formatINR(kpis.estimatedProfit), icon: TrendingUp, accent: kpis.estimatedProfit >= 0 ? 'text-[#0D9488] bg-teal-50' : 'text-rose-700 bg-rose-50' },
  ];

  return (
    <AppShell title="Dashboard Overview — Glorry Bibbles" subtitle="Real-time KPIs, Sales vs Expenses & Inventory Alerts">
      {loading && !data ? (
        <div className="py-20 text-center text-sm text-slate-500">Loading dashboard metrics...</div>
      ) : (
        <div className="space-y-6">
          {/* 6 Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.label} className="p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">{card.label}</span>
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.accent}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="mt-3 text-xl font-bold text-[#0F172A]">{card.value}</div>
                </Card>
              );
            })}
          </div>

          {/* Dynamic Product Categories Strip */}
          {data?.categoryStats?.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
                Product Categories
              </h2>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
                {data.categoryStats.map((cat: any) => (
                  <Card key={cat._id} className="p-3.5 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                      <Tag className="w-4 h-4 text-[#0D9488]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#0F172A] truncate">{cat.name}</div>
                      <div className="text-[11px] text-slate-500">{cat.count} Items</div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}

          {/* Chart + Low Stock Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="p-5 lg:col-span-2">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">Sales &amp; Expense Trend</h2>
                  <p className="text-xs text-slate-500">Compare gross billing revenue against operating costs</p>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  <button
                    onClick={() => setPeriod('weekly')}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${
                      period === 'weekly' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Weekly
                  </button>
                  <button
                    onClick={() => setPeriod('monthly')}
                    className={`px-3 py-1 text-xs font-medium rounded-md ${
                      period === 'monthly' ? 'bg-white text-[#0F172A] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    Monthly
                  </button>
                </div>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data?.trend || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
                    <Tooltip />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      name="Sales (₹)"
                      stroke="#0D9488"
                      fill="#0D9488"
                      fillOpacity={0.18}
                      strokeWidth={2.5}
                    />
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      name="Expenses (₹)"
                      stroke="#0F172A"
                      fill="#0F172A"
                      fillOpacity={0.08}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            {/* Low-Stock Alert List */}
            <Card className="p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <h2 className="text-sm font-bold text-[#0F172A]">Low-Stock Alerts</h2>
                </div>
                <Badge tone="amber">{data?.lowStockAlerts?.length || 0} Items</Badge>
              </div>
              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto max-h-72">
                {data?.lowStockAlerts?.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">All products are adequately stocked.</p>
                ) : (
                  data?.lowStockAlerts?.map((item: any) => (
                    <div key={item._id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.name}
                          categoryName={item.categoryId?.name}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#0F172A] truncate">{item.name}</div>
                          <div className="text-[11px] text-slate-500">
                            SKU: {item.sku} &bull; Stock: <span className="font-semibold text-rose-600">{item.stockQty}</span> (Min {item.reorderLevel})
                          </div>
                        </div>
                      </div>
                      {user?.role !== 'AUDITOR' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setRestockProduct(item);
                            setRestockQty('15');
                          }}
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Restock</span>
                        </Button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* Recent Products Grid */}
          {data?.recentProducts?.length > 0 && (
            <Card className="p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">Recent Products</h2>
                  <p className="text-xs text-slate-500">Catalog preview with Cloudinary product images</p>
                </div>
                <Badge tone="teal">{data.recentProducts.length} Shown</Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
                {data.recentProducts.map((prod: any) => (
                  <div
                    key={prod._id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 space-y-2"
                  >
                    <ProductImage
                      src={prod.imageUrl}
                      alt={prod.name}
                      categoryName={prod.categoryId?.name}
                      size="card"
                    />
                    <div className="text-xs font-semibold text-[#0F172A] line-clamp-1">
                      {prod.name}
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-[#0D9488]">{formatINR(prod.sellingPrice)}</span>
                      <span className="text-slate-500">Qty {prod.stockQty}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Recent Invoices + Recent Expenses */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="p-5">
              <h2 className="text-sm font-bold text-[#0F172A] mb-3">Recent Invoices</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2">Invoice #</th>
                      <th className="py-2">Customer</th>
                      <th className="py-2 text-right">Amount</th>
                      <th className="py-2 text-center">Method</th>
                      <th className="py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.recentInvoices || []).map((inv: any) => (
                      <tr key={inv._id}>
                        <td className="py-2.5 font-medium text-[#0F172A]">{inv.invoiceNumber}</td>
                        <td className="py-2.5 text-slate-600">{inv.customerName}</td>
                        <td className="py-2.5 text-right font-semibold">{formatINR(inv.grandTotal)}</td>
                        <td className="py-2.5 text-center text-slate-500">{inv.paymentMethod}</td>
                        <td className="py-2.5 text-right">
                          <Badge tone={inv.paymentStatus === 'PAID' ? 'teal' : inv.paymentStatus === 'PARTIAL' ? 'amber' : 'rose'}>
                            {inv.paymentStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="text-sm font-bold text-[#0F172A] mb-3">Recent Expenses</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2">Date</th>
                      <th className="py-2">Category</th>
                      <th className="py-2">Description</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(data?.recentExpenses || []).map((exp: any) => (
                      <tr key={exp._id}>
                        <td className="py-2.5 text-slate-500">
                          {new Date(exp.date).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-2.5 font-medium text-[#0F172A]">{exp.category}</td>
                        <td className="py-2.5 text-slate-600 truncate max-w-[180px]">{exp.description || '—'}</td>
                        <td className="py-2.5 text-right font-semibold text-rose-600">
                          {formatINR(exp.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* 1-Click Restock Modal */}
      <Modal
        open={Boolean(restockProduct)}
        onClose={() => setRestockProduct(null)}
        title={`Restock — ${restockProduct?.name || ''}`}
      >
        <form onSubmit={handleQuickRestock} className="space-y-4">
          <p className="text-xs text-slate-600">
            Current Stock: <span className="font-bold">{restockProduct?.stockQty}</span> &bull; Reorder Level: {restockProduct?.reorderLevel}
          </p>
          <Input
            label="Quantity to Add (Stock-In)"
            type="number"
            min={1}
            required
            value={restockQty}
            onChange={(e) => setRestockQty(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRestockProduct(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={restocking}>
              {restocking ? 'Updating...' : 'Confirm Restock'}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
