<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\StockCondition;
use App\Http\Controllers\Controller;
use App\Http\Resources\StockMovementResource;
use App\Models\Location;
use App\Models\Material;
use App\Models\StockBalance;
use App\Models\StockMovement;
use App\Services\StockService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class StockController extends Controller
{
    public function __construct(private readonly StockService $stockService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = StockBalance::query()
            ->with(['material', 'location'])
            ->join('materials', 'materials.id', '=', 'stock_balances.material_id')
            ->join('locations', 'locations.id', '=', 'stock_balances.location_id')
            ->select('stock_balances.*')
            ->orderBy('materials.name')
            ->orderBy('locations.name');

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('materials.name', 'like', "%{$search}%")
                    ->orWhere('materials.code', 'like', "%{$search}%");
            });
        }

        if ($category = trim((string) $request->string('category'))) {
            $query->where('materials.category', $category);
        }

        if ($locationId = $request->integer('location_id')) {
            $query->where('stock_balances.location_id', $locationId);
        }

        if ($request->boolean('low_stock_only')) {
            $query->whereRaw('stock_balances.available_qty <= materials.low_stock_threshold');
        }

        $perPage = min(max((int) $request->integer('per_page', 30), 1), 100);
        $paginator = $query->paginate($perPage);

        $rows = array_map(function (StockBalance $balance): array {
            $material = $balance->material;
            $location = $balance->location;
            $totalTracked =
                $balance->available_qty +
                $balance->out_qty +
                $balance->damaged_qty +
                $balance->under_repair_qty +
                $balance->lost_qty;

            return [
                'id' => $balance->id,
                'material' => [
                    'id' => $material->id,
                    'code' => $material->code,
                    'name' => $material->name,
                    'category' => $material->category,
                    'unit' => $material->unit,
                    'low_stock_threshold' => (int) $material->low_stock_threshold,
                    'is_active' => (bool) $material->is_active,
                ],
                'location' => [
                    'id' => $location->id,
                    'code' => $location->code,
                    'name' => $location->name,
                ],
                'available_qty' => (int) $balance->available_qty,
                'out_qty' => (int) $balance->out_qty,
                'damaged_qty' => (int) $balance->damaged_qty,
                'under_repair_qty' => (int) $balance->under_repair_qty,
                'lost_qty' => (int) $balance->lost_qty,
                'total_qty' => $totalTracked,
                'is_low_stock' => $material->is_active && $balance->available_qty <= $material->low_stock_threshold,
                'updated_at' => $balance->updated_at?->toISOString(),
            ];
        }, $paginator->items());

        return response()->json([
            'data' => $rows,
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function recordOpening(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'material_id' => ['required', 'integer', 'exists:materials,id'],
            'location_id' => ['required', 'integer', 'exists:locations,id'],
            'condition' => ['required', Rule::enum(StockCondition::class)],
            'quantity' => ['required', 'integer', 'min:1'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $material = Material::query()->findOrFail($validated['material_id']);
        $location = Location::query()->findOrFail($validated['location_id']);
        $condition = StockCondition::from($validated['condition']);

        $balance = $this->stockService->recordOpeningStock(
            material: $material,
            location: $location,
            condition: $condition,
            quantity: (int) $validated['quantity'],
            reason: trim($validated['reason']),
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => 'Opening stock recorded.',
            'balance' => $balance,
        ], 201);
    }

    public function adjust(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'material_id' => ['required', 'integer', 'exists:materials,id'],
            'location_id' => ['required', 'integer', 'exists:locations,id'],
            'from_condition' => ['required', Rule::enum(StockCondition::class)],
            'to_condition' => ['required', Rule::enum(StockCondition::class)],
            'quantity' => ['required', 'integer', 'min:1'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $material = Material::query()->findOrFail($validated['material_id']);
        $location = Location::query()->findOrFail($validated['location_id']);

        $balance = $this->stockService->adjustCondition(
            material: $material,
            location: $location,
            from: StockCondition::from($validated['from_condition']),
            to: StockCondition::from($validated['to_condition']),
            quantity: (int) $validated['quantity'],
            reason: trim($validated['reason']),
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => 'Stock condition updated.',
            'balance' => $balance,
        ]);
    }

    public function transfer(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'material_id' => ['required', 'integer', 'exists:materials,id'],
            'from_location_id' => ['required', 'integer', 'exists:locations,id'],
            'to_location_id' => ['required', 'integer', 'exists:locations,id'],
            'quantity' => ['required', 'integer', 'min:1'],
            'reason' => ['required', 'string', 'max:255'],
        ]);

        $material = Material::query()->findOrFail($validated['material_id']);
        $fromLocation = Location::query()->findOrFail($validated['from_location_id']);
        $toLocation = Location::query()->findOrFail($validated['to_location_id']);

        $result = $this->stockService->transferBetweenLocations(
            material: $material,
            fromLocation: $fromLocation,
            toLocation: $toLocation,
            quantity: (int) $validated['quantity'],
            reason: trim($validated['reason']),
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => 'Stock transferred between yards.',
            ...$result,
        ]);
    }

    public function movements(Request $request): JsonResponse
    {
        $query = StockMovement::query()
            ->with(['material:id,code,name,unit', 'location:id,code,name', 'creator:id,name,email'])
            ->latest('id');

        if ($materialId = $request->integer('material_id')) {
            $query->where('material_id', $materialId);
        }

        if ($locationId = $request->integer('location_id')) {
            $query->where('location_id', $locationId);
        }

        if ($movementType = trim((string) $request->string('movement_type'))) {
            $query->where('movement_type', $movementType);
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('reason', 'like', "%{$search}%")
                    ->orWhereHas('material', fn ($m) => $m
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('code', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 20), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => StockMovementResource::collection($paginator->items())->resolve($request),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }
}
