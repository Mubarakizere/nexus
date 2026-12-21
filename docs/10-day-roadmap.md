l# NEXUS Frame Management System — 10-Day Implementation Roadmap

**Target:** Deliver a complete, pilot-ready MVP covering every scope item in [system-analysis.md](./system-analysis.md).  
**Starting Point:** Clean starter scaffolds in `frontend/` (Next.js 16.5.1, React 19, TypeScript, Tailwind CSS 4) and `backend/` (Laravel 12, PHP 8.2, SQLite).  
**Delivery Strategy:** Vertical slices aligned with Section 8 & Section 11 of the system analysis—locking core data and availability first, then mixed sourcing, documents/dispatch, closed-loop returns, accounting, and management reporting.

---

## Pre-Build Gate: Open Decisions from Section 10 (Settle on Day 1)

Confirm these with the owner during Day 1 setup. Recommended defaults are listed so implementation can proceed without stalling and remain configurable via Company Settings where practical.

| Decision (from `system-analysis.md` §10) | Recommended Default for Day-1 Build | Where It Impacts Code |
| --- | --- | --- |
| Custom rates meaning | Support **both** custom day count (prorated) and negotiated fixed order/line total override | Day 3–4 (Rate Plans & Order Pricing) |
| Partial weeks/months, late & early returns | Daily rate applies to extra days beyond full weeks/months; late days billed at daily rate; early return configurable per order | Day 3, Day 7 (Pricing & Final Invoice) |
| Deposits, delivery, damage/loss, discounts, taxes | Optional line/order fields: delivery fee, discount, tax %, deposit paid, and damage/loss recovery charge | Day 4, Day 7 (Proforma & Final Invoice) |
| When stock becomes reserved | Reserved upon **Order Confirmation** (Quotes/Drafts do not lock stock) | Day 3–4 (Availability Engine) |
| Supplier rental routing | Track whether supplier delivers **direct to customer job** or **via NEXUS store** via an allocation flag | Day 4–6 (Allocations, Dispatch & Returns) |
| Currency, tax & numbering format | Configurable in Company Settings (default currency, tax %, prefixes `ORD-`, `PF-`, `PK-`, `DN-`, `RET-`, `INV-`, `REC-`) | Day 1, Day 5–7 |
| Exact staff roles & approvals | Implement the 5 proposed roles (`admin`, `manager`, `sales`, `store`, `finance`) with permission matrix | Day 1 (RBAC & Policies) |
| Locations, offline needs & hosting | Multi-location inventory supported in schema; online web app with SQLite (dev) / MySQL or PostgreSQL (prod) | Day 1–2, Day 10 |

---

## 10-Day Execution Overview

```mermaid
flowchart LR
    D1[Day 1: Foundation, Auth & Shell] --> D2[Day 2: Catalogue, Suppliers & Stock]
    D2 --> D3[Day 3: Customers, Rates & Availability]
    D3 --> D4[Day 4: Orders & Mixed Sourcing]
    D4 --> D5[Day 5: Proforma, Packlist & Dispatch]
    D5 --> D6[Day 6: Returns & Closing Reports]
    D6 --> D7[Day 7: Final Invoices & Payments]
    D7 --> D8[Day 8: Dashboard, Control & Alerts]
    D8 --> D9[Day 9: 7 Management Reports]
    D9 --> D10[Day 10: QA, Seed Data & Rollout]
```

---

## Day-by-Day Plan

### Day 1 — Foundation, Auth, Roles, Company Settings & App Shell
**Goal:** Establish the Laravel-to-Next.js API bridge, authentication, RBAC, audit logging, and the NEXUS workspace layout.

- **Repo & Environment:**
  - Initialize dedicated Git repository in `nexus/` (currently Git resolves to parent folder) and align `.env` configs.
  - Review local Next.js 16 docs in `frontend/node_modules/next/dist/docs/` (per `frontend/AGENTS.md`) given `cacheComponents: true` in `frontend/next.config.ts`.
- **Backend (`backend/`):**
  - Register API routes in `bootstrap/app.php` (`routes/api.php`), configure CORS for `frontend`, and install/configure **Laravel Sanctum** for authentication.
  - Extend `users` with `role` (`admin`, `manager`, `sales`, `store`, `finance`), `phone`, and `is_active`.
  - Create `company_settings` migration/model/API (company name, address, logo, currency, tax rate, document prefixes).
  - Create `audit_logs` table + reusable recording helper/service (capturing `user_id`, action, entity type/id, old/new values, timestamp).
- **Frontend (`frontend/`):**
  - Replace starter `app/page.tsx` and `app/layout.tsx` metadata.
  - Build typed API fetch wrapper with auth/error handling and login/logout flow.
  - Build role-aware navigation shell (sidebar + top bar for Dashboard, Catalogue, Inventory, Customers, Orders, Dispatch/Returns, Invoices, Reports, Settings).
  - Build Admin views: **Users & Roles** and **Company Settings**.
