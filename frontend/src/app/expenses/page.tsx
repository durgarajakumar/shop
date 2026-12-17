'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Upload, Trash2, Calculator, ExternalLink } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { apiFetch, formatINR, uploadFileToBackend } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function ExpensesPage() {
  const { user } = useAuth();
  const canEdit = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [tab, setTab] = useState<'expenses' | 'cash'>('expenses');
  const [expenses, setExpenses] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<string[]>([
    'Purchase',
    'Salary',
    'Rent',
    'Electricity',
    'Transport',
    'Maintenance',
    'Other',
  ]);
  const [filterCat, setFilterCat] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Expense Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [customCategory, setCustomCategory] = useState('');
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    category: 'Purchase',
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

  const loadExpenses = useCallback(async () => {
    const qs = new URLSearchParams();
    if (filterCat !== 'ALL') qs.set('category', filterCat);
    if (fromDate) qs.set('from', fromDate);
    if (toDate) qs.set('to', toDate);

    const [expRes, sett] = await Promise.all([
      apiFetch(`/expenses?${qs.toString()}`),
      apiFetch('/settings'),
    ]);
    setExpenses(expRes.expenses || []);
    setTotal(expRes.total || 0);
    if (sett?.expenseCategories?.length) {
      setCategories(sett.expenseCategories);
    }
  }, [filterCat, fromDate, toDate]);

  const loadCashSummary = useCallback(async () => {
    const res = await apiFetch(`/expenses/cash-reconciliation?date=${reconDate}`);
    setCashSummary(res);
  }, [reconDate]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  useEffect(() => {
    loadCashSummary();
  }, [loadCashSummary]);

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

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenCat = form.category === '__CUSTOM__' ? customCategory.trim() : form.category;
    if (!chosenCat) return alert('Enter a category name');

    await apiFetch('/expenses', {
      method: 'POST',
      body: JSON.stringify({
        date: form.date,
        category: chosenCat,
        amount: Number(form.amount),
        paymentMethod: form.paymentMethod,
        description: form.description,
        receiptUrl: form.receiptUrl,
      }),
    });
    setModalOpen(false);
    setForm({
      date: new Date().toISOString().slice(0, 10),
      category: categories[0] || 'Purchase',
      amount: '',
      paymentMethod: 'CASH',
      description: '',
      receiptUrl: '',
    });
    setCustomCategory('');
    await loadExpenses();
    await loadCashSummary();
  };

  const handleDeleteExpense = async (id: string) => {
    if (!confirm('Delete this expense record?')) return;
    await apiFetch(`/expenses/${id}`, { method: 'DELETE' });
    await loadExpenses();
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
      title="Expenses & Daily Cash Drawer"
      subtitle="Track daily operating costs with Cloudinary receipts & shift cash reconciliation"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
            <button
              onClick={() => setTab('expenses')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                tab === 'expenses' ? 'bg-[#0F172A] text-white' : 'text-slate-600'
              }`}
            >
              Operating Expenses
            </button>
            <button
              onClick={() => setTab('cash')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                tab === 'cash' ? 'bg-[#0F172A] text-white' : 'text-slate-600'
              }`}
            >
              Cash Drawer Reconciliation
            </button>
          </div>

          {canEdit && tab === 'expenses' && (
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Log Expense</span>
            </Button>
          )}
        </div>

        {tab === 'expenses' ? (
          <>
            <Card className="p-4 flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <Select
                  label="Category"
                  value={filterCat}
                  onChange={(e) => setFilterCat(e.target.value)}
                >
                  <option value="ALL">All Categories</option>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
                <Input label="From Date" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
                <Input label="To Date" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
              </div>

              <div className="text-right">
                <div className="text-xs text-slate-500">Filtered Total Expenses</div>
                <div className="text-xl font-bold text-rose-600">{formatINR(total)}</div>
              </div>
            </Card>

            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Description</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Receipt</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      {user?.role === 'ADMIN' && <th className="px-4 py-3 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expenses.map((e) => (
                      <tr key={e._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Date(e.date).toLocaleDateString('en-IN')}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="navy">{e.category}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{e.description || '—'}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{e.paymentMethod}</td>
                        <td className="px-4 py-3 text-xs">
                          {e.receiptUrl ? (
                            <a
                              href={e.receiptUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#0D9488] hover:underline"
                            >
                              <span>View Receipt</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span className="text-slate-400">No file</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-rose-600">
                          {formatINR(e.amount)}
                        </td>
                        {user?.role === 'ADMIN' && (
                          <td className="px-4 py-3 text-right">
                            <Button size="sm" variant="ghost" onClick={() => handleDeleteExpense(e._id)}>
                              <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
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

      {/* Add Expense Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Log Operating Expense">
        <form onSubmit={handleCreateExpense} className="space-y-3">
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
              {categories.map((c) => (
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
            </Select>
          </div>

          <Input
            label="Description"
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
            <Button type="submit">Save Expense</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
