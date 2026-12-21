export type UserRoleValue = 'admin' | 'manager' | 'sales' | 'store' | 'finance';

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
  };
  company_settings: CompanySettings;
  recent_activity: AuditLogEntry[];
}