- **Done Criteria:** Users can sign in, see role-appropriate navigation, update company settings, and create/edit staff accounts with actions logged to `audit_logs`.

---

### Day 2 — Material Catalogue, Suppliers, Locations & Owned Stock
**Goal:** Build the core material master, supplier directory, purchase receiving, and stock movement ledger.

- **Backend (`backend/`):**
  - Migrations, models, and CRUD APIs for:
    - `locations` (yards/stores/warehouses).
    - `suppliers` (name, contact person, phone, email, address, default terms, notes).
    - `materials` (code/SKU, name, category, specifications, unit, optional weight, photo upload path, low-stock threshold, active status).
    - `stock_balances` (owned stock per `material_id` + `location_id` broken down by condition: `available`, `damaged`, `under_repair`, `lost`).
    - `purchases` & `purchase_items` (receiving purchased stock with supplier, purchase cost, purchase date, target location).
    - `stock_movements` (immutable ledger: material, quantity, source `owned`/`supplier`, location, movement type, date, reason, `created_by`).
- **Frontend (`frontend/`):**
  - **Material Catalogue** page (search, category filter, active toggle, create/edit modal or form with photo upload).
  - **Suppliers** & **Locations** management pages.
  - **Purchase Receiving** flow (adds to owned `available` stock, records cost/date, writes `stock_movements`).
  - **Stock Overview & Condition Adjustments** (move items between `available`, `damaged`, `under_repair`, `lost` with reason) + **Stock Movement History** table.
- **Done Criteria:** Staff can create materials, receive purchases into owned stock, adjust conditions, and audit every movement.

---

### Day 3 — Customers, Job Sites, Rate Plans & Date-Based Availability Engine
**Goal:** Support customers, multiple job sites, flexible rental rates, and accurate date-range stock availability checks.

- **Backend (`backend/`):**
  - Migrations, models, and CRUD APIs for:
    - `customers` (company/name, contact, phone, email, billing address, tax ID, notes).
    - `job_sites` (belongs to customer: site name, address, site contact, phone, delivery notes).
    - `rate_plans` (material_id, period type: `daily` / `weekly` / `monthly` / `custom`, rate amount, currency, effective_from, effective_to, applicable unit, active status).
  - **Availability Service (`AvailabilityService`):**
    - Given `material_id`, `start_date`, `end_date` (excluding an optional `order_id` for edits):
      - `owned_total_rentable` = sum of `available` stock across locations (excludes `damaged`, `under_repair`, `lost`).
      - `reserved_or_out` = sum of owned allocations on active confirmed/dispatched orders whose `[start_date, end_date]` overlaps the requested range (accounting for unreturned quantities).
      - Return `available_for_dates = max(0, owned_total_rentable - reserved_or_out)`.
  - Write PHPUnit feature tests covering overlapping dates, back-to-back rentals, damaged exclusions, and partial returns.
- **Frontend (`frontend/`):**
  - **Customers & Job Sites** directory and detail view (showing customer sites and linked orders).
  - **Rate Plans** configuration UI (per material, supporting daily/weekly/monthly/custom rates with effective dates).
  - **Availability Checker** widget/page (pick date range + materials to see real-time owned availability).
- **Done Criteria:** Date-range availability returns exact quantities verified by automated tests; customers, sites, and rates are manageable in UI.

---

### Day 4 — Rental Orders & Mixed Sourcing (Owned + Supplier-Rented)
**Goal:** Enable full rental order creation combining NEXUS-owned stock and supplier-rented shortfalls on the same order.

- **Backend (`backend/`):**
  - Migrations, models, and APIs for:
    - `rental_orders` (order number, `customer_id`, `job_site_id`, `start_date`, `expected_return_date`, status: `draft`, `confirmed`, `dispatched`, `partially_returned`, `returned`, `closed`, `cancelled`, `rate_period_type`, custom days/fixed override, delivery/discount/tax fields, snapshotted totals, notes, `created_by`).
    - `rental_order_items` (material_id, requested quantity, snapshotted `rate_plan_id`, unit rate, period calculation snapshot, line subtotal).
    - `order_allocations` (belongs to `rental_order_item`: `source_type` = `owned` | `supplier`, `location_id` or `supplier_id`, allocated quantity, `supplier_unit_cost`, `supplier_total_cost`, `supplier_return_due_date`, `delivery_mode` = `via_nexus` | `direct_to_site`, supplier status).
  - Server-side validation on order confirmation: re-check date-based availability inside a database transaction so owned allocations cannot overbook stock.
  - Record audit trail entries for order creation, status transitions, and rate overrides.
