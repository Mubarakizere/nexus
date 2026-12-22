'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AppShell, RoleBadge } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { ConfirmDeleteModal } from '@/components/confirm-delete-modal';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  PaginatedResponse,
  UserProfile,
  UserRoleValue,
} from '@/lib/types';

interface UserFormState {
  name: string;
  email: string;
  phone: string;
  role: UserRoleValue;
  password: string;
  is_active: boolean;
}

const EMPTY_FORM: UserFormState = {
  name: '',
  email: '',
  phone: '',
  role: 'sales',
  password: '',
  is_active: true,
};

export default function UsersManagementPage() {
  const { user, roles, hasPermission } = useAuth();
  const toast = useToast();
  const canManage = hasPermission('manage_users');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [form, setForm] = useState<UserFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${roleFilter}|${reloadNonce}`;
  const loading = Boolean(user && canManage && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canManage) {
      return;
    }

    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '12' });
    if (search.trim()) params.set('search', search.trim());
    if (roleFilter) params.set('role', roleFilter);

    apiRequest<PaginatedResponse<UserProfile>>(`/users?${params.toString()}`)
      .then((response) => {
        if (cancelled) return;
        setUsers(response.data);
        setTotal(response.meta.total);
        setLastPage(response.meta.last_page);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Failed to load staff accounts.',
        );
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canManage, page, search, roleFilter, requestKey]);

  const openCreateModal = () => {
    setEditingUser(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (target: UserProfile) => {
    setEditingUser(target);
    setForm({
      name: target.name,
      email: target.email,
      phone: target.phone ?? '',
      role: target.role,
      password: '',
      is_active: target.is_active,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      if (editingUser) {
        const payload: Record<string, unknown> = {
          name: form.name,
          email: form.email,
          phone: form.phone || null,
          role: form.role,
          is_active: form.is_active,
        };
        if (form.password.trim()) {
          payload.password = form.password;
        }
        await apiRequest(`/users/${editingUser.id}`, {
          method: 'PUT',
          body: payload,
        });
      } else {
        await apiRequest('/users', {
          method: 'POST',
          body: {
            name: form.name,
            email: form.email,
            phone: form.phone || null,
            role: form.role,
            password: form.password,
            is_active: form.is_active,
          },
        });
      }

      setModalOpen(false);
      setReloadNonce((n) => n + 1);
      toast.success(
        editingUser ? `Updated ${form.name}.` : `Created user ${form.name}.`,
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to save staff account.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await apiRequest(`/users/${deletingUser.id}`, { method: 'DELETE' });
      toast.success(`Deleted ${deletingUser.name}.`);
      setDeletingUser(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to delete user.';
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const selectedRoleDetails = roles.find((r) => r.value === form.role);

  return (
    <AppShell
      title="Users & Roles"
      subtitle="Manage NEXUS staff accounts, assigned operational roles, and active status."
      actions={
        canManage ? (
          <button
            type="button"
            onClick={openCreateModal}
            className="rounded-lg bg-[#14b8a6] px-3.5 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] transition-colors cursor-pointer"
          >
            + Add Staff User
          </button>
        ) : undefined
      }
    >
      {!canManage ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Only users with the <strong>Administrator</strong> role can manage staff
          accounts and permissions.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, email, or phone..."
                className="w-full sm:w-72 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none"
              />
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              >
                <option value="">All roles</option>
                {roles.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs font-mono text-[#557a90]">{total} staff accounts</p>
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
                Loading staff accounts...
              </div>
            ) : users.length === 0 ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                No matching staff accounts found.
              </div>
            ) : (
              users.map((staff) => (
                <div
                  key={staff.id}
                  className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#082e49] truncate">
                        {staff.name}
                      </p>
                      <p className="text-xs text-[#557a90] truncate">{staff.email}</p>
                    </div>
                    <RoleBadge role={staff.role} label={staff.role_label} />
                  </div>
                  <div className="flex items-center justify-between border-t border-[#e1f0f8] pt-2.5 text-xs">
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        staff.is_active
                          ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                          : 'bg-rose-500/15 text-rose-800'
                      }`}
                    >
                      {staff.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(staff)}
                        className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                      >
                        Edit
                      </button>
                      {user && staff.id !== user.id && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeletingUser(staff);
                          }}
                          className="rounded-md border border-rose-200 px-2.5 py-1 font-medium text-rose-700"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Compact Table */}
          <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                <tr>
                  <th className="w-[32%] px-4 py-3">Staff Member</th>
                  <th className="w-[18%] px-4 py-3">Role</th>
                  <th className="w-[20%] px-4 py-3">Phone</th>
                  <th className="w-[12%] px-4 py-3">Status</th>
                  <th className="w-[18%] px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1f0f8]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#557a90]">
                      Loading staff accounts...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#557a90]">
                      No matching staff accounts found.
                    </td>
                  </tr>
                ) : (
                  users.map((staff) => (
                    <tr key={staff.id} className="hover:bg-[#f4fafe]">
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#082e49] truncate">
                          {staff.name}
                        </p>
                        <p className="text-xs text-[#557a90] truncate">{staff.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <RoleBadge role={staff.role} label={staff.role_label} />
                      </td>
                      <td className="px-4 py-3 text-[#3d637a] font-mono text-xs truncate">
                        {staff.phone || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                            staff.is_active
                              ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                              : 'bg-rose-500/15 text-rose-800'
                          }`}
                        >
                          {staff.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(staff)}
                            className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] hover:text-[#0f766e] cursor-pointer"
                          >
                            Edit
                          </button>
                          {user && staff.id !== user.id && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingUser(staff);
                              }}
                              className="rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />

          <section className="rounded-xl border border-[#cbe2ee] bg-white p-6">
            <h2 className="text-base font-semibold text-[#082e49] mb-4">
              NEXUS Role Permissions Reference
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {roles.map((role) => (
                <div
                  key={role.value}
                  className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] p-4 space-y-2"
                >
                  <RoleBadge role={role.value} label={role.label} />
                  <p className="text-xs text-[#3d637a] leading-relaxed">
                    {role.description}
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {role.permissions.map((perm) => (
                      <span
                        key={perm}
                        className="rounded bg-white border border-[#cbe2ee] px-1.5 py-0.5 font-mono text-[10px] text-[#3d637a]"
                      >
                        {perm}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                {editingUser ? `Edit ${editingUser.name}` : 'Create Staff Account'}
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
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Role
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) =>
                      setForm({ ...form, role: e.target.value as UserRoleValue })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  >
                    {roles.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    {editingUser ? 'New Password (optional)' : 'Password (min 8 chars)'}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={editingUser ? 'Leave blank to keep current' : ''}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </div>
              </div>

              {selectedRoleDetails && (
                <div className="rounded-lg bg-[#f4fafe] border border-[#cbe2ee] p-3 text-xs text-[#3d637a]">
                  <p className="font-medium text-[#082e49]">{selectedRoleDetails.label}</p>
                  <p className="mt-0.5">{selectedRoleDetails.description}</p>
                </div>
              )}

              <label className="flex items-center gap-2 text-sm text-[#082e49]">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
                />
                <span>Account active (allows sign-in and API access)</span>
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
                  {saving ? 'Saving...' : editingUser ? 'Save Changes' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingUser)}
        title={`Delete ${deletingUser?.name ?? 'user'}?`}
        description="This permanently removes the staff account. Users with purchase history must be deactivated instead."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeletingUser(null)}
        onConfirm={handleConfirmDelete}
      />
    </AppShell>
  );
}
