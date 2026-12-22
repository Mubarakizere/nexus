'use client';

import { Fragment, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { PaginationBar } from '@/components/pagination-bar';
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

          {/* Mobile Cards */}
          <div className="grid gap-3 md:hidden">
            {loading ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                Loading audit events...
              </div>
            ) : logs.length === 0 ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                No audit entries matched your filter.
              </div>
            ) : (
              logs.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-[#14b8a6]/12 border border-[#14b8a6]/30 px-2 py-0.5 font-mono text-[11px] text-[#0f766e]">
                      {entry.action}
                    </span>
                    <time className="font-mono text-[11px] text-[#557a90]">
                      {new Date(entry.created_at).toLocaleDateString()}
                    </time>
                  </div>
                  <p className="text-sm font-medium text-[#082e49]">{entry.summary}</p>
                  {entry.actor && (
                    <p className="text-xs text-[#557a90]">
                      {entry.actor.name} · {entry.actor.role_label}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Desktop Compact Table */}
          <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                <tr>
                  <th className="w-[15%] px-4 py-3">Date</th>
                  <th className="w-[21%] px-4 py-3">Action</th>
                  <th className="w-[34%] px-4 py-3">Summary</th>
                  <th className="w-[18%] px-4 py-3">Actor</th>
                  <th className="w-[12%] px-4 py-3 text-right">Changes</th>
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
                          <td className="px-4 py-3 font-mono text-xs text-[#557a90] truncate">
                            {new Date(entry.created_at).toLocaleDateString()}
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-block max-w-full truncate rounded bg-[#14b8a6]/12 border border-[#14b8a6]/30 px-2 py-0.5 font-mono text-xs text-[#0f766e]">
                              {entry.action}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-[#082e49] truncate">
                            {entry.summary}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                            {entry.actor ? entry.actor.name : 'System'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            {hasDiff ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedId(isExpanded ? null : entry.id)
                                }
                                className="rounded border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                              >
                                {isExpanded ? 'Hide' : 'Diff'}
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

          <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />
        </div>
      )}
    </AppShell>
  );
}
