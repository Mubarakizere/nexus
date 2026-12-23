<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Location;
use App\Models\StockMovement;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class LocationController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Location::query()->orderBy('name');

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('address', 'like', "%{$search}%");
            });
        }

        if ($request->filled('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $perPage = min(max((int) $request->integer('per_page', 50), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => $paginator->items(),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:30', 'unique:locations,code'],
            'name' => ['required', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $location = Location::query()->create([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'address' => $validated['address'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $this->auditLogger->log(
            action: 'location.created',
            summary: sprintf('Created location %s (%s).', $location->name, $location->code),
            auditable: $location,
            newValues: $location->only(['code', 'name', 'address', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Location created.',
            'location' => $location,
        ], 201);
    }

    public function update(Request $request, Location $location): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:30', Rule::unique('locations', 'code')->ignore($location->id)],
            'name' => ['required', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['required', 'boolean'],
        ]);

        $oldValues = $location->only(['code', 'name', 'address', 'notes', 'is_active']);

        $location->update([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'address' => $validated['address'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'is_active' => $validated['is_active'],
        ]);

        $this->auditLogger->log(
            action: 'location.updated',
            summary: sprintf('Updated location %s (%s).', $location->name, $location->code),
            auditable: $location,
            oldValues: $oldValues,
            newValues: $location->only(['code', 'name', 'address', 'notes', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Location updated.',
            'location' => $location->fresh(),
        ]);
    }

    public function destroy(Request $request, Location $location): JsonResponse
    {
        $hasHistory = $location->purchases()->exists()
            || $location->orderAllocations()->exists()
            || StockMovement::query()->where('location_id', $location->id)->exists()
            || $location->stockBalances()
                ->where(function ($q) {
                    $q->where('available_qty', '>', 0)
                        ->orWhere('damaged_qty', '>', 0)
                        ->orWhere('under_repair_qty', '>', 0)
                        ->orWhere('lost_qty', '>', 0);
                })
                ->exists();

        if ($hasHistory) {
            return response()->json([
                'message' => 'Yard has stock or purchase history and cannot be deleted. Mark it inactive instead.',
            ], 422);
        }

        $snapshot = $location->only(['code', 'name', 'address']);
        $location->delete();

        $this->auditLogger->log(
            action: 'location.deleted',
            summary: sprintf('Deleted location %s (%s).', $snapshot['name'], $snapshot['code']),
            auditable: $location,
            oldValues: $snapshot,
            request: $request,
        );

        return response()->json([
            'message' => 'Yard deleted.',
        ]);
    }
}
