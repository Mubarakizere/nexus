'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  NotificationSummaryResponse,
  PaginatedResponse,
  SystemNotificationItem,
} from '@/lib/types';

function severityStyle(severity: string): string {
  if (severity === 'critical') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (severity === 'warning') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-[#eef7fc] text-[#0a3654] border-[#cbe2ee]';
}

export function NotificationBell() {
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const router = useRouter();

  const [open, setOpen] = useState(false);
  const [filterMode, setFilterMode] = useState<'unread' | 'all'>('unread');
  const [unreadCount, setUnreadCount] = useState(0);
  const [criticalCount, setCriticalCount] = useState(0);
  const [items, setItems] = useState<SystemNotificationItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const panelRef = useRef<HTMLDivElement>(null);

  const canScan = hasPermission('view_management_control');

  const fetchSummary = useCallback(async () => {
    if (!user) return;
    try {
      const res = await apiRequest<NotificationSummaryResponse>('/notifications/summary');
      setUnreadCount(res.unread_count);
      setCriticalCount(res.critical_count);
      if (!open) {
        setItems(res.items);
      }
    } catch {
      // Silent background refresh
    }
  }, [open, user]);

  const fetchInbox = useCallback(
    async (mode: 'unread' | 'all') => {
      if (!user) return;
      setLoading(true);
      try {
        const params = new URLSearchParams({ per_page: '15' });
        if (mode === 'unread') params.set('unread_only', '1');
        const res = await apiRequest<
          PaginatedResponse<SystemNotificationItem> & { unread_count: number }
        >(`/notifications?${params.toString()}`);
        setItems(res.data);
        setUnreadCount(res.unread_count);
      } catch {
        // Ignore silent errors
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      void fetchSummary();
    }, 50);
    const interval = window.setInterval(() => {
      void fetchSummary();
    }, 45000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [fetchSummary, user]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void fetchInbox(filterMode);
    }
  };

  const handleSwitchMode = (mode: 'unread' | 'all') => {
    setFilterMode(mode);
    void fetchInbox(mode);
  };

  const handleClickNotification = async (item: SystemNotificationItem) => {
    if (!item.is_read) {
      try {
        const res = await apiRequest<{
          notification: SystemNotificationItem;
          unread_count: number;
        }>(`/notifications/${item.id}/read`, { method: 'PATCH' });
        setUnreadCount(res.unread_count);
        setItems((prev) =>
          filterMode === 'unread'
            ? prev.filter((n) => n.id !== item.id)
            : prev.map((n) => (n.id === item.id ? res.notification : n))
        );
      } catch {
        // Continue navigation even if mark read fails
      }
    }
    setOpen(false);
    if (item.action_href) {
      router.push(item.action_href);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      const res = await apiRequest<{ message: string; unread_count: number }>(
        '/notifications/mark-all-read',
        { method: 'POST' }
      );
      setUnreadCount(res.unread_count);
      setCriticalCount(0);
      toast.success(res.message);
      await fetchInbox(filterMode);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to mark alerts read.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleRunScan = async () => {
    setScanning(true);
    try {
      const res = await apiRequest<{ message: string; unread_count: number }>(
        '/notifications/scan',
        { method: 'POST' }
      );
      setUnreadCount(res.unread_count);
      toast.success(res.message);
      await fetchInbox(filterMode);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Alert scan failed.');
    } finally {
      setScanning(false);
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Operational notifications"
        aria-expanded={open}
        className="relative inline-flex items-center justify-center rounded-lg border border-[#cbe2ee] bg-white p-2 text-[#0a3654] hover:border-[#0d9488] transition-colors cursor-pointer"
      >
        <svg
          viewBox="0 0 20 20"
          fill="none"
          className="h-4 w-4"
          stroke="currentColor"
          strokeWidth="1.65"
        >
          <path
            d="M15 7a5 5 0 10-10 0c0 4.5-2 6-2 6h14s-2-1.5-2-6z"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 16a1.5 1.5 0 003 0"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] rounded-full px-1 flex items-center justify-center font-mono text-[10px] font-bold text-white shadow ${
              criticalCount > 0 ? 'bg-rose-600' : 'bg-[#0d9488]'
            }`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed sm:absolute right-2 sm:right-0 left-2 sm:left-auto top-16 sm:top-auto sm:mt-2 w-auto sm:w-[390px] rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl z-50 overflow-hidden flex flex-col max-h-[78vh]">
          <div className="border-b border-[#e1f0f8] bg-[#f4fafe] px-4 py-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#082e49]">
                Operational Alerts ({unreadCount} unread)
              </h3>
              <p className="text-[11px] text-[#557a90]">
                Returns, supplier deadlines, due invoices &amp; stock exceptions
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {canScan && (
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void handleRunScan()}
                  title="Scan for new operational alerts"
                  className="rounded-md border border-[#bcd8e7] bg-white px-2 py-1 text-[11px] font-semibold text-[#0a3654] hover:border-[#0d9488] disabled:opacity-50 cursor-pointer"
                >
                  {scanning ? 'Scanning...' : 'Refresh'}
                </button>
              )}
            </div>
          </div>

          <div className="border-b border-[#e1f0f8] px-4 py-2 flex items-center justify-between gap-2 bg-white text-xs">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => handleSwitchMode('unread')}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  filterMode === 'unread'
                    ? 'bg-[#0a3654] text-white'
                    : 'text-[#3d637a] hover:bg-[#eef7fc]'
                }`}
              >
                Unread ({unreadCount})
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('all')}
                className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-[#0a3654] text-white'
                    : 'text-[#3d637a] hover:bg-[#eef7fc]'
                }`}
              >
                All Alerts
              </button>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                disabled={markingAll}
                onClick={() => void handleMarkAllRead()}
                className="text-[11px] font-semibold text-[#0f766e] hover:underline disabled:opacity-50 cursor-pointer"
              >
                {markingAll ? 'Clearing...' : 'Mark all read'}
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#e1f0f8]">
            {loading ? (
              <p className="px-4 py-8 text-center text-xs text-[#557a90]">
                Loading notifications...
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-xs text-[#557a90]">
                {filterMode === 'unread'
                  ? 'All caught up! No unread operational alerts.'
                  : 'No notifications recorded yet.'}
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleClickNotification(item)}
                  className={`w-full text-left px-4 py-3 hover:bg-[#f4fafe] transition-colors cursor-pointer space-y-1 ${
                    item.is_read ? 'opacity-70' : 'bg-[#f8fcff]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${severityStyle(
                        item.severity
                      )}`}
                    >
                      {item.severity_label} · {item.category_label}
                    </span>
                    {!item.is_read && (
                      <span className="h-2 w-2 rounded-full bg-[#14b8a6]" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#082e49]">{item.title}</p>
                  <p className="text-[11px] text-[#3d637a] leading-snug">{item.message}</p>
                </button>
              ))
            )}
          </div>

          {canScan && (
            <div className="border-t border-[#e1f0f8] bg-[#f4fafe] px-4 py-2.5 flex justify-between items-center">
              <span className="text-[11px] text-[#557a90]">Manager Operations Desk</span>
              <Link
                href="/control"
                onClick={() => setOpen(false)}
                className="text-xs font-semibold text-[#0f766e] hover:underline"
              >
                Open Control Center →
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
