# Production Deployment, Backups & Staff UAT Guide

This guide prepares **NEXUS Frame Management System** for production hosting, automated backups, and end-to-end staff User Acceptance Testing (UAT).

---

## 1. Production Environment Checklist

### Backend (`backend/.env`)

1. Set production application mode and URLs:
   ```env
   APP_ENV=production
   APP_DEBUG=false
   APP_URL=https://api.nexuscontractors.rw
   CORS_ALLOWED_ORIGINS=https://erp.nexuscontractors.rw
   ```
2. Configure MySQL or PostgreSQL instead of SQLite:
   ```env
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=nexus_rental
   DB_USERNAME=nexus_user
   DB_PASSWORD=STRONG_SECRET
   ```
3. Run installation, storage symlink (required for material photos, logos, stamps, signatures, and receiver delivery signatures), migrations, and caches:
   ```bash
   cd backend
   composer install --no-dev --optimize-autoloader
   php artisan key:generate --force
   php artisan storage:link
   php artisan migrate --force
   # Optional starter/pilot data for staging UAT only (skip on empty live prod or seed accounts separately):
   php artisan db:seed --force
   php artisan config:cache
   php artisan route:cache
   php artisan view:cache
   ```
4. Configure Email (SMTP) & WhatsApp directly from **Company Settings (`/settings/company`)** as Administrator (credentials are encrypted in `company_settings`) or keep fallback `MAIL_*` env settings.

### Frontend (`frontend/.env.local` / Build Environment)

1. Point the frontend API client to the production Laravel API:
   ```env
   NEXT_PUBLIC_API_URL=https://api.nexuscontractors.rw/api/v1
   ```
2. Build and serve cleanly:
   ```bash
   cd frontend
   npm ci
   npm run lint
   npm run build
   npm run start
   ```

---

## 2. Scheduled Alert Engine & Background Jobs

NEXUS registers `nexus:scan-alerts` (`app/Console/Commands/ScanOperationalAlertsCommand.php`) hourly in `routes/console.php`. Configure one cron entry on the server:

```cron
* * * * * cd /var/www/nexus/backend && php artisan schedule:run >> /dev/null 2>&1
```

This keeps unread alerts updated across:
- Upcoming (48h) and overdue customer returns
- Upcoming (48h) and overdue supplier rental return deadlines
- Upcoming (72h) and overdue `INV-` payment due dates
- Low owned stock (`available_qty <= low_stock_threshold`)
- Damage/under-repair/lost items logged during returns (also dispatched immediately upon inspection save)

---

## 3. Automated Database & Media Backups

Back up **both** the database and `backend/storage/app/public/` (logos, stamps, signatures, material images, receiver delivery signatures).

### Daily MySQL + Media Backup Script (`/usr/local/bin/nexus-backup.sh`)

```bash
#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/var/backups/nexus"
STAMP="$(date +%F_%H-%M)"
mkdir -p "$BACKUP_DIR"

# 1. Database dump (MySQL; replace with pg_dump for PostgreSQL or sqlite3 .backup for SQLite)
mysqldump --single-transaction --routines -h 127.0.0.1 -u nexus_user -p"$NEXUS_DB_PASSWORD" nexus_rental \
  | gzip > "$BACKUP_DIR/nexus-db-$STAMP.sql.gz"

# 2. Uploaded branding & equipment photos
tar -czf "$BACKUP_DIR/nexus-storage-$STAMP.tar.gz" -C /var/www/nexus/backend/storage/app public

# Retain last 30 days
find "$BACKUP_DIR" -type f -mtime +30 -delete
```

Schedule daily at `02:00`:

```cron
0 2 * * * NEXUS_DB_PASSWORD='...' /usr/local/bin/nexus-backup.sh >> /var/log/nexus-backup.log 2>&1
```

---

## 4. Staff UAT Walkthrough Checklist (All 5 Roles & 4 Daily Questions)

Default staging/pilot password for seeded accounts: `Nexus@2026`. Change all staff passwords before production rollout.

| Step | Role | Account | Action & Expected Outcome | Daily Question Answered |
| --- | --- | --- | --- | --- |
| 1 | **Admin** | `admin@nexus.local` | Upload Logo, Stamp, Authorized Signature & multiple Payment Accounts in `/settings/company`. Verify staff roles in `/settings/users`. | Governance & Branding |
| 2 | **Sales** | `sales@nexus.local` | Check date-range stock in `/rates?tab=availability`, create/confirm a mixed-source rental order in `/orders`, preview & issue `PF-` Proforma Agreement. Verify `INV-` billing & supplier cost totals are restricted appropriately. | **Q1** (Availability) & **Q2** (Owned vs. Supplier) |
| 3 | **Store** | `store@nexus.local` | Open `/dispatch` / order, issue price-free Packlist (`PK-`), log partial Dispatch & Delivery Note (`DN-` with equipment photos & signature). Verify **no prices** appear on `PK-` or `DN-`. In `/returns`, record partial/full Return Inspection (`RET-`) and mark supplier return units. | **Q3** (Sent out & due back) |
| 4 | **Finance** | `finance@nexus.local` | Open `/invoices`, issue Final Invoice (`INV-`) verifying late fees + repair/loss charges + VAT - deposits, record partial & full payments (`REC-`), download PDF, Email & WhatsApp share links. | **Q4** (Charged, paid, balance) |
| 5 | **Manager** | `manager@nexus.local` | Click **Notification Bell** & `/control` Control Center (`Scan Alerts`, inspect `Return Deadlines`, `Supplier Obligations`, `Billing & Exceptions`). Open `/reports`, inspect all 7 Management Reports, test filters, Print, and Download CSV. | **Q1–Q4** Executive Oversight |
| 6 | **Admin** | `admin@nexus.local` | Review `/settings/audit-logs` verifying full attribution across orders, dispatches, returns, invoices, payments, scans, and report exports. | Audit Accountability |
