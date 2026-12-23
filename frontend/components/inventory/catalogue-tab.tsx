'use client';

import Image from 'next/image';
import { FormEvent, useEffect, useState } from 'react';
import { ConfirmDeleteModal } from '@/components/confirm-delete-modal';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  MaterialCategoryItem,
  MaterialItem,
  PaginationMeta,
} from '@/lib/types';

interface MaterialFormState {
  code: string;
  name: string;
  category_id: string;
  unit: string;
  weight_kg: string;
  low_stock_threshold: string;
  replacement_value: string;
  specifications: string;
  is_active: boolean;
}

const EMPTY_FORM: MaterialFormState = {
  code: '',
  name: '',
  category_id: '',
  unit: 'Piece',
  weight_kg: '',
  low_stock_threshold: '10',
  replacement_value: '',
  specifications: '',
  is_active: true,
};

interface MaterialsResponse {
  data: MaterialItem[];
  categories: Array<{ id: number; name: string }>;
  meta: PaginationMeta;
}

export function CatalogueTab({
  canManage,
  refreshSignal,
  onInventoryMutated,
}: {
  canManage: boolean;
  refreshSignal: number;
  onInventoryMutated: () => void;
}) {
  const toast = useToast();
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [categories, setCategories] = useState<Array<{ id: number; name: string }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MaterialItem | null>(null);
  const [form, setForm] = useState<MaterialFormState>(EMPTY_FORM);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [quickAddCategory, setQuickAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);

  const [deletingItem, setDeletingItem] = useState<MaterialItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${categoryFilter}|${reloadNonce}|${refreshSignal}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '20' });
    if (search.trim()) params.set('search', search.trim());
    if (categoryFilter) params.set('category_id', categoryFilter);

    apiRequest<MaterialsResponse>(`/materials?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setMaterials(res.data);
        setCategories(res.categories);
        setTotal(res.meta.total);
        setLastPage(res.meta.last_page);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load materials.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [page, search, categoryFilter, requestKey]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      category_id: categories[0] ? String(categories[0].id) : '',
    });
    setPhotoFile(null);
    setQuickAddCategory(false);
    setNewCategoryName('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: MaterialItem) => {
    const matchedCat =
      item.category_id ??
      categories.find((c) => c.name === item.category)?.id ??
      categories[0]?.id;

    setEditing(item);
    setForm({
      code: item.code,
      name: item.name,
      category_id: matchedCat ? String(matchedCat) : '',
      unit: item.unit,
      weight_kg: item.weight_kg !== null ? String(item.weight_kg) : '',
      low_stock_threshold: String(item.low_stock_threshold),
      replacement_value:
        item.replacement_value !== null && item.replacement_value !== undefined
          ? String(item.replacement_value)
          : '',
      specifications: item.specifications ?? '',
      is_active: item.is_active,
    });
    setPhotoFile(null);
    setQuickAddCategory(false);
    setNewCategoryName('');
    setFormError(null);
    setModalOpen(true);
  };

  const handleQuickCreateCategory = async () => {
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    setCreatingCategory(true);

    try {
      const res = await apiRequest<{ category: MaterialCategoryItem }>(
        '/material-categories',
        {
          method: 'POST',
          body: { name: trimmed },
        },
      );

      setCategories((prev) =>
        [...prev, { id: res.category.id, name: res.category.name }].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
      setForm((prev) => ({ ...prev, category_id: String(res.category.id) }));
      setNewCategoryName('');
      setQuickAddCategory(false);
      toast.success(`Added category "${res.category.name}".`);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to create category.';
      toast.error(msg);
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      let savedId = editing?.id;

      const bodyPayload = {
        code: form.code,
        name: form.name,
        category_id: Number(form.category_id),
        unit: form.unit,
        weight_kg: form.weight_kg.trim() ? Number(form.weight_kg) : null,
        low_stock_threshold: Number(form.low_stock_threshold || 0),
        replacement_value: form.replacement_value.trim()
          ? Number(form.replacement_value)
          : null,
        specifications: form.specifications || null,
        is_active: form.is_active,
      };

      if (editing) {
        await apiRequest(`/materials/${editing.id}`, {
          method: 'PUT',
          body: bodyPayload,
        });
      } else {
        const res = await apiRequest<{ material: MaterialItem }>('/materials', {
          method: 'POST',
          body: bodyPayload,
        });
        savedId = res.material.id;
      }

      if (photoFile && savedId) {
        const fd = new FormData();
        fd.append('photo', photoFile);
        await apiRequest(`/materials/${savedId}/photo`, {
          method: 'POST',
          body: fd,
        });
      }

      setModalOpen(false);
      setReloadNonce((n) => n + 1);
      onInventoryMutated();
      toast.success(editing ? `Updated ${form.name}.` : `Created ${form.name}.`);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to save material.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await apiRequest(`/materials/${deletingItem.id}`, { method: 'DELETE' });
      toast.success(`Deleted ${deletingItem.name}.`);
      setDeletingItem(null);
      setReloadNonce((n) => n + 1);
      onInventoryMutated();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to delete material.';
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search SKU or name..."
            className="w-full sm:w-64 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none"
          />
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-[#557a90]">{total} items</span>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="rounded-lg bg-[#0a3654] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0e4d73] transition-colors cursor-pointer"
            >
              + Add Material
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Mobile Card List */}
      <div className="grid gap-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
            Loading materials...
          </div>
        ) : materials.length === 0 ? (
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
            No materials found.
          </div>
        ) : (
          materials.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {item.photo_url ? (
                    <Image
                      src={item.photo_url}
                      alt={item.name}
                      width={40}
                      height={40}
                      unoptimized
                      className="h-10 w-10 rounded-lg border border-[#cbe2ee] object-cover shrink-0 bg-[#eef7fc]"
                    />
                  ) : (
                    <div className="h-10 w-10 rounded-lg border border-[#cbe2ee] bg-[#eef7fc] flex items-center justify-center font-mono text-[10px] font-semibold text-[#0a3654] shrink-0">
                      {item.code.slice(0, 4)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-[#082e49] truncate">{item.name}</p>
                    <p className="text-xs text-[#557a90]">
                      <span className="font-mono text-[#0f766e]">{item.code}</span> ·{' '}
                      {item.category}
                    </p>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    item.is_active
                      ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                      : 'bg-[#eef7fc] text-[#557a90]'
                  }`}
                >
                  {item.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-[#e1f0f8] pt-2.5 text-xs">
                <div className="space-x-2">
                  <span className="font-mono font-semibold text-[#082e49]">
                    {item.stock_summary.available_qty} {item.unit}
                  </span>
                  {item.stock_summary.is_low_stock && (
                    <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                      Low
                    </span>
                  )}
                </div>
                {canManage && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeletingItem(item);
                      }}
                      className="rounded-md border border-rose-200 px-2.5 py-1 font-medium text-rose-700"
                    >
                      Delete
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Compact Table (Zero Horizontal Scroll) */}
      <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
            <tr>
              <th className="w-[38%] px-4 py-3">Material</th>
              <th className="w-[18%] px-4 py-3">Category</th>
              <th className="w-[18%] px-4 py-3 text-right">Stock</th>
              <th className="w-[11%] px-4 py-3">Status</th>
              {canManage && <th className="w-[15%] px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e1f0f8]">
            {loading ? (
              <tr>
                <td
                  colSpan={canManage ? 5 : 4}
                  className="px-4 py-8 text-center text-[#557a90]"
                >
                  Loading material catalogue...
                </td>
              </tr>
            ) : materials.length === 0 ? (
              <tr>
                <td
                  colSpan={canManage ? 5 : 4}
                  className="px-4 py-8 text-center text-[#557a90]"
                >
                  No materials match your filter.
                </td>
              </tr>
            ) : (
              materials.map((item) => (
                <tr key={item.id} className="hover:bg-[#f4fafe]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {item.photo_url ? (
                        <Image
                          src={item.photo_url}
                          alt={item.name}
                          width={36}
                          height={36}
                          unoptimized
                          className="h-9 w-9 rounded-lg border border-[#cbe2ee] object-cover shrink-0 bg-[#eef7fc]"
                        />
                      ) : (
                        <div className="h-9 w-9 rounded-lg border border-[#cbe2ee] bg-[#eef7fc] flex items-center justify-center font-mono text-[10px] font-semibold text-[#0a3654] shrink-0">
                          {item.code.slice(0, 4)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-[#082e49] truncate">
                          {item.name}
                        </p>
                        <p className="text-xs text-[#557a90] truncate">
                          <span className="font-mono text-[#0f766e]">{item.code}</span>
                          {' · '}
                          {item.unit}
                          {item.weight_kg !== null ? ` · ${item.weight_kg}kg` : ''}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                    {item.category}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <p className="font-mono text-sm font-semibold text-[#082e49]">
                      {item.stock_summary.available_qty}
                      {item.stock_summary.is_low_stock && (
                        <span className="ml-1.5 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                          Low
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-[11px] text-[#557a90]">
                      {item.stock_summary.damaged_qty +
                        item.stock_summary.under_repair_qty}{' '}
                      dmg/rep
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        item.is_active
                          ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                          : 'bg-[#eef7fc] text-[#557a90]'
                      }`}
                    >
                      {item.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] hover:text-[#0f766e] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeletingItem(item);
                          }}
                          className="rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                {editing ? `Edit ${editing.code}` : 'New Material'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-sm text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Close
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Material Code / SKU
                  </label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    placeholder="e.g. FRM-H170"
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm uppercase text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-[#0a3654]">
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => setQuickAddCategory((v) => !v)}
                      className="text-[11px] font-medium text-[#0f766e] hover:underline cursor-pointer"
                    >
                      {quickAddCategory ? 'Cancel' : '+ New'}
                    </button>
                  </div>

                  {quickAddCategory ? (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        placeholder="Category name"
                        className="flex-1 min-w-0 rounded-lg border border-[#bcd8e7] px-2.5 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={creatingCategory || !newCategoryName.trim()}
                        onClick={handleQuickCreateCategory}
                        className="rounded-lg bg-[#14b8a6] px-2.5 py-2 text-xs font-semibold text-[#04282b] disabled:opacity-50 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <select
                      required
                      value={form.category_id}
                      onChange={(e) =>
                        setForm({ ...form, category_id: e.target.value })
                      }
                      className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                    >
                      <option value="" disabled>
                        Select category
                      </option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Material Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Unit
                  </label>
                  <input
                    type="text"
                    required
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="Set, Piece, Sheet"
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Weight (kg)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.weight_kg}
                    onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Low Stock Alert
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.low_stock_threshold}
                    onChange={(e) =>
                      setForm({ ...form, low_stock_threshold: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Lost Replacement
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.replacement_value}
                    onChange={(e) =>
                      setForm({ ...form, replacement_value: e.target.value })
                    }
                    placeholder="50000"
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Specifications
                </label>
                <textarea
                  rows={2}
                  value={form.specifications}
                  onChange={(e) => setForm({ ...form, specifications: e.target.value })}
                  placeholder="Dimensions, steel grade, load rating..."
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Photo (optional · JPG/PNG/WebP)
                </label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-xs text-[#3d637a]"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-[#082e49]">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
                />
                <span>Active in rental catalogue</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] hover:bg-[#eef7fc] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0e4d73] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Save Material' : 'Create Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingItem)}
        title={`Delete ${deletingItem?.name ?? 'material'}?`}
        description="This permanently removes the material from the catalogue. Materials with stock or purchase history must be deactivated instead."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
