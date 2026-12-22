'use client';

import Image from 'next/image';
import { FormEvent, useEffect, useState } from 'react';
import { ConfirmDeleteModal } from '@/components/confirm-delete-modal';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { MaterialItem, PaginationMeta } from '@/lib/types';

interface MaterialFormState {
  code: string;
  name: string;
  category: string;
  unit: string;
  weight_kg: string;
  low_stock_threshold: string;
  specifications: string;
  is_active: boolean;
}

const EMPTY_FORM: MaterialFormState = {
  code: '',
  name: '',
  category: 'Scaffolding',
  unit: 'Piece',
  weight_kg: '',
  low_stock_threshold: '10',
  specifications: '',
  is_active: true,
};

interface MaterialsResponse {
  data: MaterialItem[];
  categories: string[];
  meta: PaginationMeta;
}

export function CatalogueTab({
  canManage,
  onInventoryMutated,
}: {
  canManage: boolean;
  onInventoryMutated: () => void;
}) {
  const toast = useToast();
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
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
  const [deletingItem, setDeletingItem] = useState<MaterialItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${categoryFilter}|${reloadNonce}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '20' });
    if (search.trim()) params.set('search', search.trim());
    if (categoryFilter) params.set('category', categoryFilter);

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
    setForm(EMPTY_FORM);
    setPhotoFile(null);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (item: MaterialItem) => {
    setEditing(item);
    setForm({
      code: item.code,
      name: item.name,
      category: item.category,
      unit: item.unit,
      weight_kg: item.weight_kg !== null ? String(item.weight_kg) : '',
      low_stock_threshold: String(item.low_stock_threshold),
      specifications: item.specifications ?? '',
      is_active: item.is_active,
    });
    setPhotoFile(null);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      let savedId = editing?.id;

      if (editing) {
        await apiRequest(`/materials/${editing.id}`, {
          method: 'PUT',
          body: {
            code: form.code,
            name: form.name,
            category: form.category,
            unit: form.unit,
            weight_kg: form.weight_kg.trim() ? Number(form.weight_kg) : null,
            low_stock_threshold: Number(form.low_stock_threshold || 0),
            specifications: form.specifications || null,
            is_active: form.is_active,
          },
        });
      } else {
        const res = await apiRequest<{ material: MaterialItem }>('/materials', {
          method: 'POST',
          body: {
            code: form.code,
            name: form.name,
            category: form.category,
            unit: form.unit,
            weight_kg: form.weight_kg.trim() ? Number(form.weight_kg) : null,
            low_stock_threshold: Number(form.low_stock_threshold || 0),
            specifications: form.specifications || null,
            is_active: form.is_active,
          },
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
      toast.success(
        editing
          ? `Updated ${form.name}.`
          : `Created ${form.name}.`,
      );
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
            placeholder="Search SKU, name, or specs..."
            className="w-full sm:w-72 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none"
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
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-[#557a90]">{total} materials</span>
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

      <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
              <tr>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Unit / Weight</th>
                <th className="px-4 py-3 text-right">Available</th>
                <th className="px-4 py-3 text-right">Damaged / Repair</th>
                <th className="px-4 py-3">Status</th>
                {canManage && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e1f0f8]">
              {loading ? (
                <tr>
                  <td
                    colSpan={canManage ? 7 : 6}
                    className="px-4 py-8 text-center text-[#557a90]"
                  >
                    Loading material catalogue...
                  </td>
                </tr>
              ) : materials.length === 0 ? (
                <tr>
                  <td
                    colSpan={canManage ? 7 : 6}
                    className="px-4 py-8 text-center text-[#557a90]"
                  >
                    No materials match your filter.
                  </td>
                </tr>
              ) : (
                materials.map((item) => (
                  <tr key={item.id} className="hover:bg-[#f4fafe]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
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
                          <p className="font-medium text-[#082e49]">{item.name}</p>
                          <p className="text-xs text-[#557a90] truncate max-w-xs">
                            <span className="font-mono text-[#0f766e]">{item.code}</span>
                            {item.specifications ? ` · ${item.specifications}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#3d637a]">{item.category}</td>
                    <td className="px-4 py-3 font-mono text-xs text-[#3d637a]">
                      {item.unit}
                      {item.weight_kg !== null ? ` · ${item.weight_kg} kg` : ''}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <span className="font-mono font-semibold text-[#082e49]">
                        {item.stock_summary.available_qty}
                      </span>
                      {item.stock_summary.is_low_stock && (
                        <span className="ml-2 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                          Low
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-[#557a90]">
                      {item.stock_summary.damaged_qty +
                        item.stock_summary.under_repair_qty}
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
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] hover:text-[#0f766e] cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeletingItem(item);
                            }}
                            className="rounded-md border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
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

        {lastPage > 1 && (
          <div className="border-t border-[#e1f0f8] px-4 py-3 flex items-center justify-between text-xs text-[#3d637a]">
            <span>
              Page {page} of {lastPage}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded border border-[#bcd8e7] px-2.5 py-1 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= lastPage}
                onClick={() => setPage((p) => p + 1)}
                className="rounded border border-[#bcd8e7] px-2.5 py-1 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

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
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    required
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    placeholder="Scaffolding, Props & Shoring..."
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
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

              <div className="grid sm:grid-cols-3 gap-4">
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
