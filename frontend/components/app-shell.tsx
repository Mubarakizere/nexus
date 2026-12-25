'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { SpotlightSearchModal } from '@/components/global-search';
import { NotificationBell } from '@/components/notification-bell';
import { useToast } from '@/components/toast-provider';

interface NavItem {
  label: string;
  href?: string;
  permission?: string;
  anyPermissions?: string[];
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Core',
    items: [{ label: 'Dashboard', href: '/dashboard' }],
  },
  {
    title: 'Operations',
    items: [
      {
        label: 'Inventory',
        href: '/inventory',
        anyPermissions: ['manage_catalogue', 'view_catalogue', 'manage_stock', 'view_stock', 'manage_invoices'],
      },
      {
        label: 'Suppliers',
        href: '/suppliers',
        anyPermissions: ['manage_catalogue', 'view_catalogue', 'manage_stock', 'view_stock'],
      },
      {
        label: 'Customers',
        href: '/customers',
        anyPermissions: ['manage_customers', 'manage_orders', 'view_orders', 'view_reports'],
      },
      {
        label: 'Rates & Dates',
        href: '/rates',
        anyPermissions: [
          'manage_catalogue',
          'view_catalogue',
          'manage_stock',
          'view_stock',
          'manage_orders',
          'view_orders',
        ],
      },
      {
        label: 'Orders',
        href: '/orders',
        anyPermissions: ['manage_orders', 'view_orders'],
      },
      {
        label: 'Dispatch',
        href: '/dispatch',
        anyPermissions: ['manage_dispatch', 'manage_orders', 'view_orders'],
      },
      {
        label: 'Returns',
        href: '/returns',
        anyPermissions: ['manage_returns', 'manage_orders', 'view_orders'],
      },
    ],
  },
  {
    title: 'Finance',
    items: [
      {
        label: 'Invoices',
        href: '/invoices',
        anyPermissions: ['manage_orders', 'manage_invoices'],
      },
      {
        label: 'Control',
        href: '/control',
        permission: 'view_management_control',
      },
      {
        label: 'Reports',
        href: '/reports',
        permission: 'view_reports',
      },
    ],
  },
  {
    title: 'Admin',
    items: [
      { label: 'Users', href: '/settings/users', permission: 'manage_users' },
      { label: 'Settings', href: '/settings/company' },
      { label: 'Audit Log', href: '/settings/audit-logs', permission: 'view_audit_logs' },
    ],
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function RoleBadge({ role, label }: { role: string; label?: string }) {
  const styles: Record<string, string> = {
    admin: 'bg-[#0a3654]/10 text-[#0a3654] border-[#0a3654]/25',
    manager: 'bg-sky-500/15 text-sky-900 border-sky-500/30',
    sales: 'bg-[#14b8a6]/15 text-[#0f766e] border-[#14b8a6]/35',
    store: 'bg-cyan-500/15 text-cyan-900 border-cyan-500/30',
    finance: 'bg-indigo-500/15 text-indigo-900 border-indigo-500/30',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${styles[role] ?? 'bg-[#e1f0f8] text-[#082e49] border-[#cbe2ee]'}`}
    >
      {label ?? role}
    </span>
  );
}

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, companySettings, isLoading, logout, hasPermission } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    const handleGlobalKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setAccountMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  if (isLoading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#eef7fc]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-[#0a3654] text-[#2dd4bf] flex items-center justify-center font-mono text-sm font-bold tracking-tight">
            NX
          </div>
          <p className="text-sm text-[#3d637a]">Loading NEXUS workspace...</p>
        </div>
      </div>
    );
  }

  const handleSignOut = async () => {
    setAccountMenuOpen(false);
    await logout();
    toast.info('Signed out.');
    router.replace('/login');
  };

  const renderSidebar = (scrollable: boolean) => (
    <div className="flex h-full flex-col bg-[#0a3654] text-[#d5eaf5] select-none">
      <div className="h-16 shrink-0 border-b border-white/15 px-4 flex items-center">
        <Link href="/dashboard" className="flex items-center gap-3 min-w-0">
          <div className="h-8 w-8 shrink-0 rounded-md bg-[#14b8a6] text-[#05292c] flex items-center justify-center font-mono text-xs font-bold">
            NX
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-white">
              NEXUS
            </p>
            <p className="text-[10px] font-mono uppercase tracking-wider text-[#9ec6dc]">
              Rental ERP
            </p>
          </div>
        </Link>
      </div>

      <nav
        className={`flex-1 px-3 py-2.5 space-y-2.5 ${
          scrollable ? 'overflow-y-auto' : 'overflow-hidden'
        }`}
      >
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (item.permission && !hasPermission(item.permission)) {
              return false;
            }
            if (
              item.anyPermissions &&
              !item.anyPermissions.some((perm) => hasPermission(perm))
            ) {
              return false;
            }
            return true;
          });

          if (visibleItems.length === 0) {
            return null;
          }

          return (
            <div key={group.title}>
              <p className="px-2.5 mb-1 text-[10px] font-mono uppercase tracking-wider text-[#7db0cb]">
                {group.title}
              </p>
              <ul className="space-y-0.5">
                {visibleItems.map((item) => {
                  if (!item.href) {
                    return (
                      <li key={item.label}>
                        <div className="flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] text-[#78a6c0] cursor-not-allowed">
                          <span className="truncate">{item.label}</span>
                          {item.badge && (
                            <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-mono text-[#9ec6dc]/75">
                              {item.badge}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  }

                  const active =
                    item.href === '/dashboard'
                      ? pathname === '/dashboard'
                      : pathname.startsWith(item.href);

                  return (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                          active
                            ? 'bg-[#14b8a6] text-[#04282b]'
                            : 'text-[#d5eaf5] hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {item.badge && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                              active
                                ? 'bg-[#04282b]/15 text-[#04282b]'
                                : 'bg-[#14b8a6]/20 text-[#2dd4bf]'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-white/15 px-4 py-3 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2 w-2 rounded-full bg-[#2dd4bf] shrink-0" />
          <span className="truncate text-[#e1f0f8] font-medium">{user.role_label}</span>
        </div>
        <span className="font-mono text-[11px] rounded bg-white/10 px-2 py-0.5 text-[#2dd4bf] shrink-0">
          {companySettings?.currency ?? 'RWF'}
        </span>
      </div>
    </div>
  );

  const initials = getInitials(user.name);

  return (
    <div className="min-h-screen flex bg-[#eef7fc] print:block print:bg-white">
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#cbe2ee] print:hidden">
        <div className="sticky top-0 h-screen overflow-hidden">
          {renderSidebar(false)}
        </div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-[#041c2c]/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-68 max-w-[85vw] h-full">
            {renderSidebar(true)}
          </div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 border-b border-[#cbe2ee] bg-white/95 backdrop-blur print:hidden">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 min-h-16 py-2.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden rounded-lg border border-[#cbe2ee] p-2 text-[#082e49] hover:bg-[#eef7fc] cursor-pointer"
              >
                <svg
                  viewBox="0 0 20 20"
                  fill="none"
                  className="h-4 w-4"
                  stroke="currentColor"
                  strokeWidth="1.75"
                >
                  <path d="M3 5h14M3 10h14M3 15h14" strokeLinecap="round" />
                </svg>
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base sm:text-lg font-semibold tracking-tight text-[#082e49]">
                  {title}
                </h1>
                {subtitle && (
                  <p className="hidden sm:block truncate text-xs text-[#557a90]">
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                title="Global search (Ctrl+K)"
                aria-label="Global search"
                className="inline-flex items-center gap-2 rounded-lg border border-[#cbe2ee] bg-[#eef7fc] px-2.5 py-1.5 text-xs font-medium text-[#3d637a] hover:border-[#0d9488] hover:text-[#082e49] transition-colors cursor-pointer"
              >
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  className="h-3.5 w-3.5 text-[#0d9488]"
                  stroke="currentColor"
                  strokeWidth="1.6"
                >
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="M10.5 10.5L14 14" strokeLinecap="round" />
                </svg>
                <span className="hidden sm:inline">Search</span>
                <kbd className="hidden md:inline-flex items-center rounded border border-[#bcd8e7] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#557a90]">
                  Ctrl K
                </kbd>
              </button>

              {companySettings && (
                <Link
                  href="/settings/company"
                  title="Company billing & document settings"
                  className="hidden xl:inline-flex items-center gap-2 rounded-lg border border-[#cbe2ee] bg-[#eef7fc] px-3 py-1.5 text-xs text-[#3d637a] hover:border-[#0d9488] transition-colors"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[#14b8a6]" />
                  <span className="font-mono font-semibold text-[#082e49]">
                    {companySettings.currency}
                  </span>
                  <span className="text-[#9ec6dc]">·</span>
                  <span>Tax {companySettings.tax_rate}%</span>
                  <span className="text-[#9ec6dc]">·</span>
                  <span className="font-mono text-[#3d637a]">
                    {companySettings.order_prefix}
                  </span>
                </Link>
              )}

              <Link
                href="/"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-[#cbe2ee] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3d637a] hover:border-[#0a3654] hover:text-[#082e49] transition-colors"
              >
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  className="h-3.5 w-3.5 text-[#0d9488]"
                  stroke="currentColor"
                  strokeWidth="1.4"
                >
                  <circle cx="8" cy="8" r="6" />
                  <path d="M2 8h12M8 2a8.5 8.5 0 010 12M8 2a8.5 8.5 0 000 12" />
                </svg>
                <span>Website</span>
              </Link>

              {actions}

              <NotificationBell />

              <div className="hidden sm:block h-5 w-px bg-[#cbe2ee]" />

              <div className="relative" ref={accountMenuRef}>
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((v) => !v)}
                  aria-expanded={accountMenuOpen}
                  className="flex items-center gap-2.5 rounded-lg border border-[#cbe2ee] bg-white px-2 py-1.5 hover:border-[#0a3654] transition-colors cursor-pointer"
                >
                  <span className="h-7 w-7 rounded-md bg-[#0a3654] text-[#2dd4bf] flex items-center justify-center font-mono text-[11px] font-bold">
                    {initials}
                  </span>
                  <div className="hidden md:block text-left leading-tight pr-0.5">
                    <p className="text-xs font-semibold text-[#082e49] max-w-[140px] truncate">
                      {user.name}
                    </p>
                    <p className="text-[11px] text-[#557a90]">{user.role_label}</p>
                  </div>
                  <svg
                    viewBox="0 0 16 16"
                    fill="none"
                    className="h-3.5 w-3.5 text-[#557a90]"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  >
                    <path
                      d="M4.5 6.5L8 10l3.5-3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>

                {accountMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 rounded-xl border border-[#cbe2ee] bg-white shadow-lg py-1.5 z-40">
                    <div className="px-3.5 py-2.5 border-b border-[#e1f0f8]">
                      <p className="text-xs font-semibold text-[#082e49] truncate">
                        {user.name}
                      </p>
                      <p className="text-[11px] text-[#557a90] truncate">{user.email}</p>
                    </div>
                    <div className="py-1">
                      <Link
                        href="/settings/company"
                        onClick={() => setAccountMenuOpen(false)}
                        className="block px-3.5 py-1.5 text-xs text-[#3d637a] hover:bg-[#eef7fc] hover:text-[#082e49]"
                      >
                        Company Settings
                      </Link>
                      {hasPermission('manage_users') && (
                        <Link
                          href="/settings/users"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block px-3.5 py-1.5 text-xs text-[#3d637a] hover:bg-[#eef7fc] hover:text-[#082e49]"
                        >
                          Users &amp; Roles
                        </Link>
                      )}
                      {hasPermission('view_audit_logs') && (
                        <Link
                          href="/settings/audit-logs"
                          onClick={() => setAccountMenuOpen(false)}
                          className="block px-3.5 py-1.5 text-xs text-[#3d637a] hover:bg-[#eef7fc] hover:text-[#082e49]"
                        >
                          Audit Trail
                        </Link>
                      )}
                      <Link
                        href="/"
                        onClick={() => setAccountMenuOpen(false)}
                        className="block sm:hidden px-3.5 py-1.5 text-xs text-[#3d637a] hover:bg-[#eef7fc]"
                      >
                        Public Website
                      </Link>
                    </div>
                    <div className="border-t border-[#e1f0f8] pt-1">
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full text-left px-3.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>

      {searchOpen && <SpotlightSearchModal onClose={() => setSearchOpen(false)} />}
    </div>
  );
}
