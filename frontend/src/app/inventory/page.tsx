'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Truck, Edit2, Trash2 } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { ProductImage } from '@/components/ProductImage';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function InventoryPage() {
  const { user } = useAuth();
  const canEdit = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [tab, setTab] = useState<'ledger' | 'suppliers'>('ledger');
  const [movements, setMovements] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Stock adjustment modal
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustForm, setAdjustForm] = useState({
    productId: '',
    type: 'IN',
    quantity: '10',
    referenceId: '',
    note: '',
  });
  const [savingAdjust, setSavingAdjust] = useState(false);

  // Supplier modal
  const [supOpen, setSupOpen] = useState(false);
  const [editingSup, setEditingSup] = useState<any>(null);
  const [supForm, setSupForm] = useState({ name: '', phone: '', email: '', address: '', gstin: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [movs, prods, sups] = await Promise.all([
        apiFetch('/inventory/movements'),
        apiFetch('/products'),
        apiFetch('/suppliers'),
      ]);
      setMovements(movs);
      setProducts(prods);
      setSuppliers(sups);
      if (prods.length > 0 && !adjustForm.productId) {
        setAdjustForm((prev) => ({ ...prev, productId: prods[0]._id }));
      }
    } finally {
      setLoading(false);
    }
  }, [adjustForm.productId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAdjust(true);
    try {
      await apiFetch('/inventory/adjust', {
        method: 'POST',
        body: JSON.stringify({
          productId: adjustForm.productId,
          type: adjustForm.type,
          quantity: Number(adjustForm.quantity),
          referenceId: adjustForm.referenceId,
          note: adjustForm.note,
        }),
      });
      setAdjustOpen(false);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSavingAdjust(false);
    }
  };

  const openSupModal = (sup?: any) => {
    setEditingSup(sup || null);
    setSupForm({
      name: sup?.name || '',
      phone: sup?.phone || '',
      email: sup?.email || '',
      address: sup?.address || '',
      gstin: sup?.gstin || '',
    });
    setSupOpen(true);
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingSup) {
      await apiFetch(`/suppliers/${editingSup._id}`, { method: 'PATCH', body: JSON.stringify(supForm) });
    } else {
      await apiFetch('/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
    }
    setSupOpen(false);
    await loadData();
  };

  const handleDeleteSupplier = async (id: string) => {
    if (!confirm('Delete this supplier?')) return;
    await apiFetch(`/suppliers/${id}`, { method: 'DELETE' });
    await loadData();
  };

  return (
    <AppShell
      title="Inventory & Suppliers"
      subtitle="Immutable Stock Movements Ledger (Stock-In, Out, Returns, Adjustments) & Supplier Directory"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-white border border-slate-200 p-1">
            <button
              onClick={() => setTab('ledger')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                tab === 'ledger' ? 'bg-[#0F172A] text-white' : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              Stock Movements Ledger
            </button>
            <button
              onClick={() => setTab('suppliers')}
              className={`px-4 py-1.5 rounded-md text-sm font-medium ${
                tab === 'suppliers' ? 'bg-[#0F172A] text-white' : 'text-slate-600 hover:text-[#0F172A]'
              }`}
            >
              Suppliers ({suppliers.length})
            </button>
          </div>

          {canEdit && (
            <div className="flex gap-2">
              {tab === 'ledger' ? (
                <Button onClick={() => setAdjustOpen(true)}>
                  <Plus className="w-4 h-4" />
                  <span>Stock-In / Adjustment</span>
                </Button>
              ) : (
                <Button onClick={() => openSupModal()}>
                  <Truck className="w-4 h-4" />
                  <span>Add Supplier</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {tab === 'ledger' ? (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Date &amp; Time</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">Note</th>
                    <th className="px-4 py-3">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        Loading stock movements...
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Date(m.timestamp).toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <ProductImage
                              src={m.productId?.imageUrl}
                              alt={m.productId?.name || 'Product'}
                              size="sm"
                            />
                            <div>
                              <div className="font-semibold text-[#0F172A]">{m.productId?.name || 'Product'}</div>
                              <div className="text-xs text-slate-500">
                                {m.productId?.sku} &bull; Current Stock: {m.productId?.stockQty ?? '-'}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={m.type === 'IN' || m.type === 'RETURN' ? 'teal' : m.type === 'OUT' ? 'rose' : 'amber'}>
                            {m.type === 'IN' || m.type === 'RETURN' ? (
                              <ArrowDownLeft className="w-3 h-3 mr-1" />
                            ) : (
                              <ArrowUpRight className="w-3 h-3 mr-1" />
                            )}
                            {m.type}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right font-semibold">{m.quantity}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{m.referenceId || '—'}</td>
                        <td className="px-4 py-3 text-xs text-slate-600">{m.note || '—'}</td>
                        <td className="px-4 py-3 text-xs text-slate-500">{m.performedBy?.name || 'System'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suppliers.map((s) => (
              <Card key={s._id} className="p-4 space-y-2">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-[#0F172A]">{s.name}</h3>
                    <p className="text-xs text-[#0D9488] font-medium">{s.phone}</p>
                  </div>
                  {canEdit && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => openSupModal(s)}>
                        <Edit2 className="w-3.5 h-3.5" />
                      </Button>
                      {user?.role === 'ADMIN' && (
                        <Button size="sm" variant="ghost" onClick={() => handleDeleteSupplier(s._id)}>
                          <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                <p className="text-xs text-slate-600">{s.email || 'No email'}</p>
                <p className="text-xs text-slate-500">{s.address || 'No address'}</p>
                {s.gstin && <Badge tone="navy">GSTIN: {s.gstin}</Badge>}
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Stock Adjustment Modal */}
      <Modal open={adjustOpen} onClose={() => setAdjustOpen(false)} title="Stock-In / Movement Entry">
        <form onSubmit={handleAdjustSubmit} className="space-y-4">
          <Select
            label="Select Product"
            required
            value={adjustForm.productId}
            onChange={(e) => setAdjustForm({ ...adjustForm, productId: e.target.value })}
          >
            {products.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.sku}) — Stock: {p.stockQty}
              </option>
            ))}
          </Select>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Movement Type"
              value={adjustForm.type}
              onChange={(e) => setAdjustForm({ ...adjustForm, type: e.target.value })}
            >
              <option value="IN">IN (Stock-In / Purchase)</option>
              <option value="OUT">OUT (Damage / Removal)</option>
              <option value="RETURN">RETURN (Customer Return)</option>
              <option value="ADJUSTMENT">ADJUSTMENT (Set Exact Count)</option>
            </Select>
            <Input
              label="Quantity"
              type="number"
              min={1}
              required
              value={adjustForm.quantity}
              onChange={(e) => setAdjustForm({ ...adjustForm, quantity: e.target.value })}
            />
          </div>

          <Input
            label="Reference ID (PO # / Bill #)"
            value={adjustForm.referenceId}
            onChange={(e) => setAdjustForm({ ...adjustForm, referenceId: e.target.value })}
            placeholder={adjustForm.type === 'ADJUSTMENT' ? 'Use EXACT to set exact stock' : 'PO-2026-01'}
          />

          <Input
            label="Note"
            value={adjustForm.note}
            onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
            placeholder="Reason for stock movement"
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setAdjustOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingAdjust}>
              {savingAdjust ? 'Saving...' : 'Record Movement'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Supplier Modal */}
      <Modal open={supOpen} onClose={() => setSupOpen(false)} title={editingSup ? 'Edit Supplier' : 'Add Supplier'}>
        <form onSubmit={handleSaveSupplier} className="space-y-3">
          <Input label="Supplier Name" required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
          <Input label="Phone" required value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
          <Input label="Email" type="email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} />
          <Input label="Address" value={supForm.address} onChange={(e) => setSupForm({ ...supForm, address: e.target.value })} />
          <Input label="GSTIN" value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSupOpen(false)}>Cancel</Button>
            <Button type="submit">Save Supplier</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
