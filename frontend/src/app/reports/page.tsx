'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, Send, Search } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input } from '@/components/ui';
import { API_BASE, apiFetch, formatINR, getAuthToken } from '@/lib/api';

export default function ReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [txSearch, setTxSearch] = useState('');
  const [dispatchInfo, setDispatchInfo] = useState<any>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      const res = await apiFetch(`/reports/summary?${qs.toString()}`);
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const downloadFile = async (type: 'pdf' | 'excel') => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const token = getAuthToken();
    const res = await fetch(`${API_BASE}/reports/export/${type}?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = type === 'pdf' ? 'glorry-bibbles-auditor-report.pdf' : 'glorry-bibbles-auditor-report.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDispatch = async () => {
    const qs = new URLSearchParams();
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);
    const res = await apiFetch(`/reports/dispatch?${qs.toString()}`, { method: 'POST' });
    setDispatchInfo(res);
  };

  const filteredInvoices = (data?.invoices || []).filter((inv: any) => {
    if (!txSearch.trim()) return true;
    const q = txSearch.toLowerCase();
    return (
      inv.invoiceNumber.toLowerCase().includes(q) ||
      (inv.customerName || '').toLowerCase().includes(q)
    );
  });

  return (
    <AppShell
      title="Auditor & Business Reports"
      subtitle="Sales, GST Breakdown, P&L Statement, Stock Valuation & One-Click PDF / Excel Export"
    >
      <div className="space-y-6">
        {/* Filter & Export Bar */}
        <Card className="p-4 flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Input label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            <Button variant="outline" onClick={() => { setFrom(''); setTo(''); }}>
              Reset
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => downloadFile('pdf')}>
              <FileDown className="w-4 h-4 text-rose-600" />
              <span>Export PDF</span>
            </Button>
            <Button variant="outline" onClick={() => downloadFile('excel')}>
              <FileSpreadsheet className="w-4 h-4 text-[#0D9488]" />
              <span>Export Excel (.xlsx)</span>
            </Button>
            <Button onClick={handleDispatch}>
              <Send className="w-4 h-4" />
              <span>Share to Auditor</span>
            </Button>
          </div>
        </Card>

        {dispatchInfo && (
          <Card className="p-4 bg-teal-50 border-teal-200 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#0F172A]">
              <span className="font-bold">Auditor Summary Compiled</span> (Target Email: {dispatchInfo.auditorEmail || 'Not set'})
            </div>
            <div className="flex gap-2">
              <a
                href={`mailto:${dispatchInfo.auditorEmail}?subject=${encodeURIComponent('Glorry Bibbles Auditor Financial Summary')}&body=${encodeURIComponent(dispatchInfo.summaryText)}`}
                className="px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-medium"
              >
                Open Email Draft
              </a>
              <a
                href={`https://wa.me/${(dispatchInfo.auditorWhatsapp || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(dispatchInfo.summaryText)}`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-medium"
              >
                Send via WhatsApp
              </a>
            </div>
          </Card>
        )}

        {loading || !data ? (
          <div className="py-16 text-center text-sm text-slate-500">Compiling financial reports...</div>
        ) : (
          <>
            {/* Sales Report & P&L Statement */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#0F172A] border-b border-slate-200 pb-2">
                  Sales &amp; GST Tax Summary
                </h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Invoices</span>
                    <span className="font-semibold">{data.salesReport.invoiceCount}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Gross Sales</span>
                    <span className="font-semibold">{formatINR(data.salesReport.grossSales)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Discounts / Offers</span>
                    <span className="text-amber-600">- {formatINR(data.salesReport.totalDiscounts)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#0F172A] pt-1 border-t border-slate-100">
                    <span>Net Sales (Incl. GST)</span>
                    <span>{formatINR(data.salesReport.netSalesInclTax)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Taxable Value (Excl. GST)</span>
                    <span>{formatINR(data.salesReport.netSalesExclTax)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>CGST / SGST Split</span>
                    <span>
                      {formatINR(data.salesReport.totalCgst)} / {formatINR(data.salesReport.totalSgst)}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#0D9488]">
                    <span>Total GST Collected</span>
                    <span>{formatINR(data.salesReport.totalGstCollected)}</span>
                  </div>
                </div>
              </Card>

              <Card className="p-5 space-y-3">
                <h2 className="text-sm font-bold text-[#0F172A] border-b border-slate-200 pb-2">
                  Profit &amp; Loss (P&amp;L) Statement
                </h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Net Sales (Excl. Tax)</span>
                    <span className="font-semibold">{formatINR(data.pnl.netSalesExclTax)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Cost of Goods Sold (COGS)</span>
                    <span className="text-rose-600">- {formatINR(data.pnl.cogs)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#0F172A] pt-1 border-t border-slate-100">
                    <span>Gross Profit</span>
                    <span>{formatINR(data.pnl.grossProfit)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Total Operating Expenses</span>
                    <span className="text-rose-600">- {formatINR(data.pnl.totalOperatingExpenses)}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-200">
                    <span>Estimated Operating Profit</span>
                    <span className={data.pnl.operatingProfit >= 0 ? 'text-[#0D9488]' : 'text-rose-600'}>
                      {formatINR(data.pnl.operatingProfit)}
                    </span>
                  </div>
                </div>
              </Card>
            </div>

            {/* Stock Valuation Summary */}
            <Card className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">Stock Valuation Report</h2>
                  <p className="text-xs text-slate-500">
                    {data.stockSummary.skuCount} Active SKUs &bull; {data.stockSummary.totalUnits} Total Units
                  </p>
                </div>
                <Badge tone="teal">
                  Total Cost Valuation: {formatINR(data.stockSummary.totalStockCostValue)}
                </Badge>
              </div>
              <div className="overflow-x-auto max-h-64 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">SKU</th>
                      <th className="px-3 py-2">Product</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Purchase Cost</th>
                      <th className="px-3 py-2 text-right">Stock Cost Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.stockValuation.map((s: any) => (
                      <tr key={s._id}>
                        <td className="px-3 py-2 font-mono">{s.sku}</td>
                        <td className="px-3 py-2 font-medium text-[#0F172A]">{s.name}</td>
                        <td className="px-3 py-2 text-slate-500">{s.category}</td>
                        <td className="px-3 py-2 text-right">{s.stockQty}</td>
                        <td className="px-3 py-2 text-right">{formatINR(s.purchasePrice)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatINR(s.totalCostValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Searchable Billing Transaction Register */}
            <Card className="p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-[#0F172A]">Billing Transaction Register</h2>
                <div className="relative w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Filter invoice # or customer..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>
              <div className="overflow-x-auto max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                    <tr>
                      <th className="px-3 py-2">Invoice #</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Customer</th>
                      <th className="px-3 py-2 text-right">Taxable</th>
                      <th className="px-3 py-2 text-right">GST</th>
                      <th className="px-3 py-2 text-right">Grand Total</th>
                      <th className="px-3 py-2 text-center">Method</th>
                      <th className="px-3 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredInvoices.map((inv: any) => (
                      <tr key={inv._id}>
                        <td className="px-3 py-2 font-semibold">{inv.invoiceNumber}</td>
                        <td className="px-3 py-2 text-slate-500">
                          {new Date(inv.createdAt).toLocaleDateString('en-IN')}
                        </td>
                        <td className="px-3 py-2">{inv.customerName}</td>
                        <td className="px-3 py-2 text-right">{formatINR(inv.netAmount)}</td>
                        <td className="px-3 py-2 text-right">{formatINR(inv.totalGst)}</td>
                        <td className="px-3 py-2 text-right font-bold">{formatINR(inv.grandTotal)}</td>
                        <td className="px-3 py-2 text-center">{inv.paymentMethod}</td>
                        <td className="px-3 py-2 text-right">
                          <Badge tone={inv.paymentStatus === 'PAID' ? 'teal' : 'amber'}>
                            {inv.paymentStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
