# NEXUS Frame Management System

## System analysis and first development backlog

**Status:** Working baseline for requirements and implementation  
**Source basis:** The five-slide NEXUS FRAME MANAGEMENT SYSTEM presentation shown in this session and the owner’s clarifications. The budget figures on the final slide are excluded as requested.

## 1. Purpose

NEXUS needs one system to manage construction-material rentals from a customer request through delivery, return, invoicing and payment. An order can use NEXUS-owned stock, materials rented from a supplier for that customer’s job, or a combination of both. Materials NEXUS purchases become NEXUS-owned stock.

The system should help staff answer four daily questions:

1. What materials are available for the dates a customer needs?
2. Which materials are NEXUS-owned and which are rented from a supplier?
3. What has been sent to each job, and what is due back?
4. What has been charged, paid, or remains outstanding?

## 2. Agreed scope

The first release should cover:

- Customers, job sites, suppliers, users and material catalogue.
- NEXUS-owned inventory, purchased stock receiving, stock movement and item condition.
- Supplier-rented quantities attached to a customer job, including supplier cost and supplier return date.
- Rental orders that can combine NEXUS-owned and supplier-rented quantities.
- Availability checks for requested rental dates.
- Daily, weekly, monthly and custom rental rates.
- Proforma invoices, packlists without prices, delivery notes and return/closing reports.
- Dispatch, expected and actual return dates, partial returns, missing or damaged items.
- Final invoices, payment records and outstanding balances.
- Management overview, period reports and operational notifications.

The management view is an operational control area for orders, packlists, proforma invoices, return dates and related issues. Staff roles and permissions still need to be defined.

The presentation’s quoted development, hosting and local-system prices are outside this system analysis.

## 3. Main workflow

```mermaid
flowchart TD
    A[Customer request and job site] --> B[Select materials, quantities and rental dates]
    B --> C[Check availability across the requested date range]
    C --> D{Enough NEXUS-owned stock?}
    D -->|Yes| E[Allocate owned stock]
    D -->|No or partial| F[Record supplier-rented shortfall]
    F --> G[Track supplier, cost and supplier return deadline]
    E --> H[Combine allocations into one customer order]
    G --> H
    H --> I[Set rate period and prepare proforma invoice]
    I --> J[Prepare packlist without prices and delivery note]
    J --> K[Dispatch materials and record driver, vehicle and destination]
    K --> L[Track customer return date and send reminders]
    L --> M[Inspect returns and record quantities and condition]
    M --> N[Closing report for returned, missing or damaged items]
    N --> O[Final invoice, payment and balance tracking]
    O --> P[Management reports and dashboard]
```

## 4. Roles to plan for

These are proposed starting roles. We can combine or rename them to match the actual team.

| Role | Main work |
| --- | --- |
| Administrator | Set up company details, users, permissions, catalogue and rate rules. |
| Manager | Oversee orders, documents, due dates, sourcing and exceptions. |
| Rental or sales staff | Register customers and jobs, prepare rental orders and proforma invoices. |
| Store staff | Check stock, prepare packlists, dispatch items and record returns. |
| Finance staff | Issue invoices, record payments and follow outstanding balances. |

The system should record who creates or changes orders, rates, stock movements, returns and payment records.

## 5. Main system records

| Record | Information it needs |
| --- | --- |
| Material | Code, name, category, specifications, photo, unit, optional weight and active status. |
| Stock source | NEXUS-owned stock or a supplier-rented quantity; supplier-owned quantities remain linked to the supplier and customer job. |
| Stock movement | Material, quantity, source, location, date, reason and staff member. |
| Rate plan | Daily, weekly, monthly or custom rate, currency, effective dates and applicable unit. |
| Customer and job | Customer contact details, job/site address and related orders. |
| Supplier | Contact details, supplier rental cost and supplier terms when provided. |
| Rental order | Customer, job site, requested dates, status, rate selection, charges and notes. |
| Order allocation | Material, quantity and whether the quantity comes from NEXUS stock or a supplier. One material line may have multiple allocations. |
| Dispatch and delivery | Actual dispatch date, delivered quantities, destination, driver contact and vehicle plate. |
| Return inspection | Actual return date, returned quantities, condition, missing items, damage and notes. |
| Invoice and payment | Document number, amounts, due date, payments, balance and status. |
| Notification and activity | Event, recipient, date, read status and the related order or document. |

## 6. Core operating rules

