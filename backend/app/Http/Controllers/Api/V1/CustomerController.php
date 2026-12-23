<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CustomerController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Customer::query()
            ->withCount(['jobSites', 'stockReservations'])
            ->orderBy('name');

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('contact_person', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('tax_id', 'like', "%{$search}%");
            });
        }

        if ($request->filled('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        $perPage = min(max((int) $request->integer('per_page', 30), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => $paginator->items(),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function show(Customer $customer): JsonResponse
    {
        $customer->load([
            'jobSites' => fn ($q) => $q->orderBy('site_name'),
            'stockReservations' => fn ($q) => $q
                ->with(['material:id,code,name,unit', 'jobSite:id,site_name', 'location:id,code,name'])
                ->latest('start_date')
                ->limit(25),
            'rentalOrders' => fn ($q) => $q
                ->with(['jobSite:id,site_name'])
                ->latest('id')
                ->limit(20),
        ]);

        return response()->json([
            'customer' => $customer,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'contact_person' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:255'],
            'billing_address' => ['nullable', 'string', 'max:1000'],
            'tax_id' => ['nullable', 'string', 'max:60'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $customer = Customer::query()->create([
            'name' => trim($validated['name']),
            'contact_person' => $validated['contact_person'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'email' => ! empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'billing_address' => $validated['billing_address'] ?? null,
            'tax_id' => ! empty($validated['tax_id']) ? trim($validated['tax_id']) : null,
            'notes' => $validated['notes'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $this->auditLogger->log(
            action: 'customer.created',
            summary: sprintf('Created customer %s.', $customer->name),
            auditable: $customer,
            newValues: $customer->only(['name', 'contact_person', 'phone', 'email', 'tax_id', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Customer created.',
            'customer' => $customer->loadCount(['jobSites', 'stockReservations']),
        ], 201);
    }

    public function update(Request $request, Customer $customer): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'contact_person' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:255'],
            'billing_address' => ['nullable', 'string', 'max:1000'],
            'tax_id' => ['nullable', 'string', 'max:60'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['required', 'boolean'],
        ]);

        $oldValues = $customer->only(['name', 'contact_person', 'phone', 'email', 'tax_id', 'is_active']);

        $customer->update([
            'name' => trim($validated['name']),
            'contact_person' => $validated['contact_person'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'email' => ! empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'billing_address' => $validated['billing_address'] ?? null,
            'tax_id' => ! empty($validated['tax_id']) ? trim($validated['tax_id']) : null,
            'notes' => $validated['notes'] ?? null,
            'is_active' => $validated['is_active'],
        ]);

        $this->auditLogger->log(
            action: 'customer.updated',
            summary: sprintf('Updated customer %s.', $customer->name),
            auditable: $customer,
            oldValues: $oldValues,
            newValues: $customer->only(['name', 'contact_person', 'phone', 'email', 'tax_id', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Customer updated.',
            'customer' => $customer->fresh()->loadCount(['jobSites', 'stockReservations']),
        ]);
    }

    public function destroy(Request $request, Customer $customer): JsonResponse
    {
        if ($customer->stockReservations()->exists() || $customer->rentalOrders()->exists()) {
            return response()->json([
                'message' => 'Customer has rental history and cannot be deleted. Mark it inactive instead.',
            ], 422);
        }

        $snapshot = $customer->only(['name', 'contact_person', 'phone', 'email']);
        $customer->delete();

        $this->auditLogger->log(
            action: 'customer.deleted',
            summary: sprintf('Deleted customer %s.', $snapshot['name']),
            auditable: $customer,
            oldValues: $snapshot,
            request: $request,
        );

        return response()->json([
            'message' => 'Customer deleted.',
        ]);
    }
}
