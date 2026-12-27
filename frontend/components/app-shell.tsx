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

function NavIcon({ label, active }: { label: string; active?: boolean }) {
  const cls = `h-4 w-4 shrink-0 transition-colors ${
    active ? 'text-[#2dd4bf]' : 'text-[#8ec2dc] group-hover:text-white'
  }`;

  switch (label) {
    case 'Dashboard':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <rect x="3" y="3" width="6" height="6" rx="1.2" />
          <rect x="11" y="3" width="6" height="6" rx="1.2" />
          <rect x="3" y="11" width="6" height="6" rx="1.2" />
          <rect x="11" y="11" width="6" height="6" rx="1.2" />
        </svg>
      );
    case 'Inventory':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M10 2.5L17 6.2v7.6L10 17.5l-7-3.7V6.2L10 2.5z" strokeLinejoin="round" />
          <path d="M3 6.2l7 3.8 7-3.8M10 10v7.5" strokeLinejoin="round" />
        </svg>
      );
    case 'Suppliers':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M3 16.5V5.5l5-2v13M8 8.5l9 2.5v5.5M2 16.5h16" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M5 7.5h1M5 10.5h1M11 12.5h1M14 13v.01" strokeLinecap="round" />
        </svg>
      );
    case 'Customers':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <circle cx="7.5" cy="7" r="2.7" />
          <path d="M2.8 16.2c.6-2.5 2.4-3.7 4.7-3.7s4.1 1.2 4.7 3.7" strokeLinecap="round" />
          <circle cx="14" cy="8" r="2" />
          <path d="M14.5 12.6c1.5.3 2.7 1.3 3.2 3.4" strokeLinecap="round" />
        </svg>
      );
    case 'Rates & Dates':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <rect x="3" y="4" width="14" height="13" rx="1.6" />
          <path d="M3 8.5h14M6.5 2.5v3M13.5 2.5v3" strokeLinecap="round" />
          <path d="M7 12h2M11 12h2M7 14.5h3" strokeLinecap="round" />
        </svg>
      );
    case 'Orders':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M5 3.5h10a1.5 1.5 0 011.5 1.5v11a1.5 1.5 0 01-1.5 1.5H5A1.5 1.5 0 013.5 16V5A1.5 1.5 0 015 3.5z" />
          <path d="M6.8 7.5h6.4M6.8 10.5h6.4M6.8 13.5h4" strokeLinecap="round" />
        </svg>
      );
    case 'Dispatch':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M2.5 5.5h9v8.5h-9zM11.5 8h3.6l2.4 2.8v3.2h-6V8z" strokeLinejoin="round" />
          <circle cx="5.8" cy="14.8" r="1.6" />
          <circle cx="14.5" cy="14.8" r="1.6" />
        </svg>
      );
    case 'Returns':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M4.5 8.5H12a4 4 0 110 8H7.5" strokeLinecap="round" />
          <path d="M7.5 5.5L4.2 8.5l3.3 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'Invoices':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M5 2.8h10v14.4l-2-1.3-1.8 1.3-1.2-1.3-1.8 1.3-1.2-1.3-2 1.3V2.8z" strokeLinejoin="round" />
          <path d="M7.5 7h5M7.5 10h5M7.5 13h3" strokeLinecap="round" />
        </svg>
      );
    case 'Control':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M4 5h12M4 10h12M4 15h12" strokeLinecap="round" />
          <circle cx="7.5" cy="5" r="1.6" fill="#0a3654" />
          <circle cx="13" cy="10" r="1.6" fill="#0a3654" />
          <circle cx="9" cy="15" r="1.6" fill="#0a3654" />
        </svg>
      );
    case 'Reports':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M3.5 16.5h13" strokeLinecap="round" />
          <path d="M6 16.5V11M10 16.5V6.5M14 16.5V8.5" strokeLinecap="round" strokeWidth="2.2" />
        </svg>
      );
    case 'Users':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <circle cx="10" cy="6.5" r="3" />
          <path d="M4.2 16.5c.8-2.8 3-4.2 5.8-4.2s5 1.4 5.8 4.2" strokeLinecap="round" />
        </svg>
      );
    case 'Settings':
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <circle cx="10" cy="10" r="2.5" />
          <path
            d="M10 3.2v1.6M10 15.2v1.6M4.9 4.9l1.1 1.1M14 14l1.1 1.1M3.2 10h1.6M15.2 10h1.6M4.9 15.1L6 14M14 6l1.1-1.1"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 20 20" fill="none" className={cls} stroke="currentColor" strokeWidth="1.6">
          <path d="M4 5.5h12M4 10h12M4 14.5h8" strokeLinecap="round" />
          <circle cx="15" cy="14.5" r="1.5" />
        </svg>
      );
  }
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
    ],
  },
  {
    title: 'Catalogue',
    items: [
      {
        label: 'Inventory',
        href: '/inventory',
        anyPermissions: ['manage_catalogue', 'view_catalogue', 'manage_stock', 'view_stock', 'manage_invoices'],
      },
      {
        label: 'Customers',
        href: '/customers',
        anyPermissions: ['manage_customers', 'manage_orders', 'view_orders', 'view_reports'],
      },
      {
        label: 'Suppliers',
        href: '/suppliers',
        anyPermissions: ['manage_catalogue', 'view_catalogue', 'manage_stock', 'view_stock'],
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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [manualGroup, setManualGroup] = useState<{ path: string; group: string | null } | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const activeGroupTitle =
    NAV_GROUPS.find(
      (g) =>
        g.title !== 'Core' &&
        g.items.some((item) => item.href && pathname.startsWith(item.href))
    )?.title ?? null;

  const expandedGroup =
    manualGroup && manualGroup.path === pathname
      ? manualGroup.group
      : (activeGroupTitle ?? 'Operations');

  const toggleGroup = (title: string) => {
    const currentlyOpen = expandedGroup === title;
    setManualGroup({
      path: pathname,
      group: currentlyOpen ? null : title,
    });
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (window.localStorage.getItem('nexus_sidebar_collapsed') === '1') {
          setSidebarCollapsed(true);
        }
      } catch {
        // Ignore storage errors
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleEsc);
    };
  }, [mobileMenuOpen]);

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('nexus_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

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

  const renderSidebar = (isMobileDrawer: boolean) => {
    const compact = !isMobileDrawer && sidebarCollapsed;

    return (
      <div className="flex h-full flex-col bg-[#0a3654] text-[#d5eaf5] select-none">
        <div
          className={`h-16 shrink-0 border-b border-white/15 flex items-center ${
            compact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <Link
            href="/dashboard"
            onClick={() => setMobileMenuOpen(false)}
            className="flex items-center gap-3 min-w-0"
            title={compact ? 'NEXUS Rental ERP' : undefined}
          >
            <div className="h-8 w-8 shrink-0 rounded-lg bg-[#14b8a6] text-[#05292c] flex items-center justify-center font-mono text-xs font-bold shadow-sm">
              NX
            </div>
            {!compact && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-white">
                  NEXUS
                </p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#9ec6dc]">
                  Rental ERP
                </p>
              </div>
            )}
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="rounded-lg border border-white/15 p-1.5 text-[#c8e3f2] hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
              </svg>
            </button>
          ) : (
            !compact && (
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="rounded-md p-1.5 text-[#8ec2dc] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <svg viewBox="0 0 18 18" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.5">
                  <rect x="2.5" y="3" width="13" height="12" rx="1.6" />
                  <path d="M6.5 3v12M11 9l-2 2 2-2-2-2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )
          )}
        </div>

        <nav className="flex-1 overflow-y-auto no-scrollbar px-2.5 py-2 space-y-2">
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
                {group.title === 'Core' ? (
                  !compact && (
                    <p className="px-2.5 mb-0.5 text-[10px] font-mono uppercase tracking-wider text-[#7db0cb]">
                      {group.title}
                    </p>
                  )
                ) : !compact ? (
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.title)}
                    aria-expanded={expandedGroup === group.title}
                    className="w-full flex items-center justify-between rounded-md px-2.5 py-1.5 mb-0.5 text-[10px] font-mono uppercase tracking-wider text-[#8ec2dc] hover:bg-white/6 hover:text-white transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <span>{group.title}</span>
                      {expandedGroup !== group.title && activeGroupTitle === group.title && (
                        <span className="h-1.5 w-1.5 rounded-full bg-[#14b8a6]" />
                      )}
                    </span>
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      className={`h-3 w-3 text-[#7db0cb] transition-transform duration-150 ${
                        expandedGroup === group.title ? 'rotate-90 text-[#2dd4bf]' : ''
                      }`}
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="M6 4l4 4-4 4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                ) : (
                  <div className="mx-2 my-1 border-t border-white/10" />
                )}

                {(compact || group.title === 'Core' || expandedGroup === group.title) && (
                  <ul className="space-y-0.5">
                    {visibleItems.map((item) => {
                      if (!item.href) {
                        return (
                          <li key={item.label}>
                            <div
                              title={compact ? item.label : undefined}
                              className={`flex items-center rounded-lg py-1.5 text-[13px] text-[#78a6c0] cursor-not-allowed ${
                                compact ? 'justify-center px-2' : 'justify-between px-2.5'
                              }`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <NavIcon label={item.label} />
                                {!compact && <span className="truncate">{item.label}</span>}
                              </div>
                              {!compact && item.badge && (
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
                            aria-current={active ? 'page' : undefined}
                            title={compact ? item.label : undefined}
                            className={`group relative flex items-center rounded-lg py-1.5 text-[13px] font-medium transition-colors ${
                              compact ? 'justify-center px-2' : 'justify-between px-2.5'
                            } ${
                              active
                                ? 'bg-white/12 text-white shadow-sm ring-1 ring-[#14b8a6]/35'
                                : 'text-[#cde6f3] hover:bg-white/8 hover:text-white'
                            }`}
                          >
                            {active && !compact && (
                              <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[#14b8a6]" />
                            )}
                            <div className="flex items-center gap-2.5 min-w-0">
                              <NavIcon label={item.label} active={active} />
                              {!compact && <span className="truncate">{item.label}</span>}
                            </div>
                            {!compact && item.badge && (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                                  active
                                    ? 'bg-[#14b8a6]/25 text-[#2dd4bf]'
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
                )}
              </div>
            );
          })}
        </nav>

        <div
          className={`shrink-0 border-t border-white/15 py-2.5 flex items-center gap-2 text-xs ${
            compact ? 'flex-col justify-center px-2' : 'justify-between px-3.5'
          }`}
        >
          {compact ? (
            <button
              type="button"
              onClick={toggleSidebarCollapsed}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="rounded-md p-1.5 text-[#8ec2dc] hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <svg viewBox="0 0 18 18" fill="none" className="h-4 w-4" stroke="currentColor" strokeWidth="1.5">
                <rect x="2.5" y="3" width="13" height="12" rx="1.6" />
                <path d="M6.5 3v12M10 7l2 2-2 2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : (
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-2 w-2 rounded-full bg-[#2dd4bf] shrink-0" />
              <span className="truncate text-[#e1f0f8] font-medium">{user.role_label}</span>
            </div>
          )}
          <span className="font-mono text-[10px] rounded bg-white/10 px-1.5 py-0.5 text-[#2dd4bf] shrink-0">
            {companySettings?.currency ?? 'RWF'}
          </span>
        </div>
      </div>
    );
  };

  const initials = getInitials(user.name);

  return (
    <div className="min-h-screen flex bg-[#eef7fc] print:block print:bg-white">
      <aside
        className={`hidden lg:block shrink-0 border-r border-[#cbe2ee] transition-[width] duration-200 print:hidden ${
          sidebarCollapsed ? 'w-[68px]' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen overflow-hidden">
          {renderSidebar(false)}
        </div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden print:hidden">
          <div
            className="fixed inset-0 bg-[#041c2c]/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[85vw] h-full shadow-2xl">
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
