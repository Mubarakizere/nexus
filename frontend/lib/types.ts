export type UserRoleValue = 'admin' | 'manager' | 'sales' | 'store' | 'finance';

export type StockConditionValue = 'available' | 'damaged' | 'under_repair' | 'lost';

export interface RoleOption {
  value: UserRoleValue;
  label: string;
  description: string;
  permissions: string[];
}

export interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: UserRoleValue;
  role_label: string;
  phone: string | null;
  is_active: boolean;
  permissions: string[];
  last_login_at: string | null;
  created_at: string | null;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  legal_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  tax_id: string | null;
  currency: string;
  tax_rate: number;
  order_prefix: string;
  proforma_prefix: string;
  packlist_prefix: string;
  delivery_note_prefix: string;
  return_prefix: string;
  invoice_prefix: string;
  receipt_prefix: string;
  reservation_trigger: 'confirmed' | 'proforma' | 'manual';
  custom_rate_mode: 'prorated_days' | 'fixed_override' | 'both';
  allow_direct_supplier_delivery: boolean;
  default_payment_terms_days: number;
  document_footer_notes: string | null;
  updated_at?: string;
  updater?: {
    id: number;
    name: string;
    email: string;
  } | null;
}

export interface AuditLogEntry {
  id: number;
  action: string;
  auditable_type: string | null;
  auditable_id: number | null;
  summary: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  created_at: string;
  actor: {
    id: number;
    name: string;
    email: string;
    role: string;
    role_label: string;
  } | null;
}

export interface LocationItem {
  id: number;
  code: string;
  name: string;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface SupplierItem {
  id: number;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  default_terms: string | null;
  notes: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface MaterialCategoryItem {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
  materials_count?: number;
}

export interface MaterialItem {
  id: number;
  code: string;
  name: string;
  category_id: number | null;
  category: string;
  specifications: string | null;
  unit: string;
  weight_kg: number | null;
  photo_path: string | null;
  photo_url: string | null;
  low_stock_threshold: number;
  is_active: boolean;
  stock_summary: {
    available_qty: number;
    damaged_qty: number;
    under_repair_qty: number;
    lost_qty: number;
    is_low_stock: boolean;
  };
  created_at: string | null;
  updated_at: string | null;
}

export interface StockBalanceRow {
  id: number;
  material: {
    id: number;
    code: string;
    name: string;
    category: string;
    unit: string;
    low_stock_threshold: number;
    is_active: boolean;
  };
  location: {
    id: number;
    code: string;
    name: string;
  };
  available_qty: number;
  damaged_qty: number;
  under_repair_qty: number;
  lost_qty: number;
  total_qty: number;
  is_low_stock: boolean;
  updated_at: string | null;
}

export interface StockMovementItem {
  id: number;
  material: {
    id: number;
    code: string;
    name: string;
    unit: string;
  };
  location: {
    id: number;
    code: string;
    name: string;
  };
  source_type: 'owned' | 'supplier';
  movement_type: string;
  movement_label: string;
  quantity: number;
  from_condition: StockConditionValue | null;
  from_condition_label: string | null;
  to_condition: StockConditionValue | null;
  to_condition_label: string | null;
  reference_type: string | null;
  reference_id: number | null;
  reason: string | null;
  moved_at: string;
  actor: {
    id: number;
    name: string;
    email: string;
  } | null;
}

export interface PurchaseRecord {
  id: number;
  reference_no: string;
  purchase_date: string;
  currency: string;
  total_cost: number;
  notes: string | null;
  supplier: {
    id: number;
    name: string;
    phone: string | null;
  };
  location: {
    id: number;
    code: string;
    name: string;
  };
  receiver: {
    id: number;
    name: string;
    email: string;
  };
  items: Array<{
    id: number;
    material_id: number;
    material: {
      id: number;
      code: string;
      name: string;
      unit: string;
    } | null;
    quantity: number;
    unit_cost: number;
    line_total: number;
  }>;
  created_at: string;
}

export interface PaginationMeta {
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface FoundationOverview {
  stats: {
    total_users: number;
    active_users: number;
    audit_events_count: number;
    role_breakdown: Record<string, number>;
    materials_count: number;
    active_materials_count: number;
    total_available_units: number;
    total_damaged_units: number;
    low_stock_materials_count: number;
    suppliers_count: number;
    locations_count: number;
  };
  company_settings: CompanySettings;
  recent_activity: AuditLogEntry[];
}

export type GlobalSearchGroupKey =
  | 'materials'
  | 'categories'
  | 'suppliers'
  | 'locations'
  | 'movements'
  | 'purchases'
  | 'users'
  | 'audit_logs';

export interface GlobalSearchItem {
  id: number;
  title: string;
  subtitle: string;
  meta: string;
  href: string;
}

export interface GlobalSearchGroup {
  key: GlobalSearchGroupKey;
  label: string;
  items: GlobalSearchItem[];
}

export interface GlobalSearchResponse {
  query: string;
  total: number;
  groups: GlobalSearchGroup[];
}
