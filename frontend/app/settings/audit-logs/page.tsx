'use client';

import { Fragment, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { apiRequest } from '@/lib/api';
import type { AuditLogEntry, PaginatedResponse } from '@/lib/types';

export default function AuditLogsPage() {
  const { user, hasPermission } = useAuth();
  const canView = hasPermission('view_audit_logs');

  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${actionFilter.trim()}`;
  const loading = Boolean(user && canView && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canView) {
      return;
    }

    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '20' });
    if (search.trim()) params.set('search', search.trim());
    if (actionFilter.trim()) params.set('action', actionFilter.trim());

    apiRequest<PaginatedResponse<AuditLogEntry>>(`/audit-logs?${params.toString()}`)
      .then((response) => {
        if (cancelled) return;
        setLogs(response.data);
        setTotal(response.meta.total);
        setLastPage(response.meta.last_page);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load audit logs.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canView, page, search, actionFilter, requestKey]);

  return (
    <AppShell
      title="Audit Trail"
      subtitle="Immutable history of authentication, staff changes, and system configuration updates."
    >
      {!canView ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Audit logs are restricted to <strong>Administrator</strong> and{' '}
          <strong>Manager</strong> roles.
        </div>
      ) : (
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
                placeholder="Search summary or entity..."
                className="w-full sm:w-72 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none"
              />
              <select
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              >
                <option value="">All actions</option>
                <option value="auth.">Authentication (auth.*)</option>
                <option value="user.">Staff Management (user.*)</option>
                <option value="company_settings.">Company Settings</option>
              </select>
            </div>
            <p className="text-xs font-mono text-[#557a90]">{total} events</p>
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
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Summary</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3 text-right">Changes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1f0f8]">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#557a90]">
                        Loading audit events...
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-[#557a90]">
                        No audit entries matched your filter.
                      </td>
                    </tr>
                  ) : (
                    logs.map((entry) => {
                      const hasDiff = Boolean(entry.old_values || entry.new_values);
                      const isExpanded = expandedId === entry.id;

                      return (
                        <Fragment key={entry.id}>
                          <tr className="hover:bg-[#f4fafe]">
                            <td className="px-4 py-3 font-mono text-xs text-[#557a90] whitespace-nowrap">
                              {new Date(entry.created_at).toLocaleString()}
                            </td>
                            <td className="px-4 py-3">
                              <span className="rounded bg-[#14b8a6]/12 border border-[#14b8a6]/30 px-2 py-0.5 font-mono text-xs text-[#0f766e]">
                                {entry.action}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-[#082e49]">
                              {entry.summary}
                              {entry.auditable_type && (
                                <span className="ml-2 font-mono text-xs text-[#557a90]">
                                  ({entry.auditable_type} #{entry.auditable_id})
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#3d637a]">
                              {entry.actor ? (
                                <div>
                                  <p className="font-medium text-[#082e49]">
                                    {entry.actor.name}
                                  </p>
                                  <p className="text-[#557a90]">{entry.actor.role_label}</p>
                                </div>
                              ) : (
                                'System'
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {hasDiff ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedId(isExpanded ? null : entry.id)
                                  }
                                  className="rounded border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  {isExpanded ? 'Hide diff' : 'View diff'}
                                </button>
                              ) : (
                                <span className="text-xs text-[#7da1b6]">—</span>
                              )}
                            </td>
                          </tr>
                          {isExpanded && hasDiff && (
                            <tr className="bg-[#f4fafe]">
                              <td colSpan={5} className="px-4 py-4">
                                <div className="grid sm:grid-cols-2 gap-4 text-xs font-mono">
                                  <div className="rounded-lg border border-[#cbe2ee] bg-white p-3">
                                    <p className="mb-1.5 font-semibold text-[#557a90] uppercase">
                                      Previous Values
                                    </p>
                                    <pre className="overflow-x-auto text-[#3d637a]">
                                      {JSON.stringify(entry.old_values ?? {}, null, 2)}
                                    </pre>
                                  </div>
                                  <div className="rounded-lg border border-[#cbe2ee] bg-white p-3">
                                    <p className="mb-1.5 font-semibold text-[#0f766e] uppercase">
                                      New Values
                                    </p>
                                    <pre className="overflow-x-auto text-[#082e49]">
                                      {JSON.stringify(entry.new_values ?? {}, null, 2)}
                                    </pre>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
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
        </div>
      )}
    </AppShell>
  );
}
