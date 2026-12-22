<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\MaterialCategory;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class MaterialCategoryController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = MaterialCategory::query()
            ->withCount('materials')
            ->orderBy('name');

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('description', 'like', "%{$search}%");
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
            'name' => ['required', 'string', 'max:80', 'unique:material_categories,name'],
            'description' => ['nullable', 'string', 'max:255'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $category = MaterialCategory::query()->create([
            'name' => trim($validated['name']),
            'description' => $validated['description'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $this->auditLogger->log(
            action: 'material_category.created',
            summary: sprintf('Created material category %s.', $category->name),
            auditable: $category,
            newValues: $category->only(['name', 'description', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Category created.',
            'category' => $category->loadCount('materials'),
        ], 201);
    }

    public function update(Request $request, MaterialCategory $materialCategory): JsonResponse
    {
        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'max:80',
                Rule::unique('material_categories', 'name')->ignore($materialCategory->id),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'is_active' => ['required', 'boolean'],
        ]);

        $oldValues = $materialCategory->only(['name', 'description', 'is_active']);
        $newName = trim($validated['name']);

        $materialCategory->update([
            'name' => $newName,
            'description' => $validated['description'] ?? null,
            'is_active' => $validated['is_active'],
        ]);

        if ($oldValues['name'] !== $newName) {
            $materialCategory->materials()->update(['category' => $newName]);
        }

        $this->auditLogger->log(
            action: 'material_category.updated',
            summary: sprintf('Updated material category %s.', $materialCategory->name),
            auditable: $materialCategory,
            oldValues: $oldValues,
            newValues: $materialCategory->only(['name', 'description', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Category updated.',
            'category' => $materialCategory->fresh()->loadCount('materials'),
        ]);
    }

    public function destroy(Request $request, MaterialCategory $materialCategory): JsonResponse
    {
        if ($materialCategory->materials()->exists()) {
            return response()->json([
                'message' => 'Category is assigned to existing materials and cannot be deleted. Deactivate it instead.',
            ], 422);
        }

        $snapshot = $materialCategory->only(['name', 'description']);
        $materialCategory->delete();

        $this->auditLogger->log(
            action: 'material_category.deleted',
            summary: sprintf('Deleted material category %s.', $snapshot['name']),
            auditable: $materialCategory,
            oldValues: $snapshot,
            request: $request,
        );

        return response()->json([
            'message' => 'Category deleted.',
        ]);
    }
}
