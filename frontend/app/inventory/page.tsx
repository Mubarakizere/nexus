'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { CatalogueTab } from '@/components/inventory/catalogue-tab';
import { CategoriesTab } from '@/components/inventory/categories-tab';
import { MovementsTab } from '@/components/inventory/movements-tab';
import { PurchasesTab } from '@/components/inventory/purchases-tab';
import { StockTab } from '@/components/inventory/stock-tab';
import { apiRequest } from '@/lib/api';
import type {
  LocationItem,
  MaterialItem,
  PaginatedResponse,
  SupplierItem,
} from '@/lib/types';

type InventoryTab = 'catalogue' | 'categories' | 'stock' | 'purchases' | 'movements';

export default function InventoryPage() {
  const { user, companySettings, hasPermission } = useAuth();

  const canManageCatalogue = hasPermission('manage_catalogue');
  const canManageStock = hasPermission('manage_stock');
  const canViewCatalogue =
    canManageCatalogue || hasPermission('view_catalogue') || canManageStock;
  const canViewStock = canManageStock || hasPermission('view_stock');
  const canViewPurchases = canManageStock || hasPermission('manage_invoices');

  const defaultTab: InventoryTab = canViewCatalogue
    ? 'catalogue'
    : canViewPurchases
      ? 'purchases'
      : 'catalogue';

  const [activeTab, setActiveTab] = useState<InventoryTab>(defaultTab);
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);

  useEffect(() => {
    if (!user || !canViewStock) return;
    let cancelled = false;

    Promise.all([
      apiRequest<PaginatedResponse<LocationItem>>('/locations?per_page=100'),
      apiRequest<PaginatedResponse<SupplierItem>>('/suppliers?per_page=100'),
      apiRequest<PaginatedResponse<MaterialItem>>('/materials?per_page=100'),
    ])
      .then(([locRes, supRes, matRes]) => {
        if (cancelled) return;
        setLocations(locRes.data.filter((l) => l.is_active));
        setSuppliers(supRes.data.filter((s) => s.is_active));
        setMaterials(matRes.data);
      })
      .catch(() => {
        // Individual tabs handle specific error alerts.
      });

    return () => {
      cancelled = true;
    };
  }, [user, canViewStock, refreshSignal]);

  const handleMutated = () => {
    setRefreshSignal((s) => s + 1);
  };

  const tabs: Array<{ id: InventoryTab; label: string; visible: boolean }> = [
    { id: 'catalogue', label: 'Catalogue', visible: canViewCatalogue },
    { id: 'categories', label: 'Categories', visible: canViewCatalogue },
    { id: 'stock', label: 'Stock', visible: canViewStock },
    { id: 'purchases', label: 'Purchases', visible: canViewPurchases },
    { id: 'movements', label: 'Movements', visible: canViewStock },
  ];

  const visibleTabs = tabs.filter((t) => t.visible);
  const currentTab = visibleTabs.some((t) => t.id === activeTab)
    ? activeTab
    : visibleTabs[0]?.id ?? 'catalogue';

  return (
    <AppShell
      title="Inventory"
      actions={
        canViewStock ? (
          <Link
            href="/suppliers"
            className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
          >
            Suppliers
          </Link>
        ) : undefined
      }
    >
      {visibleTabs.length === 0 ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view catalogue or inventory records.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2 border-b border-[#cbe2ee] pb-3">
            {visibleTabs.map((tab) => {
              const isActive = currentTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#0a3654] text-white'
                      : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488] hover:text-[#082e49]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {currentTab === 'catalogue' && (
            <CatalogueTab
              canManage={canManageCatalogue}
              refreshSignal={refreshSignal}
              onInventoryMutated={handleMutated}
            />
          )}

          {currentTab === 'categories' && (
            <CategoriesTab
              canManage={canManageCatalogue}
              onCategoriesMutated={handleMutated}
            />
          )}

          {currentTab === 'stock' && (
            <StockTab
              canManage={canManageStock}
              locations={locations}
              materials={materials}
              refreshSignal={refreshSignal}
              onStockMutated={handleMutated}
            />
          )}

          {currentTab === 'purchases' && (
            <PurchasesTab
              canManage={canManageStock}
              currency={companySettings?.currency ?? 'RWF'}
              suppliers={suppliers}
              locations={locations}
              materials={materials}
              refreshSignal={refreshSignal}
              onPurchaseCreated={handleMutated}
            />
          )}

          {currentTab === 'movements' && (
            <MovementsTab locations={locations} refreshSignal={refreshSignal} />
          )}
        </div>
      )}
    </AppShell>
  );
}