- **Frontend (`frontend/`):**
  - **Rental Orders List** (filter by status, customer, date range, mixed-source badge).
  - **Rental Order Builder**:
    - Select customer, job site, start & expected return dates, and rate period.
    - Add materials showing live date availability; automatically split or manually allocate between **NEXUS-owned stock** and **Supplier-rented shortfall** (capturing supplier, supplier cost, and supplier return deadline per allocation).
    - Live rate preview with preserved snapshot on save/confirm.
- **Done Criteria:** Staff can create and confirm a mixed-source rental order (one material line split across owned + supplier allocations) without affecting historical rates if rate plans change later.

---

### Day 5 — Proforma Invoices, Price-Free Packlists, Delivery Notes & Dispatch
**Goal:** Generate operational & financial pre-dispatch documents and execute physical dispatch tracking.

- **Backend (`backend/`):**
  - Document generation endpoints & sequential numbering (`PF-`, `PK-`, `DN-`) for:
    - **Proforma Invoice** (customer, job site, rental dates, rate breakdown, proposed charges, taxes/deposit/delivery, terms).
    - **Consolidated Packlist** (combines owned + supplier allocations per material with material code, photo, specs, and quantities—**strictly excludes all prices and supplier costs**).
    - **Delivery Note** (linked to dispatch: destination, dispatch date, driver name/phone, vehicle plate, dispatched quantities, receiver sign-off section).
  - `dispatches` & `dispatch_items` tables + API:
    - Support full or partial dispatch per order item/allocation.
    - Update `stock_balances` / movement ledger (`reserved` -> `out` via `stock_movements`) and transition order status to `dispatched`.
- **Frontend (`frontend/`):**
  - **Order Detail Workspace** with dedicated tabs/actions for **Proforma Invoice**, **Packlist**, and **Delivery Note**.
  - Print-optimized (`@media print` / PDF-ready) templates for Proforma, Packlist (verified price-free), and Delivery Note.
  - **Dispatch Modal/Screen** for Store staff to enter driver, vehicle plate, destination, and actual dispatched quantities.
- **Done Criteria:** Store and Sales staff can issue a proforma, print a price-free consolidated packlist, dispatch items with driver/vehicle details, and print the delivery note.

---

### Day 6 — Return Inspections, Closing Reports & Stock Loop Closure
**Goal:** Handle full/partial customer returns, damage/loss logging, supplier return tracking, and return closing reports.

- **Backend (`backend/`):**
  - `return_inspections` & `return_inspection_items` migrations, models, and APIs:
    - Record actual return date, inspector (`inspected_by`), condition quantities per item (`returned_good`, `damaged`, `under_repair`, `lost`), notes, and optional repair/replacement fee suggestions.
  - Stock & Supplier Closure Logic:
    - Owned items returning in good condition re-enter `available` stock; `damaged`/`under_repair`/`lost` update respective condition buckets and write `stock_movements`.
    - Supplier-rented items track quantity returned to supplier and close supplier return obligation (`supplier_returned_at`).
    - Enforce `returned + damaged + under_repair + lost <= dispatched` per order line; auto-update order status (`partially_returned` vs `returned`).
  - **Return / Closing Report** endpoint summarizing dispatched vs. returned quantities, variances, condition breakdown, and notes.
- **Frontend (`frontend/`):**
  - **Return Inspection Form** showing each dispatched line, already-returned qty, remaining out qty, and inputs for good/damaged/under-repair/lost quantities.
  - **Supplier Return Tracker** view to mark supplier-rented quantities returned to suppliers.
  - Printable **Return / Closing Report** view linked directly from the order.
- **Done Criteria:** Store staff can record partial or full returns, flag missing/damaged materials, track supplier returns, and generate a Return/Closing Report.

---

### Day 7 — Final Invoices, Payments, Receipts & Outstanding Balances
**Goal:** Close the financial loop with final invoicing, payment recording, receipts, and balance tracking.

- **Backend (`backend/`):**
  - `invoices`, `invoice_items`, and `payments` migrations, models, and APIs:
    - Generate **Final Invoice** from order + return/closing data (base rental charges using preserved order rates, late/extension adjustments, delivery charges, damage/loss charges, discounts, taxes, less deposits).
    - Sequential `INV-` and `REC-` numbers, due dates, and statuses (`unpaid`, `partial`, `paid`, `overdue`).
    - Record **Payments** (amount, payment date, payment method, reference, notes, `recorded_by`), recalculating `paid_amount` and `balance_due` atomically and writing `audit_logs`.
- **Frontend (`frontend/`):**
  - **Invoices & Payments** workspace for Finance staff:
    - Generate/review Final Invoice from an order.
    - Record partial or full payments and print **Payment Receipts** and **Final Invoices**.
    - Filter invoices by status (`unpaid`, `partial`, `overdue`, `paid`) and customer.
