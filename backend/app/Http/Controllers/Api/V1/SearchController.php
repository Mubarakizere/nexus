<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Dispatch;
use App\Models\Invoice;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\Payment;
use App\Models\Purchase;
use App\Models\RatePlan;
use App\Models\RentalOrder;
use App\Models\ReturnInspection;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SearchController extends Controller
{
    private const PER_GROUP_LIMIT = 5;

    public function __invoke(Request $request): JsonResponse
    {
        $query = trim((string) $request->string('q'));

        if ($query === '') {
            return response()->json([
                'query' => '',
                'total' => 0,
                'groups' => [],
            ]);
        }

        /** @var User $user */
        $user = $request->user();
        $groups = [];

        $canViewCatalogueOrStock =
            $user->hasPermission('manage_catalogue') ||
            $user->hasPermission('view_catalogue') ||
            $user->hasPermission('manage_stock') ||
            $user->hasPermission('view_stock');

        if ($canViewCatalogueOrStock) {
            $materials = Material::query()
                ->with('stockBalances')
                ->where(function ($q) use ($query) {
                    $q->where('code', 'like', "%{$query}%")
                        ->orWhere('name', 'like', "%{$query}%")
                        ->orWhere('category', 'like', "%{$query}%")
                        ->orWhere('specifications', 'like', "%{$query}%");
                })
                ->orderBy('name')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (Material $m) => [
                    'id' => $m->id,
                    'title' => $m->name,
                    'subtitle' => sprintf('%s · %s', $m->code, $m->category),
                    'meta' => sprintf('%d %s', (int) $m->stockBalances->sum('available_qty'), $m->unit),
                    'href' => '/inventory?tab=catalogue',
                ])
                ->all();

            if ($materials !== []) {
                $groups[] = ['key' => 'materials', 'label' => 'Materials', 'items' => $materials];
            }

            $categories = MaterialCategory::query()
                ->withCount('materials')
                ->where(function ($q) use ($query) {
                    $q->where('name', 'like', "%{$query}%")
                        ->orWhere('description', 'like', "%{$query}%");
                })
                ->orderBy('name')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (MaterialCategory $c) => [
                    'id' => $c->id,
                    'title' => $c->name,
                    'subtitle' => $c->description ?: 'Material category',
                    'meta' => sprintf('%d items', $c->materials_count),
                    'href' => '/inventory?tab=categories',
                ])
                ->all();

            if ($categories !== []) {
                $groups[] = ['key' => 'categories', 'label' => 'Categories', 'items' => $categories];
            }

            $suppliers = Supplier::query()
                ->where(function ($q) use ($query) {
                    $q->where('name', 'like', "%{$query}%")
                        ->orWhere('contact_person', 'like', "%{$query}%")
                        ->orWhere('phone', 'like', "%{$query}%")
                        ->orWhere('email', 'like', "%{$query}%");
                })
                ->orderBy('name')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (Supplier $s) => [
                    'id' => $s->id,
                    'title' => $s->name,
                    'subtitle' => collect([$s->contact_person, $s->phone])->filter()->implode(' · ') ?: 'Supplier',
                    'meta' => $s->is_active ? 'Active' : 'Inactive',
                    'href' => '/suppliers?tab=suppliers',
                ])
                ->all();

            if ($suppliers !== []) {
                $groups[] = ['key' => 'suppliers', 'label' => 'Suppliers', 'items' => $suppliers];
            }

            $locations = Location::query()
                ->where(function ($q) use ($query) {
                    $q->where('code', 'like', "%{$query}%")
                        ->orWhere('name', 'like', "%{$query}%")
                        ->orWhere('address', 'like', "%{$query}%");
                })
                ->orderBy('name')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (Location $l) => [
                    'id' => $l->id,
                    'title' => $l->name,
                    'subtitle' => collect([$l->code, $l->address])->filter()->implode(' · '),
                    'meta' => $l->is_active ? 'Active' : 'Inactive',
                    'href' => '/suppliers?tab=locations',
                ])
                ->all();

            if ($locations !== []) {
                $groups[] = ['key' => 'locations', 'label' => 'Yards', 'items' => $locations];
            }

            $movements = StockMovement::query()
                ->with(['material:id,code,name,unit', 'location:id,name'])
                ->where(function ($q) use ($query) {
                    $q->where('reason', 'like', "%{$query}%")
                        ->orWhere('movement_type', 'like', "%{$query}%")
                        ->orWhereHas('material', fn ($m) => $m
                            ->where('name', 'like', "%{$query}%")
                            ->orWhere('code', 'like', "%{$query}%"));
                })
                ->latest('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (StockMovement $mv) => [
                    'id' => $mv->id,
                    'title' => sprintf('%s (%s)', $mv->material->name, $mv->movement_type->label()),
                    'subtitle' => $mv->reason ?: $mv->location->name,
                    'meta' => sprintf('%d %s', $mv->quantity, $mv->material->unit),
                    'href' => '/inventory?tab=movements',
                ])
                ->all();

            if ($movements !== []) {
                $groups[] = ['key' => 'movements', 'label' => 'Movements', 'items' => $movements];
            }
        }

        if ($user->hasPermission('manage_stock') || $user->hasPermission('manage_invoices')) {
            $purchases = Purchase::query()
                ->with(['supplier:id,name', 'location:id,name'])
                ->where(function ($q) use ($query) {
                    $q->where('reference_no', 'like', "%{$query}%")
                        ->orWhere('notes', 'like', "%{$query}%")
                        ->orWhereHas('supplier', fn ($s) => $s->where('name', 'like', "%{$query}%"));
                })
                ->latest('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (Purchase $p) => [
                    'id' => $p->id,
                    'title' => $p->reference_no,
                    'subtitle' => sprintf('%s · %s', $p->supplier->name, $p->location->name),
                    'meta' => sprintf('%s %s', number_format($p->total_cost), $p->currency),
                    'href' => '/inventory?tab=purchases',
                ])
                ->all();

            if ($purchases !== []) {
                $groups[] = ['key' => 'purchases', 'label' => 'Purchases', 'items' => $purchases];
            }
        }

        if ($user->hasPermission('manage_customers') || $user->hasPermission('manage_orders') || $user->hasPermission('view_orders')) {
            $customers = Customer::query()
                ->withCount('jobSites')
                ->where(function ($q) use ($query) {
                    $q->where('name', 'like', "%{$query}%")
                        ->orWhere('contact_person', 'like', "%{$query}%")
                        ->orWhere('phone', 'like', "%{$query}%")
                        ->orWhere('email', 'like', "%{$query}%");
                })
                ->orderBy('name')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (Customer $c) => [
                    'id' => $c->id,
                    'title' => $c->name,
                    'subtitle' => collect([$c->contact_person, $c->phone])->filter()->implode(' · ') ?: 'Customer',
                    'meta' => sprintf('%d sites', $c->job_sites_count),
                    'href' => '/customers',
                ])
                ->all();

            if ($customers !== []) {
                $groups[] = ['key' => 'customers', 'label' => 'Customers', 'items' => $customers];
            }

            $jobSites = JobSite::query()
                ->with('customer:id,name')
                ->where(function ($q) use ($query) {
                    $q->where('site_name', 'like', "%{$query}%")
                        ->orWhere('address', 'like', "%{$query}%")
                        ->orWhere('site_contact', 'like', "%{$query}%");
                })
                ->orderBy('site_name')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (JobSite $js) => [
                    'id' => $js->id,
                    'title' => $js->site_name,
                    'subtitle' => $js->customer?->name ?: 'Job site',
                    'meta' => $js->is_active ? 'Active' : 'Inactive',
                    'href' => '/customers',
                ])
                ->all();

            if ($jobSites !== []) {
                $groups[] = ['key' => 'job_sites', 'label' => 'Job Sites', 'items' => $jobSites];
            }
        }

        if ($canViewCatalogueOrStock || $user->hasPermission('manage_orders') || $user->hasPermission('view_orders')) {
            $ratePlans = RatePlan::query()
                ->with('material:id,code,name,unit')
                ->where(function ($q) use ($query) {
                    $q->where('name', 'like', "%{$query}%")
                        ->orWhere('period_type', 'like', "%{$query}%")
                        ->orWhereHas('material', fn ($m) => $m
                            ->where('name', 'like', "%{$query}%")
                            ->orWhere('code', 'like', "%{$query}%"));
                })
                ->orderBy('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (RatePlan $rp) => [
                    'id' => $rp->id,
                    'title' => $rp->material?->name ?? 'Rate plan',
                    'subtitle' => sprintf('%s · %s', $rp->period_type->label(), $rp->name ?: ($rp->applicable_unit ?: ($rp->material?->unit ?? 'Unit'))),
                    'meta' => sprintf('%s %s', number_format($rp->rate_amount), $rp->currency),
                    'href' => '/rates',
                ])
                ->all();

            if ($ratePlans !== []) {
                $groups[] = ['key' => 'rate_plans', 'label' => 'Rate Plans', 'items' => $ratePlans];
            }
        }

        if ($user->hasPermission('manage_orders') || $user->hasPermission('view_orders')) {
            $orders = RentalOrder::query()
                ->with(['customer:id,name', 'jobSite:id,site_name'])
                ->where(function ($q) use ($query) {
                    $q->where('order_number', 'like', "%{$query}%")
                        ->orWhere('proforma_number', 'like', "%{$query}%")
                        ->orWhere('packlist_number', 'like', "%{$query}%")
                        ->orWhere('notes', 'like', "%{$query}%")
                        ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$query}%"))
                        ->orWhereHas('jobSite', fn ($js) => $js->where('site_name', 'like', "%{$query}%"));
                })
                ->latest('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (RentalOrder $order) => [
                    'id' => $order->id,
                    'title' => $order->order_number,
                    'subtitle' => collect([
                        $order->proforma_number,
                        $order->packlist_number,
                        $order->customer?->name,
                        $order->jobSite?->site_name,
                        $order->is_mixed_source ? 'Mixed' : null,
                    ])->filter()->implode(' · '),
                    'meta' => $order->status->label(),
                    'href' => '/orders',
                ])
                ->all();

            if ($orders !== []) {
                $groups[] = ['key' => 'rental_orders', 'label' => 'Orders', 'items' => $orders];
            }

            if ($user->hasPermission('manage_orders') || $user->hasPermission('manage_invoices')) {
                $proformas = RentalOrder::query()
                    ->with(['customer:id,name', 'jobSite:id,site_name'])
                    ->whereNotNull('proforma_number')
                    ->where(function ($q) use ($query) {
                        $q->where('proforma_number', 'like', "%{$query}%")
                            ->orWhere('order_number', 'like', "%{$query}%")
                            ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$query}%"));
                    })
                    ->latest('proforma_issued_at')
                    ->limit(self::PER_GROUP_LIMIT)
                    ->get()
                    ->map(fn (RentalOrder $order) => [
                        'id' => $order->id,
                        'title' => (string) $order->proforma_number,
                        'subtitle' => collect([
                            $order->order_number,
                            $order->customer?->name,
                            $order->jobSite?->site_name,
                        ])->filter()->implode(' · '),
                        'meta' => sprintf('%s %s', number_format($order->total_amount), $order->currency),
                        'href' => '/invoices',
                    ])
                    ->all();

                if ($proformas !== []) {
                    $groups[] = ['key' => 'proformas', 'label' => 'Invoices & Proformas', 'items' => $proformas];
                }
            }

            $dispatches = Dispatch::query()
                ->with(['rentalOrder:id,order_number,customer_id', 'rentalOrder.customer:id,name'])
                ->where(function ($q) use ($query) {
                    $q->where('dispatch_number', 'like', "%{$query}%")
                        ->orWhere('delivery_note_number', 'like', "%{$query}%")
                        ->orWhere('driver_name', 'like', "%{$query}%")
                        ->orWhere('vehicle_plate', 'like', "%{$query}%");
                })
                ->latest('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (Dispatch $d) => [
                    'id' => $d->id,
                    'title' => sprintf('%s · %s', $d->delivery_note_number, $d->dispatch_number),
                    'subtitle' => collect([
                        $d->rentalOrder?->order_number,
                        $d->rentalOrder?->customer?->name,
                        $d->driver_name,
                    ])->filter()->implode(' · '),
                    'meta' => $d->dispatch_date?->format('Y-m-d') ?? '',
                    'href' => '/dispatch',
                ])
                ->all();

            if ($dispatches !== []) {
                $groups[] = ['key' => 'dispatches', 'label' => 'Dispatches', 'items' => $dispatches];
            }

            $returns = ReturnInspection::query()
                ->with(['rentalOrder:id,order_number,customer_id', 'rentalOrder.customer:id,name'])
                ->where(function ($q) use ($query) {
                    $q->where('return_number', 'like', "%{$query}%")
                        ->orWhere('notes', 'like', "%{$query}%")
                        ->orWhereHas('rentalOrder', fn ($ro) => $ro
                            ->where('order_number', 'like', "%{$query}%")
                            ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$query}%")));
                })
                ->latest('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (ReturnInspection $ri) => [
                    'id' => $ri->id,
                    'title' => $ri->return_number,
                    'subtitle' => collect([
                        $ri->rentalOrder?->order_number,
                        $ri->rentalOrder?->customer?->name,
                    ])->filter()->implode(' · '),
                    'meta' => $ri->return_date?->format('Y-m-d') ?? '',
                    'href' => '/returns',
                ])
                ->all();

            if ($returns !== []) {
                $groups[] = ['key' => 'return_inspections', 'label' => 'Return Inspections', 'items' => $returns];
            }
        }

        if ($user->hasPermission('manage_invoices')) {
            $invoices = Invoice::query()
                ->with(['customer:id,name', 'rentalOrder:id,order_number'])
                ->where(function ($q) use ($query) {
                    $q->where('invoice_number', 'like', "%{$query}%")
                        ->orWhere('notes', 'like', "%{$query}%")
                        ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$query}%"))
                        ->orWhereHas('rentalOrder', fn ($ro) => $ro->where('order_number', 'like', "%{$query}%"));
                })
                ->latest('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (Invoice $inv) => [
                    'id' => $inv->id,
                    'title' => $inv->invoice_number,
                    'subtitle' => collect([
                        $inv->rentalOrder?->order_number,
                        $inv->customer?->name,
                    ])->filter()->implode(' · '),
                    'meta' => sprintf('Bal: %s %s', number_format($inv->balance_due), $inv->currency),
                    'href' => '/invoices',
                ])
                ->all();

            if ($invoices !== []) {
                $groups[] = ['key' => 'invoices', 'label' => 'Final Invoices', 'items' => $invoices];
            }

            $payments = Payment::query()
                ->with(['customer:id,name', 'invoice:id,invoice_number,currency'])
                ->where(function ($q) use ($query) {
                    $q->where('receipt_number', 'like', "%{$query}%")
                        ->orWhere('reference_no', 'like', "%{$query}%")
                        ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$query}%"))
                        ->orWhereHas('invoice', fn ($inv) => $inv->where('invoice_number', 'like', "%{$query}%"));
                })
                ->latest('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (Payment $pay) => [
                    'id' => $pay->id,
                    'title' => $pay->receipt_number,
                    'subtitle' => collect([
                        $pay->invoice?->invoice_number,
                        $pay->customer?->name,
                        $pay->payment_method->label(),
                    ])->filter()->implode(' · '),
                    'meta' => sprintf('%s %s', number_format($pay->amount), $pay->invoice?->currency ?? 'RWF'),
                    'href' => '/invoices',
                ])
                ->all();

            if ($payments !== []) {
                $groups[] = ['key' => 'payments', 'label' => 'Payment Receipts', 'items' => $payments];
            }
        }

        if ($user->hasPermission('manage_users')) {
            $users = User::query()
                ->where(function ($q) use ($query) {
                    $q->where('name', 'like', "%{$query}%")
                        ->orWhere('email', 'like', "%{$query}%")
                        ->orWhere('phone', 'like', "%{$query}%");
                })
                ->orderBy('name')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (User $u) => [
                    'id' => $u->id,
                    'title' => $u->name,
                    'subtitle' => $u->email,
                    'meta' => $u->role->label(),
                    'href' => '/settings/users',
                ])
                ->all();

            if ($users !== []) {
                $groups[] = ['key' => 'users', 'label' => 'Users', 'items' => $users];
            }
        }

        if ($user->hasPermission('view_audit_logs')) {
            $auditLogs = AuditLog::query()
                ->where(function ($q) use ($query) {
                    $q->where('action', 'like', "%{$query}%")
                        ->orWhere('summary', 'like', "%{$query}%");
                })
                ->latest('id')
                ->limit(self::PER_GROUP_LIMIT)
                ->get()
                ->map(fn (AuditLog $log) => [
                    'id' => $log->id,
                    'title' => $log->summary,
                    'subtitle' => $log->action,
                    'meta' => $log->created_at?->format('Y-m-d') ?? '',
                    'href' => '/settings/audit-logs',
                ])
                ->all();

            if ($auditLogs !== []) {
                $groups[] = ['key' => 'audit_logs', 'label' => 'Audit Log', 'items' => $auditLogs];
            }
        }

        $total = array_sum(array_map(fn ($g) => count($g['items']), $groups));

        return response()->json([
            'query' => $query,
            'total' => $total,
            'groups' => $groups,
        ]);
    }
}
