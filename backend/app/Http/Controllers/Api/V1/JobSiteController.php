<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\JobSite;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class JobSiteController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = JobSite::query()
            ->with('customer:id,name')
            ->orderBy('site_name');

        if ($customerId = $request->integer('customer_id')) {
            $query->where('customer_id', $customerId);
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('site_name', 'like', "%{$search}%")
                    ->orWhere('address', 'like', "%{$search}%")
                    ->orWhere('site_contact', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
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

    public function store(Request $request, ?Customer $customer = null): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => [$customer ? 'nullable' : 'required', 'integer', 'exists:customers,id'],
            'site_name' => ['required', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'site_contact' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'delivery_notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $targetCustomerId = $customer?->id ?? (int) $validated['customer_id'];

        $site = JobSite::query()->create([
            'customer_id' => $targetCustomerId,
            'site_name' => trim($validated['site_name']),
            'address' => $validated['address'] ?? null,
            'site_contact' => $validated['site_contact'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'delivery_notes' => $validated['delivery_notes'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        $site->load('customer:id,name');

        $this->auditLogger->log(
            action: 'job_site.created',
            summary: sprintf('Added job site %s for %s.', $site->site_name, $site->customer->name),
            auditable: $site,
            newValues: $site->only(['customer_id', 'site_name', 'site_contact', 'phone', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Job site created.',
            'job_site' => $site,
        ], 201);
    }

    public function update(Request $request, JobSite $jobSite): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => ['sometimes', 'integer', 'exists:customers,id'],
            'site_name' => ['required', 'string', 'max:255'],
            'address' => ['nullable', 'string', 'max:1000'],
            'site_contact' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'delivery_notes' => ['nullable', 'string', 'max:1000'],
            'is_active' => ['required', 'boolean'],
        ]);

        $oldValues = $jobSite->only(['customer_id', 'site_name', 'site_contact', 'phone', 'is_active']);

        $jobSite->update([
            'customer_id' => $validated['customer_id'] ?? $jobSite->customer_id,
            'site_name' => trim($validated['site_name']),
            'address' => $validated['address'] ?? null,
            'site_contact' => $validated['site_contact'] ?? null,
            'phone' => $validated['phone'] ?? null,
            'delivery_notes' => $validated['delivery_notes'] ?? null,
            'is_active' => $validated['is_active'],
        ]);

        $this->auditLogger->log(
            action: 'job_site.updated',
            summary: sprintf('Updated job site %s.', $jobSite->site_name),
            auditable: $jobSite,
            oldValues: $oldValues,
            newValues: $jobSite->only(['customer_id', 'site_name', 'site_contact', 'phone', 'is_active']),
            request: $request,
        );

        return response()->json([
            'message' => 'Job site updated.',
            'job_site' => $jobSite->fresh()->load('customer:id,name'),
        ]);
    }

    public function destroy(Request $request, JobSite $jobSite): JsonResponse
    {
        if ($jobSite->stockReservations()->exists() || $jobSite->rentalOrders()->exists()) {
            return response()->json([
                'message' => 'Job site has linked rentals and cannot be deleted. Mark it inactive instead.',
            ], 422);
        }

        $snapshot = $jobSite->only(['customer_id', 'site_name', 'site_contact']);
        $jobSite->delete();

        $this->auditLogger->log(
            action: 'job_site.deleted',
            summary: sprintf('Deleted job site %s.', $snapshot['site_name']),
            auditable: $jobSite,
            oldValues: $snapshot,
            request: $request,
        );

        return response()->json([
            'message' => 'Job site deleted.',
        ]);
    }
}
