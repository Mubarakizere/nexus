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

export interface PaymentAccountItem {
  id?: string;
  channel: string;
  account_number: string;
  account_name: string;
}

export interface AgreementClauses {
  transport_clause: string;
  extension_clause: string;
  loss_clause: string;
}

export interface MailConfig {
  mode: 'system_default' | 'smtp';
  host: string | null;
  port: number;
  encryption: 'tls' | 'ssl' | 'none';
  username: string | null;
  from_address: string | null;
  from_name: string | null;
  has_password: boolean;
}

export interface WhatsappConfig {
  mode: 'wa_link' | 'cloud_api' | 'webhook';
  default_country_code: string;
  business_phone: string | null;
  message_template: string;
  cloud_phone_number_id: string | null;
  webhook_url: string | null;
  has_api_token: boolean;
}

export interface WhatsappShareResponse {
  message: string;
  delivery_status: string;
  mode: 'wa_link' | 'cloud_api' | 'webhook';
  normalized_phone: string;
  formatted_message: string;
  whatsapp_url: string;
  pdf_url: string | null;
  filename: string;
}

export interface CompanySettings {
  id: number;
  company_name: string;
  legal_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  authorized_signatory_name?: string | null;
  authorized_signatory_phone?: string | null;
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
  payment_accounts?: PaymentAccountItem[] | null;
  agreement_clauses?: AgreementClauses | null;
  mail_config?: MailConfig | null;
  whatsapp_config?: WhatsappConfig | null;
  document_footer_notes: string | null;
  logo_url?: string | null;
  stamp_url?: string | null;
  signature_url?: string | null;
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
  replacement_value?: number | null;
  is_active: boolean;
  stock_summary: {
    available_qty: number;
    out_qty?: number;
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
  out_qty?: number;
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
  } | null;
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
  paid_amount: number;
  balance_due: number;
  payment_status: 'unpaid' | 'partial' | 'paid';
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
    total_out_units?: number;
    total_damaged_units: number;
    total_lost_units?: number;
    low_stock_materials_count: number;
    suppliers_count: number;
    locations_count: number;
    customers_count: number;
    job_sites_count: number;
    rate_plans_count: number;
    rental_orders_count: number;
    active_orders_count: number;
    mixed_orders_count: number;
    dispatches_count?: number;
    return_inspections_count?: number;
    pending_returns_count?: number;
    overdue_returns_count?: number;
    invoices_count?: number;
    unpaid_invoices_count?: number;
    overdue_invoices_count?: number;
    unread_notifications_count?: number;
    outstanding_balance?: number;
    collected_revenue?: number;
  };
  analytics?: {
    can_see_finance: boolean;
    revenue_trend: Array<{
      month: string;
      label: string;
      short_label: string;
      orders_count: number;
      dispatches_count: number;
      returns_count: number;
      billed: number | null;
      collected: number | null;
    }>;
    stock_health: {
      available: number;
      out: number;
      damaged_repair: number;
      lost: number;
      total: number;
    };
    sourcing_mix: {
      owned_units: number;
      supplier_units: number;
      total_units: number;
      owned_pct: number;
      supplier_pct: number;
    };
    invoice_ageing: {
      current: number;
      days_1_30: number;
      days_31_60: number;
      days_61_plus: number;
      total_due: number;
    } | null;
    order_pipeline: Array<{
      status: string;
      label: string;
      count: number;
    }>;
    top_materials: Array<{
      material_id: number;
      code: string;
      name: string;
      unit: string;
      total_qty: number;
      orders_count: number;
    }>;
    due_returns_preview: Array<{
      id: number;
      order_number: string;
      customer_name: string;
      expected_return_date: string;
      days_delta: number;
      is_overdue: boolean;
    }>;
    alerts_preview: Array<{
      id: number;
      category_label: string;
      severity: 'info' | 'warning' | 'critical';
      title: string;
      action_href: string | null;
      is_read: boolean;
    }>;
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
  | 'customers'
  | 'job_sites'
  | 'rate_plans'
  | 'rental_orders'
  | 'proformas'
  | 'dispatches'
  | 'return_inspections'
  | 'invoices'
  | 'payments'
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

export type RatePeriodTypeValue = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface CustomerItem {
  id: number;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  billing_address: string | null;
  tax_id: string | null;
  notes: string | null;
  is_active: boolean;
  job_sites_count?: number;
  stock_reservations_count?: number;
  job_sites?: JobSiteItem[];
  stock_reservations?: StockReservationItem[];
  rental_orders?: Array<{
    id: number;
    order_number: string;
    status: RentalOrderStatusValue;
    start_date: string;
    expected_return_date: string;
    total_amount: number;
    currency: string;
    is_mixed_source: boolean;
    job_site?: { id: number; site_name: string } | null;
  }>;
  created_at?: string;
  updated_at?: string;
}

export interface JobSiteItem {
  id: number;
  customer_id: number;
  customer?: { id: number; name: string } | null;
  site_name: string;
  address: string | null;
  site_contact: string | null;
  phone: string | null;
  delivery_notes: string | null;
  is_active: boolean;
  created_at?: string;
}

export interface RatePlanItem {
  id: number;
  material_id: number;
  material: {
    id: number;
    code: string;
    name: string;
    unit: string;
    category: string;
    is_active: boolean;
  } | null;
  name: string | null;
  period_type: RatePeriodTypeValue;
  period_label: string;
  custom_days: number | null;
  rate_amount: number;
  currency: string;
  effective_from: string | null;
  effective_to: string | null;
  applicable_unit: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface AvailabilityLocationRow {
  location_id: number;
  location_code: string;
  location_name: string;
  available_qty: number;
}

export interface AvailabilityReservationRow {
  id: number;
  rental_order_id: number | null;
  reference_code: string;
  customer_name: string | null;
  job_site_name: string | null;
  location_code: string | null;
  start_date: string;
  end_date: string;
  allocated_qty: number;
  returned_qty: number;
  unreturned_qty: number;
  status: string;
}

export interface AvailabilityRateSummary {
  id: number;
  name: string | null;
  period_type: RatePeriodTypeValue;
  period_label: string;
  custom_days: number | null;
  rate_amount: number;
  currency: string;
  applicable_unit: string;
}

export interface AvailabilityMaterialRow {
  material: {
    id: number;
    code: string;
    name: string;
    category: string;
    unit: string;
    is_active: boolean;
    low_stock_threshold: number;
  };
  start_date: string;
  end_date: string;
  owned_total_rentable: number;
  reserved_or_out: number;
  available_for_dates: number;
  requested_qty?: number;
  shortfall_qty?: number;
  unavailable_breakdown: {
    damaged_qty: number;
    under_repair_qty: number;
    lost_qty: number;
  };
  locations: AvailabilityLocationRow[];
  overlapping_reservations: AvailabilityReservationRow[];
  rate_plans: AvailabilityRateSummary[];
}

export interface StockReservationItem {
  id: number;
  material_id: number;
  material?: { id: number; code: string; name: string; unit: string } | null;
  location_id: number | null;
  location?: { id: number; code: string; name: string } | null;
  customer_id: number | null;
  customer?: { id: number; name: string } | null;
  job_site_id: number | null;
  job_site?: { id: number; site_name: string } | null;
  rental_order_id: number | null;
  reference_code: string;
  start_date: string;
  end_date: string;
  allocated_qty: number;
  returned_qty: number;
  unreturned_qty: number;
  status: string;
  notes: string | null;
}

export type RentalOrderStatusValue =
  | 'draft'
  | 'confirmed'
  | 'dispatched'
  | 'partially_returned'
  | 'returned'
  | 'closed'
  | 'cancelled';

export type AllocationSourceTypeValue = 'owned' | 'supplier';
export type SupplierDeliveryModeValue = 'via_nexus' | 'direct_to_site';

export interface OrderAllocationItem {
  id: number;
  source_type: AllocationSourceTypeValue;
  source_label: string;
  location_id: number | null;
  location: { id: number; code: string; name: string } | null;
  supplier_id: number | null;
  supplier: { id: number; name: string; phone: string | null } | null;
  allocated_qty: number;
  dispatched_qty: number;
  returned_qty: number;
  remaining_to_return_qty?: number;
  supplier_returned_qty?: number;
  remaining_supplier_return_qty?: number;
  supplier_unit_cost: number | null;
  supplier_total_cost: number | null;
  supplier_return_due_date: string | null;
  delivery_mode: SupplierDeliveryModeValue | null;
  delivery_mode_label: string | null;
  supplier_status: string;
  supplier_returned_at?: string | null;
  supplier_return_notes?: string | null;
  notes: string | null;
}

export interface RentalOrderItemRow {
  id: number;
  material_id: number;
  material: {
    id: number;
    code: string;
    name: string;
    unit: string;
    category: string;
    replacement_value?: number | null;
  } | null;
  requested_qty: number;
  rate_plan_id: number | null;
  rate_period_type: RatePeriodTypeValue;
  rate_period_label: string;
  unit_rate: number;
  duration_days: number;
  billing_units: number;
  calculation_summary: string | null;
  line_subtotal: number;
  notes: string | null;
  allocations: OrderAllocationItem[];
}

export interface RentalOrderSummary {
  id: number;
  order_number: string;
  proforma_number?: string | null;
  proforma_issued_at?: string | null;
  packlist_number?: string | null;
  packlist_issued_at?: string | null;
  customer_id: number;
  customer?: {
    id: number;
    name: string;
    contact_person: string | null;
    phone: string | null;
  } | null;
  job_site_id: number | null;
  job_site?: {
    id: number;
    site_name: string;
    address: string | null;
    site_contact: string | null;
    phone: string | null;
  } | null;
  start_date: string;
  expected_return_date: string;
  return_due_date?: string | null;
  duration_days: number;
  status: RentalOrderStatusValue;
  status_label: string;
  is_extension?: boolean;
  parent_order_id?: number | null;
  parent_order?: { id: number; order_number: string } | null;
  rate_period_type: RatePeriodTypeValue;
  rate_period_label: string;
  custom_days: number | null;
  fixed_rate_override: number | null;
  currency: string;
  delivery_charge: number;
  deposit_amount: number;
  discount_amount: number;
  tax_rate: number;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  is_mixed_source: boolean;
  sourcing_summary: 'owned' | 'supplier' | 'mixed' | 'unallocated';
  owned_total_qty: number;
  supplier_total_qty: number;
  dispatched_total_qty?: number;
  remaining_to_dispatch_qty?: number;
  returned_total_qty?: number;
  remaining_to_return_qty?: number;
  supplier_total_cost: number;
  items_count: number;
  notes: string | null;
  creator?: { id: number; name: string; email: string } | null;
  confirmer?: { id: number; name: string; email: string } | null;
  confirmed_at: string | null;
  cancelled_at: string | null;
  created_at: string | null;
  updated_at: string | null;
  items?: RentalOrderItemRow[];
  dispatches?: DispatchRecord[];
  return_inspections?: ReturnInspectionRecord[];
  invoices?: Array<{
    id: number;
    invoice_number: string;
    status: InvoiceStatusValue;
    status_label: string;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    currency: string;
    due_date: string | null;
  }>;
}

export interface DispatchItemRecord {
  id: number;
  rental_order_item_id: number;
  order_allocation_id: number;
  material_id: number;
  material: { id: number; code: string; name: string; unit: string } | null;
  source_type: AllocationSourceTypeValue;
  source_label: string;
  location_id: number | null;
  location: { id: number; code: string; name: string } | null;
  supplier_id: number | null;
  supplier: { id: number; name: string } | null;
  quantity: number;
  notes: string | null;
}

export interface DispatchRecord {
  id: number;
  rental_order_id: number;
  order_number?: string | null;
  customer_name?: string | null;
  dispatch_number: string;
  delivery_note_number: string;
  dispatch_date: string;
  destination: string;
  project_plot_no?: string | null;
  driver_name: string;
  driver_phone: string | null;
  vehicle_plate: string | null;
  receiver_name: string | null;
  receiver_signature_url?: string | null;
  notes: string | null;
  total_units: number;
  dispatcher: { id: number; name: string; email: string } | null;
  items?: DispatchItemRecord[];
  created_at: string | null;
}

export interface DocumentCompanyBlock {
  company_name: string;
  legal_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  tax_id: string | null;
  authorized_signatory_name?: string | null;
  authorized_signatory_phone?: string | null;
  logo_url?: string | null;
  stamp_url?: string | null;
  signature_url?: string | null;
}

export interface DocumentAgreementItem {
  id: number;
  code: string;
  name: string;
  specifications: string | null;
  unit: string;
  quantity: number;
  rate_period_type: RatePeriodTypeValue;
  rate_period_label: string;
  unit_rate: number;
  daily_line_total: number | null;
  duration_days: number;
  billing_units: number;
  calculation_summary: string | null;
  line_subtotal: number;
}

export interface DocumentAgreementBreakdown {
  duration_days: number;
  daily_items: DocumentAgreementItem[];
  other_items: DocumentAgreementItem[];
  daily_rate_total: number;
  daily_rental_total: number;
  other_total: number;
}

export interface ReplacementItemRow {
  material_id: number;
  code: string;
  name: string;
  unit: string;
  replacement_value: number;
}

export interface DocumentOrderMeta {
  id: number;
  order_number: string;
  status: string;
  status_label: string;
  is_extension: boolean;
  parent_order_number: string | null;
  start_date: string;
  start_date_formatted: string | null;
  expected_return_date: string;
  expected_return_date_formatted: string | null;
  return_due_date: string | null;
  return_due_date_formatted: string | null;
  duration_days: number;
  rate_period_label: string;
  currency: string;
  notes: string | null;
}

export interface ProformaDocument {
  document_type: 'proforma';
  title: string;
  document_number: string;
  is_issued: boolean;
  issued_at: string | null;
  issued_date_formatted: string;
  issued_date_medium?: string;
  city?: string;
  valid_until: string;
  company: DocumentCompanyBlock;
  order: DocumentOrderMeta;
  customer: {
    name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
    billing_address: string | null;
    tax_id: string | null;
  };
  job_site: {
    site_name: string;
    address: string | null;
    site_contact: string | null;
    phone: string | null;
  } | null;
  agreement: DocumentAgreementBreakdown;
  items: DocumentAgreementItem[];
  replacement_items: ReplacementItemRow[];
  totals: {
    currency: string;
    subtotal: number;
    delivery_charge: number;
    discount_amount: number;
    tax_rate: number;
    tax_amount: number;
    total_amount: number;
    deposit_amount: number;
    amount_in_words: string;
  };
  terms: {
    payment_terms_days: number;
    payment_accounts: PaymentAccountItem[];
    clauses: AgreementClauses;
    footer_notes: string | null;
  };
}

export interface PacklistDocument {
  document_type: 'packlist';
  title: string;
  price_free: true;
  document_number: string;
  is_issued: boolean;
  issued_at: string | null;
  company: DocumentCompanyBlock;
  order: {
    id: number;
    order_number: string;
    status: string;
    status_label: string;
    start_date: string;
    expected_return_date: string;
    is_mixed_source: boolean;
  };
  customer: {
    name: string;
    contact_person: string | null;
    phone: string | null;
    email?: string | null;
  };
  job_site: {
    site_name: string;
    address: string | null;
    site_contact: string | null;
    phone: string | null;
    delivery_notes: string | null;
  } | null;
  items: Array<{
    material_id: number;
    code: string;
    name: string;
    category: string;
    specifications: string | null;
    unit: string;
    weight_kg: number | null;
    photo_url: string | null;
    total_qty: number;
    dispatched_qty: number;
    remaining_qty: number;
    estimated_weight_kg: number;
    sources: Array<{
      source_type: AllocationSourceTypeValue;
      source_label: string;
      origin: string;
      delivery_mode_label: string | null;
      quantity: number;
      dispatched_qty: number;
    }>;
  }>;
  summary: {
    total_line_items: number;
    total_units: number;
    total_weight_kg: number;
  };
}

export interface DeliveryNoteRow {
  line_no: number;
  material_id: number;
  code: string;
  name: string;
  specifications: string | null;
  unit: string;
  photo_url: string | null;
  ordered_qty: number;
  this_dispatch_qty: number;
  dispatched_cumulative_qty: number;
  gatepass_variance_qty: number;
  total_owned_qty: number;
  returned_qty: number;
  remaining_final_qty: number;
  balance_status: 'partial' | 'complete' | 'over';
}

export interface DeliveryNoteDocument {
  document_type: 'delivery_note';
  title: string;
  price_free: true;
  document_number: string;
  dispatch_id?: number;
  dispatch_number: string;
  dispatch_date: string;
  dispatch_date_long: string;
  dispatch_date_medium: string;
  dispatch_short_tag: string;
  city: string;
  company: DocumentCompanyBlock;
  order: {
    id: number;
    order_number: string;
    status: string;
    status_label: string;
    start_date: string;
    expected_return_date: string;
    return_due_date?: string | null;
    is_extension?: boolean;
    parent_order_number?: string | null;
  };
  customer: {
    name: string;
    short_name: string;
    contact_person: string | null;
    phone: string | null;
    email?: string | null;
    billing_address: string | null;
    tax_id: string | null;
  };
  job_site: {
    site_name: string;
    address: string | null;
    site_contact: string | null;
    phone: string | null;
  } | null;
  logistics: {
    destination: string;
    project_plot_no: string | null;
    driver_name: string;
    driver_phone: string | null;
    vehicle_plate: string | null;
    receiver_name: string | null;
    receiver_signature_url: string | null;
    dispatched_by: string | null;
    notes: string | null;
  };
  delivery_rows: DeliveryNoteRow[];
  items: Array<{
    id: number;
    material_id: number;
    code: string;
    name: string;
    specifications: string | null;
    unit: string;
    photo_url: string | null;
    source_type: AllocationSourceTypeValue;
    source_label: string;
    origin: string;
    quantity: number;
    notes: string | null;
  }>;
  total_units: number;
  footer_notes: string | null;
}

export interface ReturnInspectionItemRecord {
  id: number;
  rental_order_item_id: number;
  order_allocation_id: number;
  material_id: number;
  material: {
    id: number;
    code: string;
    name: string;
    unit: string;
    replacement_value?: number | null;
  } | null;
  source_type: AllocationSourceTypeValue;
  source_label: string;
  location_id: number | null;
  location: { id: number; code: string; name: string } | null;
  supplier_id: number | null;
  supplier: { id: number; name: string } | null;
  returned_good_qty: number;
  damaged_qty: number;
  under_repair_qty: number;
  lost_qty: number;
  total_accounted_qty: number;
  repair_fee: number;
  replacement_fee: number;
  notes: string | null;
}

export interface ReturnInspectionRecord {
  id: number;
  rental_order_id: number;
  order_number?: string | null;
  customer_name?: string | null;
  return_number: string;
  return_date: string;
  total_repair_fee: number;
  total_replacement_fee: number;
  total_returned_units: number;
  good_units: number | null;
  damaged_units: number | null;
  under_repair_units: number | null;
  lost_units: number | null;
  notes: string | null;
  inspector: { id: number; name: string; email: string } | null;
  items?: ReturnInspectionItemRecord[];
  created_at: string | null;
}

export interface SupplierReturnRow {
  id: number;
  rental_order_id: number;
  order_number: string;
  order_status: string;
  customer_name: string | null;
  supplier_id: number | null;
  supplier_name: string | null;
  supplier_phone: string | null;
  material_id: number;
  material_code: string | null;
  material_name: string | null;
  unit: string | null;
  allocated_qty: number;
  dispatched_qty: number;
  returned_from_customer_qty: number;
  supplier_returned_qty: number;
  remaining_supplier_return_qty: number;
  supplier_return_due_date: string | null;
  supplier_status: string;
  supplier_returned_at: string | null;
  supplier_return_notes: string | null;
}

export interface ClosingReportDocument {
  document_type: 'closing_report';
  title: string;
  document_number: string;
  issued_date_formatted: string;
  city: string;
  company: DocumentCompanyBlock;
  order: {
    id: number;
    order_number: string;
    status: string;
    status_label: string;
    start_date: string;
    expected_return_date: string;
    currency: string;
  };
  customer: {
    name: string;
    contact_person: string | null;
    phone: string | null;
    email?: string | null;
  };
  job_site: {
    site_name: string;
    address: string | null;
    site_contact: string | null;
    phone: string | null;
  } | null;
  items: Array<{
    material_id: number;
    code: string;
    name: string;
    unit: string;
    ordered_qty: number;
    dispatched_qty: number;
    returned_good_qty: number;
    damaged_qty: number;
    under_repair_qty: number;
    lost_qty: number;
    total_returned_qty: number;
    remaining_out_qty: number;
    repair_fee: number;
    replacement_fee: number;
  }>;
  inspections: Array<{
    id: number;
    return_number: string;
    return_date: string;
    inspector_name: string | null;
    total_units: number;
    total_repair_fee: number;
    total_replacement_fee: number;
    notes: string | null;
  }>;
  supplier_obligations: Array<{
    allocation_id: number;
    supplier_name: string;
    material_name: string;
    dispatched_qty: number;
    returned_from_customer_qty: number;
    supplier_returned_qty: number;
    remaining_supplier_return_qty: number;
    supplier_return_due_date: string | null;
    supplier_status: string;
  }>;
  summary: {
    total_ordered: number;
    total_dispatched: number;
    total_good: number;
    total_damaged: number;
    total_under_repair: number;
    total_lost: number;
    total_returned: number;
    total_remaining_out: number;
    total_repair_fee: number;
    total_replacement_fee: number;
    currency: string;
  };
}

export type InvoiceStatusValue = 'unpaid' | 'partial' | 'paid' | 'overdue';

export type PaymentMethodValue =
  | 'mobile_money'
  | 'bank_transfer'
  | 'cash'
  | 'cheque';

export interface InvoiceItemRow {
  id: number;
  rental_order_item_id: number | null;
  material_id: number | null;
  item_type: string;
  description: string;
  quantity: number;
  unit_price: number;
  duration_days: number;
  line_total: number;
  notes: string | null;
}

export interface PaymentRecord {
  id: number;
  receipt_number: string;
  invoice_id: number;
  invoice_number?: string | null;
  order_number?: string | null;
  currency?: string;
  customer_id: number;
  customer_name?: string | null;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethodValue;
  payment_method_label: string;
  payment_account_label: string | null;
  reference_no: string | null;
  notes: string | null;
  recorder: { id: number; name: string; email: string } | null;
  created_at: string | null;
}

export interface InvoiceSummary {
  id: number;
  invoice_number: string;
  rental_order_id: number;
  order_number?: string | null;
  customer_id: number;
  customer: {
    id: number;
    name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
  } | null;
  issue_date: string;
  due_date: string;
  subtotal: number;
  late_fee: number;
  delivery_charge: number;
  repair_fee: number;
  replacement_fee: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  deposit_applied: number;
  total_amount: number;
  paid_amount: number;
  balance_due: number;
  currency: string;
  status: InvoiceStatusValue;
  status_label: string;
  is_overdue: boolean;
  notes: string | null;
  issuer: { id: number; name: string; email: string } | null;
  payments_count: number;
  items?: InvoiceItemRow[];
  payments?: PaymentRecord[];
  created_at: string | null;
}

export interface InvoicePreview {
  rental_order_id: number;
  order_number: string;
  existing_invoice_id: number | null;
  existing_invoice_number: string | null;
  issue_date: string;
  due_date: string;
  late_days: number;
  daily_equivalent: number;
  subtotal: number;
  late_fee: number;
  delivery_charge: number;
  repair_fee: number;
  replacement_fee: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  deposit_applied: number;
  total_amount: number;
  currency: string;
}

export interface FinalInvoiceDocument {
  document_type: 'final_invoice';
  title: string;
  invoice_id: number;
  document_number: string;
  issue_date: string;
  issue_date_medium: string;
  due_date: string | null;
  due_date_formatted: string | null;
  status: InvoiceStatusValue;
  status_label: string;
  city: string;
  company: DocumentCompanyBlock;
  order: DocumentOrderMeta;
  customer: {
    name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
    billing_address: string | null;
    tax_id: string | null;
  };
  job_site: {
    site_name: string;
    address: string | null;
    site_contact: string | null;
    phone: string | null;
  } | null;
  invoice_items: Array<{
    id: number;
    item_type: string;
    description: string;
    quantity: number;
    unit_price: number;
    duration_days: number;
    line_total: number;
  }>;
  payments: Array<{
    id: number;
    receipt_number: string;
    payment_date: string | null;
    amount: number;
    payment_method_label: string;
    reference_no: string | null;
  }>;
  totals: {
    currency: string;
    subtotal: number;
    late_fee: number;
    delivery_charge: number;
    repair_fee: number;
    replacement_fee: number;
    discount_amount: number;
    tax_rate: number;
    tax_amount: number;
    deposit_applied: number;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    amount_in_words: string;
    balance_in_words: string;
  };
  terms: {
    payment_lines?: string[];
    clauses?: string[];
  };
  notes: string | null;
}

export interface PaymentReceiptDocument {
  document_type: 'payment_receipt';
  title: string;
  payment_id: number;
  document_number: string;
  payment_date: string;
  payment_date_medium: string;
  city: string;
  company: DocumentCompanyBlock;
  order: {
    id: number;
    order_number: string;
  };
  customer: {
    name: string;
    contact_person: string | null;
    phone: string | null;
    email: string | null;
  };
  invoice: {
    id: number;
    invoice_number: string;
    order_number: string;
    total_amount: number;
    paid_amount: number;
    balance_due: number;
    currency: string;
    status_label: string;
  };
  payment: {
    amount: number;
    amount_in_words: string;
    payment_method: PaymentMethodValue;
    payment_method_label: string;
    payment_account_label: string | null;
    reference_no: string | null;
    notes: string | null;
    recorder_name: string | null;
  };
}

export type NotificationCategoryValue =
  | 'customer_return'
  | 'supplier_return'
  | 'invoice_due'
  | 'low_stock'
  | 'damage_loss';

export type NotificationSeverityValue = 'info' | 'warning' | 'critical';

export interface SystemNotificationItem {
  id: number;
  category: NotificationCategoryValue;
  category_label: string;
  severity: NotificationSeverityValue;
  severity_label: string;
  title: string;
  message: string;
  entity_type: string | null;
  entity_id: number | null;
  action_href: string | null;
  is_read: boolean;
  read_at: string | null;
  metadata: Record<string, unknown>;
  created_at: string | null;
}

export interface NotificationSummaryResponse {
  unread_count: number;
  critical_count: number;
  items: SystemNotificationItem[];
}

export interface ControlCenterResponse {
  window_days: number;
  generated_at: string;
  summary: {
    available_units: number;
    out_units: number;
    low_stock_count: number;
    damaged_repair_units: number;
    lost_units: number;
    active_orders_count: number;
    mixed_orders_count: number;
    draft_orders_count: number;
    pending_proformas_count: number;
    pending_packlists_count: number;
    pending_dispatch_count: number;
    overdue_customer_returns_count: number;
    due_soon_customer_returns_count: number;
    overdue_supplier_returns_count: number;
    due_soon_supplier_returns_count: number;
    unpaid_or_partial_invoices_count: number;
    overdue_invoices_count: number;
    outstanding_balance: number;
    overdue_balance: number;
    orders_needing_final_invoice_count: number;
    damage_loss_inspections_count: number;
  };
  worklists: {
    pending_documents_and_drafts: Array<{
      id: number;
      order_number: string;
      customer_name: string;
      customer_phone: string | null;
      job_site_name: string | null;
      status: RentalOrderStatusValue;
      status_label: string;
      start_date: string | null;
      expected_return_date: string | null;
      proforma_number: string | null;
      packlist_number: string | null;
      remaining_to_dispatch_qty: number;
      total_amount: number;
      currency: string;
      is_mixed_source: boolean;
      flags: string[];
    }>;
    customer_return_deadlines: Array<{
      id: number;
      order_number: string;
      customer_name: string;
      customer_phone: string | null;
      job_site_name: string | null;
      status_label: string;
      expected_return_date: string;
      days_delta: number;
      urgency: 'overdue' | 'due_soon' | 'upcoming';
      remaining_to_return_qty: number;
      dispatched_total_qty: number;
    }>;
    supplier_return_deadlines: Array<{
      allocation_id: number;
      order_id: number;
      order_number: string;
      customer_name: string;
      supplier_name: string;
      supplier_phone: string | null;
      material_name: string;
      material_code: string;
      unit: string;
      remaining_supplier_return_qty: number;
      delivery_mode_label: string;
      supplier_return_due_date: string | null;
      days_delta: number;
      urgency: 'overdue' | 'due_soon' | 'upcoming';
      supplier_total_cost: number;
    }>;
    receivables_and_invoices: Array<{
      id: number;
      rental_order_id: number;
      invoice_number: string;
      order_number: string;
      customer_name: string;
      customer_phone: string | null;
      due_date: string | null;
      status: InvoiceStatusValue;
      status_label: string;
      total_amount: number;
      paid_amount: number;
      balance_due: number;
      currency: string;
    }>;
    orders_needing_final_invoice: Array<{
      id: number;
      order_number: string;
      customer_name: string;
      status: RentalOrderStatusValue;
      status_label: string;
      expected_return_date: string | null;
      total_amount: number;
      currency: string;
    }>;
    stock_and_damage_exceptions: Array<{
      material_id: number;
      code: string;
      name: string;
      unit: string;
      available_qty: number;
      low_stock_threshold: number;
      damaged_qty: number;
      under_repair_qty: number;
      lost_qty: number;
      is_low_stock: boolean;
    }>;
    damage_loss_inspections: Array<{
      id: number;
      rental_order_id: number;
      return_number: string;
      return_date: string | null;
      order_number: string;
      customer_name: string;
      damaged_qty: number;
      under_repair_qty: number;
      lost_qty: number;
      total_repair_fee: number;
      total_replacement_fee: number;
    }>;
  };
}

export type ReportKeyValue =
  | 'rentals-revenue'
  | 'customer-balances'
  | 'customer-returns'
  | 'stock-status'
  | 'owned-vs-supplier'
  | 'invoice-ageing'
  | 'damage-loss';

export interface ReportColumn {
  key: string;
  label: string;
}

export interface ManagementReportResponse {
  report_key: ReportKeyValue;
  title: string;
  filters: Record<string, unknown>;
  summary: Record<string, unknown>;
  columns: ReportColumn[];
  rows: Array<Record<string, string | number | boolean | null>>;
}

export interface SupplierPayableSummary {
  supplier_id: number;
  supplier_name: string;
  contact_person: string;
  phone: string;
  allocations_count: number;
  total_cost: number;
  total_paid: number;
  balance_due: number;
  payments_count: number;
  last_payment_date: string | null;
  currency: string;
}

export interface SupplierPayableAllocation {
  id: number;
  supplier_id: number;
  supplier_name: string;
  rental_order_id: number;
  order_number: string;
  order_status: string;
  customer_name: string;
  material_id: number | null;
  material_code: string;
  material_name: string;
  material_unit: string;
  allocated_qty: number;
  supplier_unit_cost: number;
  supplier_total_cost: number;
  paid_amount: number;
  balance_due: number;
  currency: string;
  supplier_return_due_date: string | null;
  supplier_status: string;
}

export interface SupplierPayablePurchase {
  id: number;
  reference_no: string;
  supplier_id: number;
  supplier_name: string;
  location_name: string;
  purchase_date: string;
  total_cost: number;
  paid_amount: number;
  balance_due: number;
  currency: string;
  payment_status: 'unpaid' | 'partial' | 'paid';
}

export interface SupplierPayablesResponse {
  summary: {
    currency: string;
    suppliers_count: number;
    total_supplier_cost: number;
    total_paid: number;
    total_balance_due: number;
  };
  suppliers: SupplierPayableSummary[];
  allocations: SupplierPayableAllocation[];
  purchases: SupplierPayablePurchase[];
}

export interface SupplierPaymentItem {
  id: number;
  payment_number: string;
  supplier_id: number;
  supplier_name: string;
  order_allocation_id: number | null;
  rental_order_id: number | null;
  order_number: string | null;
  purchase_id: number | null;
  purchase_reference_no: string | null;
  material_name: string | null;
  amount: number;
  currency: string;
  payment_date: string;
  payment_method: PaymentMethodValue;
  payment_method_label: string;
  reference: string | null;
  notes: string | null;
  recorded_by_name: string | null;
}

export type CreditNoteTypeValue = 'credit_note' | 'deposit_refund';

export interface CreditNoteItem {
  id: number;
  credit_note_number: string;
  type: CreditNoteTypeValue;
  type_label: string;
  invoice_id: number | null;
  invoice_number: string | null;
  rental_order_id: number | null;
  order_number: string | null;
  customer_id: number;
  customer_name: string;
  issue_date: string;
  amount: number;
  currency: string;
  refund_method: PaymentMethodValue | null;
  refund_method_label: string | null;
  reference_no: string | null;
  reason: string;
  notes: string | null;
  issued_by_name: string | null;
}

export interface RepairTicketItem {
  id: number;
  ticket_number: string;
  material_id: number;
  material_code: string;
  material_name: string;
  material_unit: string;
  location_id: number;
  location_name: string;
  source_condition: 'damaged' | 'under_repair';
  quantity: number;
  repaired_qty: number;
  scrapped_qty: number;
  remaining_qty: number;
  status: 'open' | 'in_progress' | 'partial' | 'completed' | 'scrapped';
  vendor_name: string | null;
  estimated_cost: number;
  actual_cost: number;
  currency: string;
  opened_date: string;
  expected_completion_date: string | null;
  completed_date: string | null;
  issue_description: string;
  resolution_notes: string | null;
  opened_by_name: string | null;
  completed_by_name: string | null;
}
