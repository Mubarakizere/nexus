# NEXUS Frame Management System

Construction-material rental, mixed-source inventory (NEXUS-owned + supplier-rented), dispatch, returns, invoicing, and reporting platform.

- **Specification:** [docs/system-analysis.md](./docs/system-analysis.md)
- **Implementation Plan:** [docs/10-day-roadmap.md](./docs/10-day-roadmap.md)

## Architecture

- `frontend/` — Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, ESLint
- `backend/` — Laravel 12, PHP 8.2, Laravel Sanctum API auth, SQLite (development)

## Setup & Run

### 1. Backend (`backend/`)

```powershell
cd backend
composer install
Copy-Item .env.example .env   # if .env does not exist yet
php artisan key:generate
php artisan storage:link
php artisan migrate --seed
php artisan serve
```

Default seeded staff accounts (password: `Nexus@2026`):
- `admin@nexus.local` (Administrator)
- `manager@nexus.local` (Manager)
- `sales@nexus.local` (Rental / Sales Staff)
- `store@nexus.local` (Store Staff)
- `finance@nexus.local` (Finance Staff)

### 2. Frontend (`frontend/`)

```powershell
cd frontend
npm install
Copy-Item .env.example .env.local   # optional; defaults to http://127.0.0.1:8000/api/v1
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Verification Commands

```powershell
# Backend tests
cd backend
php artisan test

# Frontend lint & build
cd frontend
npm run lint
npm run build
```
