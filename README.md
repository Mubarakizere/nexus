# NEXUS Frame Management System

Construction-material rental, mixed-source inventory (NEXUS-owned + supplier-rented), dispatch, returns, invoicing, alerts, and management reporting platform.

- **Specification:** [docs/system-analysis.md](./docs/system-analysis.md)
- **10-Day Delivery Roadmap:** [docs/10-day-roadmap.md](./docs/10-day-roadmap.md)
- **Deployment, Backups & UAT Guide:** [docs/deployment-and-uat.md](./docs/deployment-and-uat.md)

## Architecture

- `frontend/` — Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, ESLint
- `backend/` — Laravel 12, PHP 8.2+, Laravel Sanctum API auth, DomPDF documents, SQLite (dev) / MySQL or PostgreSQL (production)

## Local Setup & Pilot Dataset

### 1. Backend (`backend/`)

```powershell
cd backend
composer install
Copy-Item .env.example .env   # configure APP_URL, CORS_ALLOWED_ORIGINS, DB_*
php artisan key:generate
php artisan storage:link
php artisan migrate --seed
php artisan serve
```

`php artisan migrate --seed` runs `DatabaseSeeder` and `PilotSeeder` idempotently, loading starter yards, suppliers, materials (including a low-stock alert demo), rate plans, customers, job sites, active mixed-source orders, purchases, partial/full returns with damage/loss logs, final invoices (`INV-`) across ageing buckets, payments (`REC-`), and operational alerts.

Default seeded staff accounts (password: `Nexus@2026`):
- `admin@nexus.local` — Administrator (users, settings, audit logs, full access)
- `manager@nexus.local` — Manager (control center, alerts, approvals, reports)
- `sales@nexus.local` — Rental / Sales Staff (customers, sites, orders, PF- proformas, reports)
- `store@nexus.local` — Store Staff (stock adjustments, PK- packlists, dispatch `DN-`, returns `RET-`, supplier returns)
- `finance@nexus.local` — Finance Staff (final invoices `INV-`, payments `REC-`, ageing & financial reports)

### 2. Alert Engine Scheduler

For automated hourly alerts (`nexus:scan-alerts`) on a server, add Laravel's scheduler cron job:

```bash
* * * * * cd /path/to/nexus/backend && php artisan schedule:run >> /dev/null 2>&1
```

You can also run alert scans manually at any time:

```powershell
php artisan nexus:scan-alerts
```

### 3. Frontend (`frontend/`)

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local   # sets NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) (`/` hosts the public showcase website; `/login` opens the ERP).

## Verification Commands

```powershell
# Full backend feature & E2E UAT suite
cd backend
php artisan test

# Frontend lint & production build
cd frontend
npm run lint
npm run build
```

For production database migration, storage symlink/backups, CORS configuration, and the 5-role UAT walkthrough checklist, see [docs/deployment-and-uat.md](./docs/deployment-and-uat.md).