- **Done Criteria:** Finance staff can issue final invoices, log partial/full payments, print receipts, and view real-time outstanding balances.

---

### Day 8 — Management Control View, Operational Dashboard & Alerts
**Goal:** Build the management control center and proactive notification system for daily operations.

- **Backend (`backend/`):**
  - `notifications` table + API (list, unread count, mark read, mark all read, role/user targeting).
  - **Alert Engine (`NotificationService` + Artisan command/scheduled trigger):**
    - Upcoming & overdue customer returns (e.g., due within 48h or past `expected_return_date`).
    - Upcoming & overdue supplier return deadlines.
    - Upcoming & overdue invoice payment due dates.
    - Low owned stock (when `available <= low_stock_threshold`).
    - Missing/damaged items logged during return inspection.
  - **Management Control View API** aggregating active orders, pending packlists/proformas, due returns, supplier deadlines, and unresolved damage/loss exceptions.
- **Frontend (`frontend/`):**
  - **Operational Dashboard** (KPI cards answering the 4 daily questions: stock health, active rentals, due returns, receivables).
  - **Management Control View** (filterable operational workbench for orders, packlists, proformas, return dates, and exceptions).
  - **In-App Notification Bell & Inbox** linking directly to the relevant order, stock item, or invoice.
- **Done Criteria:** Managers and staff see live operational alerts, overdue items, and a single control view across orders, documents, and exceptions.

---

### Day 9 — All 7 Management Reports, Exports & Performance Indexing
**Goal:** Implement the complete management reporting suite and optimize database queries.

- **Backend (`backend/`):**
  - Implement reporting endpoints (all supporting date range and entity filters + CSV export):
    1. **Rentals & Revenue by Period** (order count, billed revenue, collected revenue).
    2. **Customer Rental History & Balances** (orders, total billed, total paid, balance due).
    3. **Upcoming & Overdue Customer Returns** (days remaining/overdue, job site, contact).
    4. **Stock Status Breakdown** (available, reserved, out, damaged, under-repair, lost per material/location).
    5. **Owned vs. Supplier-Rented & Supplier Costs** (utilization split, supplier payables, margin view).
    6. **Payment Status & Invoice Ageing** (current, 1–30, 31–60, 61–90, 90+ days overdue).
    7. **Lost or Damaged Materials by Period & Job** (quantities, job site, customer, estimated loss/recovery).
  - Add composite database indexes on rental dates, foreign keys, `stock_movements`, and `invoices`.
- **Frontend (`frontend/`):**
  - **Reports Center** with tabs for all 7 reports, interactive filters, print view, and one-click CSV download.
- **Done Criteria:** All 7 management reports render accurate numbers from live transactional data and export cleanly.

---

### Day 10 — End-to-End Testing, Pilot Dataset, Hardening & Rollout Prep
**Goal:** Verify correctness, seed real-world pilot scenarios, and prepare the app for staff UAT and deployment.

- **Automated Verification:**
  - Run full PHPUnit feature & unit test suite (availability overlaps, mixed sourcing, partial dispatch/returns, invoice balance math, RBAC access checks, audit trails).
  - Run `npm run lint` and `npm run build` in `frontend/` to guarantee zero TypeScript, ESLint, or Next.js production build errors.
- **Pilot Readiness & Walkthrough:**
  - Create a realistic **Pilot Seeder** (`DatabaseSeeder` / `PilotSeeder`) with sample materials, suppliers, customers, job sites, rate plans, purchases, and mixed-source orders at different lifecycle stages.
  - Walk through all 5 staff roles end-to-end against the 4 daily questions from `system-analysis.md`.
- **Deployment & Backup Docs:**
  - Document production environment setup (`.env.example` updates, MySQL/PostgreSQL migration notes, storage symlink for material photos, automated DB backup schedule) and update root `README.md`.
- **Done Criteria:** All automated tests and builds pass cleanly, pilot data loads reliably, and the system is ready for staff walkthrough and deployment.

---

## Traceability Matrix (`system-analysis.md` Coverage)

| System Analysis Section | Covered On |
| --- | --- |
| §1 Purpose (4 daily questions) | Days 3, 4, 7, 8, 9 |
| §4 Proposed Roles & Audit Trail | Day 1 (and enforced Days 2–9) |
| §5 Main System Records (12 entities) | Days 1–8 |
| §6 Core Operating Rules (8 rules) | Days 1–7 |
| §7 Documents (5 document types) | Days 5, 6, 7 |
| §7 Management Reports (7 reports) | Day 9 |
| §7 Notifications | Day 8 |
| §8 Backlog Stages 1–7 | Days 1–9 |
| §8 Backlog Stage 8 (Pilot & Rollout) | Day 10 |
| §10 Open Decisions | Pre-Build Gate (Day 1) |
