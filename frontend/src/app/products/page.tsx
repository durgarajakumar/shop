'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Plus,
  Search,
  FolderPlus,
  Edit2,
  Archive,
  Upload,
  Sparkles,
  Trash2,
  LayoutGrid,
  List,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui';
import { ProductImage } from '@/components/ProductImage';
import { apiFetch, formatINR, uploadFileToBackend } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

function ProductsContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const urlSearch = searchParams.get('search');
  const urlProductId = searchParams.get('productId');
  const canEdit = user?.role === 'ADMIN' || user?.role === 'STAFF';

  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(null);
  const [selectedCat, setSelectedCat] = useState('');
  const [loading, setLoading] = useState(true);

  // Product Modal
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<any>(null);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    categoryId: '',
    supplierId: '',
    purchasePrice: '',
    sellingPrice: '',
    stockQty: '',
    reorderLevel: '5',
    description: '',
    imageUrl: '',
    imagePublicId: '',
  });
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [applyingSuggestion, setApplyingSuggestion] = useState<string | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [uploadNote, setUploadNote] = useState('');
  const [savingProd, setSavingProd] = useState(false);

  // Dynamic Category Manager Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (selectedCat) qs.set('categoryId', selectedCat);
      const [prods, cats, sups] = await Promise.all([
        apiFetch(`/products?${qs.toString()}`),
        apiFetch('/categories?includeArchived=true'),
        apiFetch('/suppliers'),
      ]);
      setProducts(prods);
      setCategories(cats);
      setSuppliers(sups);
    } finally {
      setLoading(false);
    }
  }, [search, selectedCat]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (urlSearch !== null) {
      setSearch(urlSearch);
    }
  }, [urlSearch]);

  useEffect(() => {
    if (urlProductId) {
      setHighlightedProductId(urlProductId);
    }
  }, [urlProductId]);

  const activeCategories = categories.filter((c) => c.isActive);

  // Automatically fetch smart image suggestions based on product name, category & description
  useEffect(() => {
    if (!prodModalOpen) return;
    const catName =
      activeCategories.find((c) => c._id === form.categoryId)?.name || '';
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({
          name: form.name || '',
          category: catName,
          description: form.description || '',
        });
        const list = await apiFetch(`/products/image-suggestions?${qs.toString()}`);
        setSuggestions(list || []);
      } catch {
        // ignore
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [prodModalOpen, form.name, form.categoryId, form.description, activeCategories]);

  const openNewProduct = () => {
    setEditingProd(null);
    setForm({
      name: '',
      sku: `GB-${Math.floor(1000 + Math.random() * 9000)}`,
      categoryId: activeCategories[0]?._id || '',
      supplierId: suppliers[0]?._id || '',
      purchasePrice: '',
      sellingPrice: '',
      stockQty: '10',
      reorderLevel: '5',
      description: '',
      imageUrl: '',
      imagePublicId: '',
    });
    setUploadNote('');
    setProdModalOpen(true);
  };

  const openEditProduct = (p: any) => {
    setEditingProd(p);
    setForm({
      name: p.name,
      sku: p.sku,
      categoryId: p.categoryId?._id || p.categoryId || '',
      supplierId: p.supplierId?._id || p.supplierId || '',
      purchasePrice: String(p.purchasePrice),
      sellingPrice: String(p.sellingPrice),
      stockQty: String(p.stockQty),
      reorderLevel: String(p.reorderLevel),
      description: p.description || '',
      imageUrl: p.imageUrl || '',
      imagePublicId: p.imagePublicId || '',
    });
    setUploadNote('');
    setProdModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setUploadNote('');
    try {
      const res = await uploadFileToBackend(file, 'products');
      setForm((prev) => ({
        ...prev,
        imageUrl: res.url,
        imagePublicId: res.publicId,
      }));
      setUploadNote(
        res.storage === 'cloudinary'
          ? 'Uploaded & optimized on Cloudinary Cloud'
          : 'Saved locally (Add Cloudinary keys for Cloud CDN)',
      );
    } catch (err: any) {
      setUploadNote(err.message || 'Upload failed');
    } finally {
      setUploadingImg(false);
    }
  };

  const handlePickSuggestion = async (preset: any) => {
    setApplyingSuggestion(preset.key);
    setUploadNote('');
    try {
      const res = await apiFetch('/products/apply-suggested-image', {
        method: 'POST',
        body: JSON.stringify({ presetKey: preset.key }),
      });
      setForm((prev) => ({
        ...prev,
        imageUrl: res.url,
        imagePublicId: res.publicId,
      }));
      setUploadNote(`Applied "${preset.label}" image via Cloudinary`);
    } catch (err: any) {
      setUploadNote(err.message || 'Failed to apply suggested image');
    } finally {
      setApplyingSuggestion(null);
    }
  };

  const handleRemoveImage = () => {
    setForm((prev) => ({ ...prev, imageUrl: '', imagePublicId: '' }));
    setUploadNote('Image removed — category placeholder or auto-match will apply.');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProd(true);
    try {
      const payload: any = {
        name: form.name,
        sku: form.sku,
        categoryId: form.categoryId,
        supplierId: form.supplierId || undefined,
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
        reorderLevel: Number(form.reorderLevel),
        description: form.description,
        imageUrl: form.imageUrl,
        imagePublicId: form.imagePublicId,
      };
      if (!editingProd) {
        payload.stockQty = Number(form.stockQty);
        await apiFetch('/products', { method: 'POST', body: JSON.stringify(payload) });
      } else {
        await apiFetch(`/products/${editingProd._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      }
      setProdModalOpen(false);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSavingProd(false);
    }
  };

  const handleArchiveProduct = async (id: string) => {
    if (!confirm('Archive this product?')) return;
    await apiFetch(`/products/${id}`, { method: 'DELETE' });
    await loadData();
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    if (editingCatId) {
      await apiFetch(`/categories/${editingCatId}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: newCatName, description: newCatDesc }),
      });
    } else {
      const created = await apiFetch('/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newCatName, description: newCatDesc }),
      });
      if (prodModalOpen && created?._id) {
        setForm((prev) => ({ ...prev, categoryId: created._id }));
      }
    }
    setNewCatName('');
    setNewCatDesc('');
    setEditingCatId(null);
    await loadData();
  };

  const toggleCategoryStatus = async (cat: any) => {
    await apiFetch(`/categories/${cat._id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !cat.isActive }),
    });
    await loadData();
  };

  const currentModalCategoryName =
    activeCategories.find((c) => c._id === form.categoryId)?.name || '';

  return (
    <AppShell
      title="Products & Dynamic Categories"
      subtitle="Smart product image matching, Cloudinary media storage & dynamic categories"
    >
      <div className="space-y-5">
        {/* Toolbar */}
        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product or SKU..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-[var(--color-accent)] focus:outline-none"
              />
            </div>

            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-[var(--color-accent)] focus:outline-none"
            >
              <option value="">All Categories</option>
              {activeCategories.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.productCount})
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md ${
                  viewMode === 'grid' ? 'bg-white shadow-sm text-[#0F172A]' : 'text-slate-500'
                }`}
                title="Product Cards View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`p-1.5 rounded-md ${
                  viewMode === 'table' ? 'bg-white shadow-sm text-[#0F172A]' : 'text-slate-500'
                }`}
                title="Table View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>

          {canEdit && (
            <div className="flex items-center gap-2">
              <Button variant="outline" onClick={() => setCatModalOpen(true)}>
                <FolderPlus className="w-4 h-4" />
                <span>Manage Categories</span>
              </Button>
              <Button onClick={openNewProduct}>
                <Plus className="w-4 h-4" />
                <span>Add Product</span>
              </Button>
            </div>
          )}
        </Card>

        {/* Product Grid or Table */}
        {loading ? (
          <Card className="p-12 text-center text-sm text-slate-500">Loading products...</Card>
        ) : products.length === 0 ? (
          <Card className="p-12 text-center text-sm text-slate-500">No products found.</Card>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {products.map((p) => {
              const low = p.stockQty <= p.reorderLevel;
              const isHighlighted = highlightedProductId === p._id;
              return (
                <Card
                  key={p._id}
                  className={`overflow-hidden flex flex-col hover:shadow-md transition-shadow ${
                    isHighlighted ? 'ring-2 ring-[var(--color-accent)] bg-teal-50/40' : ''
                  }`}
                >
                  <div className="p-3 bg-slate-50/70 border-b border-slate-100">
                    <ProductImage
                      src={p.imageUrl}
                      alt={p.name}
                      categoryName={p.categoryId?.name}
                      size="card"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-slate-400">{p.sku}</span>
                        <Badge tone={low ? 'rose' : 'teal'}>
                          Stock: {p.stockQty}
                        </Badge>
                      </div>
                      <h3 className="text-sm font-bold text-[#0F172A] line-clamp-2">{p.name}</h3>
                      <div className="text-xs text-slate-500">{p.categoryId?.name || 'Uncategorized'}</div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <div>
                        <div className="text-base font-bold text-[var(--color-accent)]">
                          {formatINR(p.sellingPrice)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Cost: {formatINR(p.purchasePrice)}
                        </div>
                      </div>
                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <Button size="sm" variant="outline" onClick={() => openEditProduct(p)}>
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </Button>
                          {user?.role === 'ADMIN' && (
                            <Button size="sm" variant="ghost" onClick={() => handleArchiveProduct(p._id)}>
                              <Archive className="w-3.5 h-3.5 text-rose-600" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">SKU / Barcode</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-right">Purchase</th>
                    <th className="px-4 py-3 text-right">Selling (MRP)</th>
                    <th className="px-4 py-3 text-right">Stock</th>
                    {canEdit && <th className="px-4 py-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => {
                    const low = p.stockQty <= p.reorderLevel;
                    return (
                      <tr key={p._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <ProductImage
                              src={p.imageUrl}
                              alt={p.name}
                              categoryName={p.categoryId?.name}
                              size="sm"
                            />
                            <div>
                              <div className="font-semibold text-[#0F172A]">{p.name}</div>
                              <div className="text-xs text-slate-500">{p.supplierId?.name || 'No supplier'}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-600">{p.sku}</td>
                        <td className="px-4 py-3">
                          <Badge tone="navy">{p.categoryId?.name || 'Uncategorized'}</Badge>
                        </td>
                        <td className="px-4 py-3 text-right text-slate-600">{formatINR(p.purchasePrice)}</td>
                        <td className="px-4 py-3 text-right font-semibold text-[#0F172A]">
                          {formatINR(p.sellingPrice)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Badge tone={low ? 'rose' : 'teal'}>
                            {p.stockQty} {low ? '(Low)' : ''}
                          </Badge>
                        </td>
                        {canEdit && (
                          <td className="px-4 py-3 text-right space-x-1">
                            <Button size="sm" variant="ghost" onClick={() => openEditProduct(p)}>
                              <Edit2 className="w-3.5 h-3.5" />
                            </Button>
                            {user?.role === 'ADMIN' && (
                              <Button size="sm" variant="ghost" onClick={() => handleArchiveProduct(p._id)}>
                                <Archive className="w-3.5 h-3.5 text-rose-600" />
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* Add / Edit Product Modal with Smart Image Matcher & Cloudinary Upload */}
      <Modal
        open={prodModalOpen}
        onClose={() => setProdModalOpen(false)}
        title={editingProd ? 'Edit Product' : 'Add New Product'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveProduct} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Product Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g., Children's Illustrated Bible"
            />
            <Input
              label="SKU / Barcode"
              required
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Select
                  label="Category"
                  required
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                >
                  <option value="">Select Category</option>
                  {activeCategories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="button" variant="outline" onClick={() => setCatModalOpen(true)} title="Create Category">
                <Plus className="w-4 h-4" />
              </Button>
            </div>

            <Select
              label="Supplier"
              value={form.supplierId}
              onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
            >
              <option value="">No Supplier</option>
              {suppliers.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </div>

          <Input
            label="Product Description (used for smart image matching)"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="e.g., Hardcover study edition with maps and commentary"
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label="Purchase Price (₹)"
              type="number"
              min={0}
              step="0.01"
              required
              value={form.purchasePrice}
              onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
            />
            <Input
              label="Selling Price (₹)"
              type="number"
              min={0}
              step="0.01"
              required
              value={form.sellingPrice}
              onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
            />
            {!editingProd && (
              <Input
                label="Opening Stock"
                type="number"
                min={0}
                required
                value={form.stockQty}
                onChange={(e) => setForm({ ...form, stockQty: e.target.value })}
              />
            )}
            <Input
              label="Reorder Level"
              type="number"
              min={0}
              required
              value={form.reorderLevel}
              onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })}
            />
          </div>

          {/* Product Image Upload, Preview, Replace, Remove & Auto-Suggestions */}
          <div className="rounded-xl border border-slate-200 p-4 bg-slate-50/70 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0F172A]">
                Product Image (Cloudinary Storage)
              </span>
              {form.imageUrl && (
                <button
                  type="button"
                  onClick={handleRemoveImage}
                  className="inline-flex items-center gap-1 text-xs text-rose-600 hover:underline"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove Image</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <ProductImage
                src={form.imageUrl}
                alt={form.name || 'Preview'}
                categoryName={currentModalCategoryName}
                size="lg"
              />
              <div className="flex-1 space-y-2 min-w-[200px]">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 text-xs font-medium cursor-pointer hover:bg-slate-50">
                    <Upload className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                    <span>
                      {uploadingImg
                        ? 'Uploading to Cloudinary...'
                        : form.imageUrl
                        ? 'Replace Image'
                        : 'Upload Custom Image'}
                    </span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                </div>
                <input
                  type="text"
                  placeholder="Or paste custom Cloudinary / image URL..."
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                />
                {uploadNote && <p className="text-[11px] text-[var(--color-accent)]">{uploadNote}</p>}
              </div>
            </div>

            {/* Automatic & Manual Image Suggestions */}
            {suggestions.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--color-accent)]" />
                  <span>
                    Suggested Images for &quot;{form.name || currentModalCategoryName || 'Product'}&quot; (Click to Apply):
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {suggestions.map((sug) => (
                    <button
                      key={sug.key}
                      type="button"
                      disabled={applyingSuggestion === sug.key}
                      onClick={() => handlePickSuggestion(sug)}
                      className={`group relative rounded-lg border p-1.5 bg-white text-center hover:border-[var(--color-accent)] transition-all ${
                        sug.isBestMatch ? 'border-teal-300 ring-1 ring-teal-200' : 'border-slate-200'
                      }`}
                    >
                      <img
                        src={sug.previewDataUri}
                        alt={sug.label}
                        className="w-full aspect-square rounded object-cover"
                      />
                      <div className="text-[10px] font-medium text-[#0F172A] truncate mt-1">
                        {applyingSuggestion === sug.key ? 'Saving...' : sug.label}
                      </div>
                      {sug.isBestMatch && (
                        <span className="absolute -top-1.5 left-1 px-1.5 py-0.2 rounded bg-[#0D9488] text-white text-[9px] font-bold">
                          Best
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setProdModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingProd}>
              {savingProd ? 'Saving...' : 'Save Product'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Dynamic Category Manager Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => {
          setCatModalOpen(false);
          setEditingCatId(null);
          setNewCatName('');
          setNewCatDesc('');
        }}
        title="Dynamic Category Manager"
      >
        <div className="space-y-4">
          <form onSubmit={handleSaveCategory} className="space-y-3 border-b border-slate-200 pb-4">
            <Input
              label={editingCatId ? 'Rename Category' : 'New Category Name'}
              required
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="e.g., Study Guides & Commentaries"
            />
            <Input
              label="Description (optional)"
              value={newCatDesc}
              onChange={(e) => setNewCatDesc(e.target.value)}
              placeholder="Short description"
            />
            <div className="flex justify-end gap-2">
              {editingCatId && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingCatId(null);
                    setNewCatName('');
                    setNewCatDesc('');
                  }}
                >
                  Cancel Edit
                </Button>
              )}
              <Button type="submit">{editingCatId ? 'Update Category' : 'Add Category'}</Button>
            </div>
          </form>

          <div className="space-y-2 max-h-60 overflow-y-auto">
            {categories.map((cat) => (
              <div
                key={cat._id}
                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200"
              >
                <div>
                  <div className="text-sm font-semibold text-[#0F172A]">
                    {cat.name}{' '}
                    {!cat.isActive && <span className="text-xs text-rose-600">(Archived)</span>}
                  </div>
                  <div className="text-xs text-slate-500">
                    {cat.productCount} products {cat.description ? `• ${cat.description}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setEditingCatId(cat._id);
                      setNewCatName(cat.name);
                      setNewCatDesc(cat.description || '');
                    }}
                  >
                    Rename
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => toggleCategoryStatus(cat)}>
                    {cat.isActive ? 'Archive' : 'Restore'}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Products & Categories">
          <div className="py-12 text-center text-sm text-slate-500">Loading products...</div>
        </AppShell>
      }
    >
      <ProductsContent />
    </Suspense>
  );
}
