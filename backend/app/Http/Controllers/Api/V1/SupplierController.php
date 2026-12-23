<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Supplier;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SupplierController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Supplier::query()->orderBy('name');

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('contact_person', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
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
            'name' => ['required', 'string', 'max:255'],
            'contact_person' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'default_terms' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $supplier = Supplier::query()->create([
            'name' => trim($validated['name']),
            'contact_person' => $validated['contact_person'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'email' => ! empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'address' => $validated['address'] ?? null,
            'default_terms' => $validated['default_terms'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $this->auditLogger->log(
            action: 'supplier.created',
            summary: sprintf('Created supplier %s.', $supplier->name),
            auditable: $supplier,
            newValues: $supplier->only(['name', 'contact_person', 'phone', 'email', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Supplier created.',
            'supplier' => $supplier,
        ], 201);
    }

    public function update(Request $request, Supplier $supplier): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'contact_person' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'default_terms' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['required', 'boolean'],
        ]);

        $oldValues = $supplier->only([
            'name', 'contact_person', 'phone', 'email', 'default_terms', 'is_active',
        ]);

        $supplier->update([
            'name' => trim($validated['name']),
            'contact_person' => $validated['contact_person'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'email' => ! empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'address' => $validated['address'] ?? null,
            'default_terms' => $validated['default_terms'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'is_active' => $validated['is_active'],
        ]);

        $this->auditLogger->log(
            action: 'supplier.updated',
            summary: sprintf('Updated supplier %s.', $supplier->name),
            auditable: $supplier,
            oldValues: $oldValues,
            newValues: $supplier->only([
                'name', 'contact_person', 'phone', 'email', 'default_terms', 'is_active',
            ]),
            request: $request,
        );

        return response()->json([
            'message' => 'Supplier updated.',
            'supplier' => $supplier->fresh(),
        ]);
    }

    public function destroy(Request $request, Supplier $supplier): JsonResponse
    {
        if ($supplier->purchases()->exists() || $supplier->orderAllocations()->exists()) {
            return response()->json([
                'message' => 'Supplier has purchase history and cannot be deleted. Mark it inactive instead.',
            ], 422);
        }

        $snapshot = $supplier->only(['name', 'contact_person', 'phone', 'email']);
        $supplier->delete();

        $this->auditLogger->log(
            action: 'supplier.deleted',
            summary: sprintf('Deleted supplier %s.', $snapshot['name']),
            auditable: $supplier,
            oldValues: $snapshot,
            request: $request,
        );

        return response()->json([
            'message' => 'Supplier deleted.',
        ]);
    }
}