1. **Availability is date-based.** The check must account for stock already reserved or out on another rental during the requested dates. Damaged, lost, under-repair or otherwise unavailable quantities cannot be allocated.
2. **Track ownership separately from material type.** The same material type can have NEXUS-owned and supplier-rented quantities. A rental order can use both, while the customer receives one consolidated packlist.
3. **Purchased materials enter owned stock.** Receiving a purchase increases NEXUS-owned inventory and records the purchase cost and date.
4. **Supplier rentals have their own deadlines and costs.** The system tracks when supplier materials must be returned and the amount owed to the supplier, separately from the customer’s return date and rental charge.
5. **Rates are selectable and preserved per order.** Support daily, weekly, monthly and custom rates. Save the selected rate and calculation on the order so later rate changes do not rewrite old documents.
6. **Keep operational and financial documents clear.** A packlist shows materials and quantities without prices. A delivery note confirms what physically went to a job. Invoices show charges and balances.
7. **Returns close the stock loop.** Compare dispatched and returned quantities, capture partial returns, and identify lost or damaged items for follow-up and possible charges.
8. **Keep an audit trail.** Record important changes with the user and timestamp, especially stock, order status, rates, return condition and payments.

## 7. Documents, reports and alerts

### Documents

- **Proforma invoice:** Proposed rental charges and terms before dispatch.
- **Packlist:** Material names, pictures/specifications and quantities; no prices.
- **Delivery note:** Materials dispatched, destination, dispatch date, driver and vehicle details, and receiver acknowledgement if required.
- **Return/closing report:** Quantities dispatched and returned, condition, losses, damage and notes.
- **Final invoice and receipt:** Final charges, payments received and outstanding balance.

### Management reports

- Rentals and revenue by selected period.
- Customer rental history and balances.
- Upcoming and overdue customer returns.
- Stock available, reserved, out, damaged and lost.
- Owned versus supplier-rented quantities and supplier costs.
- Payment status and ageing of outstanding invoices.
- Lost or damaged materials by period and job.

### Notifications

Start with in-system alerts for upcoming or overdue customer returns, supplier return deadlines, payment due dates, low stock, and missing or damaged items. Notification recipients and channels such as email or WhatsApp can be selected during requirements review.

## 8. First development backlog

Build in vertical steps so each stage provides something staff can review and use.

1. **Project foundation:** Replace the starter screen with the NEXUS application shell, navigation, sign-in plan, user roles and company settings.
2. **Materials and stock:** Create the material catalogue, suppliers, owned stock, stock receiving for purchases, locations, conditions and movement history.
3. **Customers and rental orders:** Add customers and job sites, date-based availability, order statuses, and rate options for daily, weekly, monthly and custom periods.
4. **Mixed sourcing:** Allocate each order line between owned inventory and supplier-rented quantities; track supplier cost and deadline.
5. **Rental documents and dispatch:** Generate proforma invoices, price-free packlists and delivery notes; record dispatch details.
6. **Returns and accounts:** Record partial/full returns, damage/loss, closing reports, final invoices and payments.
7. **Management, reports and alerts:** Add the management control view, period reports, payment/return alerts and dashboard summaries.
8. **Pilot and rollout:** Enter a small set of real materials and customers, walk through real rental cases with staff, correct gaps and prepare the chosen hosting and backup setup.

## 9. Existing project starting point

The repository already has a separate Next.js frontend and Laravel backend. The frontend is still the default starter page. The Laravel backend is a new application with a default user table and a welcome-page route; rental APIs, authentication flow and business tables have not been added yet. Laravel is currently configured to use SQLite for development.

This means we can build within the existing structure, but we need to define the frontend/backend connection and production database as part of the technical setup. The hosting decision can follow the operational requirements and internet reliability.

## 10. Decisions to settle while implementing

These details do not prevent us from starting the catalogue and stock foundation. We should confirm them before locking invoice calculations and permissions:

- Whether custom rates mean a negotiated fixed total or a custom number of rental days.
- How to charge partial weeks/months, extensions, late returns and early returns.
- Whether orders use deposits, delivery charges, damage/loss charges, discounts or taxes.
- When stock becomes reserved: on quote, proforma issue, customer confirmation or manager approval.
- Whether supplier materials are delivered directly to the customer or handled through NEXUS.
- Company currency, tax/document details and invoice numbering format.
- Exact staff roles, approval rights, notification recipients and channels.
- Number of work locations, internet/offline needs and preferred hosted or local operation.

## 11. Recommended next implementation slice

Begin with the project foundation and materials/stock because every rental, document and report depends on a reliable material catalogue and accurate stock availability. Then build a sample rental order that combines NEXUS-owned and supplier-rented quantities before expanding into document generation and accounting.
