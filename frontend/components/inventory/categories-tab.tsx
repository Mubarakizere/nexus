'use client';

import { FormEvent, useEffect, useState } from 'react';
import { ConfirmDeleteModal } from '@/components/confirm-delete-modal';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { MaterialCategoryItem, PaginatedResponse } from '@/lib/types';

export function CategoriesTab({
  canManage,
  onCategoriesMutated,
}: {
  canManage: boolean;
  onCategoriesMutated: () => void;
}) {
  const toast = useToast();
  const [categories, setCategories] = useState<MaterialCategoryItem[]>([]);
  const [search, setSearch] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MaterialCategoryItem | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deletingItem, setDeletingItem] = useState<MaterialCategoryItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const requestKey = `${search.trim()}|${reloadNonce}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ per_page: '100' });
    if (search.trim()) params.set('search', search.trim());

    apiRequest<PaginatedResponse<MaterialCategoryItem>>(
      `/material-categories?${params.toString()}`,
    )
      .then((res) => {
        if (cancelled) return;
        setCategories(res.data);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load categories.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [search, requestKey]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setIsActive(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (cat: MaterialCategoryItem) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description ?? '');
    setIsActive(cat.is_active);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      if (editing) {
        await apiRequest(`/material-categories/${editing.id}`, {
          method: 'PUT',
          body: {
            name,
            description: description.trim() || null,
            is_active: isActive,
          },
        });
      } else {
        await apiRequest('/material-categories', {
          method: 'POST',
          body: {
            name,
            description: description.trim() || null,
            is_active: isActive,
          },
        });
      }

      setModalOpen(false);
      setReloadNonce((n) => n + 1);
      onCategoriesMutated();
      toast.success(editing ? `Updated ${name}.` : `Created category ${name}.`);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to save category.';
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
      await apiRequest(`/material-categories/${deletingItem.id}`, {
        method: 'DELETE',
      });
      toast.success(`Deleted ${deletingItem.name}.`);
      setDeletingItem(null);
      setReloadNonce((n) => n + 1);
      onCategoriesMutated();
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to delete category.';
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search categories..."
          className="w-full sm:w-64 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none"
        />

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-[#557a90]">
            {categories.length} categories
          </span>
          {canManage && (
            <button
              type="button"
              onClick={openCreate}
              className="rounded-lg bg-[#0a3654] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0e4d73] transition-colors cursor-pointer"
            >
              + Add Category
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Mobile Cards */}
      <div className="grid gap-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
            Loading categories...
          </div>
        ) : categories.length === 0 ? (
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
            No categories found.
          </div>
        ) : (
          categories.map((cat) => (
            <div
              key={cat.id}
              className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#082e49]">{cat.name}</p>
                  {cat.description && (
                    <p className="mt-0.5 text-xs text-[#557a90]">{cat.description}</p>
                  )}
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                    cat.is_active
                      ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                      : 'bg-[#eef7fc] text-[#557a90]'
                  }`}
                >
                  {cat.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-[#e1f0f8] pt-2.5 text-xs">
                <span className="font-mono text-[#557a90]">
                  {cat.materials_count ?? 0} materials
                </span>
                {canManage && (
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(cat)}
                      className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeletingItem(cat);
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

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
            <tr>
              <th className="w-1/4 px-4 py-3">Category</th>
              <th className="w-2/5 px-4 py-3">Description</th>
              <th className="w-24 px-4 py-3 text-right">Items</th>
              <th className="w-24 px-4 py-3">Status</th>
              {canManage && <th className="w-36 px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e1f0f8]">
            {loading ? (
              <tr>
                <td
                  colSpan={canManage ? 5 : 4}
                  className="px-4 py-8 text-center text-[#557a90]"
                >
                  Loading categories...
                </td>
              </tr>
            ) : categories.length === 0 ? (
              <tr>
                <td
                  colSpan={canManage ? 5 : 4}
                  className="px-4 py-8 text-center text-[#557a90]"
                >
                  No categories found.
                </td>
              </tr>
            ) : (
              categories.map((cat) => (
                <tr key={cat.id} className="hover:bg-[#f4fafe]">
                  <td className="px-4 py-3 font-medium text-[#082e49] truncate">
                    {cat.name}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                    {cat.description ?? '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-[#082e49]">
                    {cat.materials_count ?? 0}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        cat.is_active
                          ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                          : 'bg-[#eef7fc] text-[#557a90]'
                      }`}
                    >
                      {cat.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(cat)}
                          className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeletingItem(cat);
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                {editing ? `Edit ${editing.name}` : 'New Category'}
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
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Category Name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Scaffolding"
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short note on included materials..."
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-[#082e49]">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
                />
                <span>Active category</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0e4d73] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingItem)}
        title={`Delete ${deletingItem?.name ?? 'category'}?`}
        description="Categories assigned to existing materials cannot be deleted."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
