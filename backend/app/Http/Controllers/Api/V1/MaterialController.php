<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\MaterialResource;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class MaterialController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Material::query()
            ->with(['stockBalances', 'materialCategory'])
            ->orderBy('name');

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('category', 'like', "%{$search}%")
                    ->orWhere('specifications', 'like', "%{$search}%");
            });
        }

        if ($categoryId = $request->integer('category_id')) {
            $query->where('category_id', $categoryId);
        } elseif ($category = trim((string) $request->string('category'))) {
            $query->where('category', $category);
        }

        if ($request->filled('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $perPage = min(max((int) $request->integer('per_page', 30), 1), 100);
        $paginator = $query->paginate($perPage);

        $categories = MaterialCategory::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name']);

        return response()->json([
            'data' => MaterialResource::collection($paginator->items())->resolve($request),
            'categories' => $categories,
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function show(Request $request, Material $material): JsonResponse
    {
        $material->load(['stockBalances.location']);

        return response()->json([
            'material' => MaterialResource::make($material)->resolve($request),
            'balances_by_location' => $material->stockBalances->map(fn ($balance) => [
                'location_id' => $balance->location_id,
                'location_code' => $balance->location->code,
                'location_name' => $balance->location->name,
                'available_qty' => $balance->available_qty,
                'damaged_qty' => $balance->damaged_qty,
                'under_repair_qty' => $balance->under_repair_qty,
                'lost_qty' => $balance->lost_qty,
            ])->values(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:50', 'unique:materials,code'],
            'name' => ['required', 'string', 'max:255'],
            'category_id' => ['required_without:category', 'nullable', 'integer', 'exists:material_categories,id'],
            'category' => ['required_without:category_id', 'nullable', 'string', 'max:80'],
            'specifications' => ['nullable', 'string', 'max:2000'],
            'unit' => ['required', 'string', 'max:40'],
            'weight_kg' => ['nullable', 'numeric', 'min:0', 'max:999999'],
            'low_stock_threshold' => ['sometimes', 'integer', 'min:0', 'max:1000000'],
            'replacement_value' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'is_active' => ['sometimes', 'boolean'],
            'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $categoryRecord = $this->resolveCategory($validated);

        $photoPath = $request->hasFile('photo')
            ? $request->file('photo')->store('materials', 'public')
            : null;

        $material = Material::query()->create([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'category_id' => $categoryRecord->id,
            'category' => $categoryRecord->name,
            'specifications' => $validated['specifications'] ?? null,
            'unit' => trim($validated['unit']),
            'weight_kg' => $validated['weight_kg'] ?? null,
            'photo_path' => $photoPath,
            'low_stock_threshold' => $validated['low_stock_threshold'] ?? 10,
            'replacement_value' => $validated['replacement_value'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $material->load(['stockBalances', 'materialCategory']);

        $this->auditLogger->log(
            action: 'material.created',
            summary: sprintf('Created material %s (%s).', $material->name, $material->code),
            auditable: $material,
            newValues: $material->only([
                'code', 'name', 'category_id', 'category', 'unit', 'weight_kg', 'low_stock_threshold', 'is_active',
            ]),
            request: $request,
        );

        return response()->json([
            'message' => 'Material created.',
            'material' => MaterialResource::make($material)->resolve($request),
        ], 201);
    }

    public function update(Request $request, Material $material): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required', 'string', 'max:50', Rule::unique('materials', 'code')->ignore($material->id)],
            'name' => ['required', 'string', 'max:255'],
            'category_id' => ['required_without:category', 'nullable', 'integer', 'exists:material_categories,id'],
            'category' => ['required_without:category_id', 'nullable', 'string', 'max:80'],
            'specifications' => ['nullable', 'string', 'max:2000'],
            'unit' => ['required', 'string', 'max:40'],
            'weight_kg' => ['nullable', 'numeric', 'min:0', 'max:999999'],
            'low_stock_threshold' => ['required', 'integer', 'min:0', 'max:1000000'],
            'replacement_value' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'is_active' => ['required', 'boolean'],
        ]);

        $categoryRecord = $this->resolveCategory($validated);

        $oldValues = $material->only([
            'code', 'name', 'category_id', 'category', 'specifications', 'unit', 'weight_kg', 'low_stock_threshold', 'is_active',
        ]);

        $material->update([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'category_id' => $categoryRecord->id,
            'category' => $categoryRecord->name,
            'specifications' => $validated['specifications'] ?? null,
            'unit' => trim($validated['unit']),
            'weight_kg' => $validated['weight_kg'] ?? null,
            'low_stock_threshold' => $validated['low_stock_threshold'],
            'replacement_value' => $validated['replacement_value'] ?? null,
            'is_active' => $validated['is_active'],
        ]);

        $material->load(['stockBalances', 'materialCategory']);

        $this->auditLogger->log(
            action: 'material.updated',
            summary: sprintf('Updated material %s (%s).', $material->name, $material->code),
            auditable: $material,
            oldValues: $oldValues,
            newValues: $material->only([
                'code', 'name', 'category_id', 'category', 'specifications', 'unit', 'weight_kg', 'low_stock_threshold', 'is_active',
            ]),
            request: $request,
        );

        return response()->json([
            'message' => 'Material updated.',
            'material' => MaterialResource::make($material)->resolve($request),
        ]);
    }

    /**
     * @param  array<string, mixed>  $validated
     */
    private function resolveCategory(array $validated): MaterialCategory
    {
        if (! empty($validated['category_id'])) {
            return MaterialCategory::query()->findOrFail((int) $validated['category_id']);
        }

        $name = trim((string) $validated['category']);

        return MaterialCategory::query()->firstOrCreate(
            ['name' => $name],
            ['is_active' => true],
        );
    }

    public function uploadPhoto(Request $request, Material $material): JsonResponse
    {
        $request->validate([
            'photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:4096'],
        ]);

        $previousPath = $material->photo_path;
        $newPath = $request->file('photo')->store('materials', 'public');

        $material->update(['photo_path' => $newPath]);

        if ($previousPath && Storage::disk('public')->exists($previousPath)) {
            Storage::disk('public')->delete($previousPath);
        }

        $material->load('stockBalances');

        $this->auditLogger->log(
            action: 'material.photo_updated',
            summary: sprintf('Updated photo for material %s (%s).', $material->name, $material->code),
            auditable: $material,
            oldValues: ['photo_path' => $previousPath],
            newValues: ['photo_path' => $newPath],
            request: $request,
        );

        return response()->json([
            'message' => 'Material photo uploaded.',
            'material' => MaterialResource::make($material)->resolve($request),
        ]);
    }

    public function destroy(Request $request, Material $material): JsonResponse
    {
        $hasStockHistory = $material->stockMovements()->exists()
            || $material->purchaseItems()->exists()
            || $material->rentalOrderItems()->exists();
        $hasStockBalance = $material->stockBalances()
            ->where(function ($q) {
                $q->where('available_qty', '>', 0)
                    ->orWhere('damaged_qty', '>', 0)
                    ->orWhere('under_repair_qty', '>', 0)
                    ->orWhere('lost_qty', '>', 0);
            })
            ->exists();

        if ($hasStockHistory || $hasStockBalance) {
            return response()->json([
                'message' => 'Material has stock or purchase history and cannot be deleted. Mark it inactive instead.',
            ], 422);
        }

        $snapshot = $material->only(['code', 'name', 'category', 'unit']);
        $photoPath = $material->photo_path;

        $material->delete();

        if ($photoPath && Storage::disk('public')->exists($photoPath)) {
            Storage::disk('public')->delete($photoPath);
        }

        $this->auditLogger->log(
            action: 'material.deleted',
            summary: sprintf('Deleted material %s (%s).', $snapshot['name'], $snapshot['code']),
            auditable: $material,
            oldValues: $snapshot,
            request: $request,
        );

        return response()->json([
            'message' => 'Material deleted.',
        ]);
    }
}
