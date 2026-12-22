<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\Purchase;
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
