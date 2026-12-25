<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AllocationSourceType;
use App\Enums\RatePeriodType;
use App\Enums\RentalOrderStatus;
use App\Enums\SupplierDeliveryMode;
use App\Http\Controllers\Controller;
use App\Http\Resources\RentalOrderResource;
use App\Models\RentalOrder;
use App\Services\RentalOrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class RentalOrderController extends Controller
{
    public function __construct(private readonly RentalOrderService $rentalOrderService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = RentalOrder::query()
            ->with([
                'customer:id,name,contact_person,phone',
                'jobSite:id,site_name,address,site_contact,phone',
                'items.allocations',
                'invoices:id,rental_order_id,invoice_number,status,total_amount,paid_amount,balance_due,currency,due_date',
            ])
            ->withCount('items')
            ->latest('id');

        if ($status = trim((string) $request->string('status'))) {
            $query->where('status', $status);
        }

        if ($customerId = $request->integer('customer_id')) {
            $query->where('customer_id', $customerId);
        }

        if ($request->filled('is_mixed_source')) {
            $query->where('is_mixed_source', $request->boolean('is_mixed_source'));
        }

        if ($request->filled('has_proforma')) {
            if ($request->boolean('has_proforma')) {
                $query->whereNotNull('proforma_number');
            } else {
                $query->whereNull('proforma_number');
            }
        }

        if ($request->filled('has_packlist')) {
            if ($request->boolean('has_packlist')) {
                $query->whereNotNull('packlist_number');
            } else {
                $query->whereNull('packlist_number');
            }
        }

        if ($dateFrom = trim((string) $request->string('start_from'))) {
            $query->whereDate('expected_return_date', '>=', $dateFrom);
        }

        if ($dateTo = trim((string) $request->string('end_to'))) {
            $query->whereDate('start_date', '<=', $dateTo);
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('order_number', 'like', "%{$search}%")
                    ->orWhere('proforma_number', 'like', "%{$search}%")
                    ->orWhere('packlist_number', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('jobSite', fn ($js) => $js->where('site_name', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 10), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => RentalOrderResource::collection($paginator->items())->resolve($request),
            'statuses' => RentalOrderStatus::options(),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function show(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        $rentalOrder->load([
            'customer:id,name,contact_person,phone',
            'jobSite:id,site_name,address,site_contact,phone',
            'parentOrder:id,order_number',
            'items.material:id,code,name,unit,category,replacement_value',
            'items.allocations.location:id,code,name',
            'items.allocations.supplier:id,name,phone',
            'dispatches.dispatcher:id,name,email',
            'dispatches.items.material:id,code,name,unit',
            'dispatches.items.location:id,code,name',
            'dispatches.items.supplier:id,name',
            'returnInspections.inspector:id,name,email',
            'returnInspections.items.material:id,code,name,unit,replacement_value',
            'returnInspections.items.location:id,code,name',
            'returnInspections.items.supplier:id,name',
            'invoices',
            'creator:id,name,email',
            'confirmer:id,name,email',
        ]);

        return response()->json([
            'rental_order' => RentalOrderResource::make($rentalOrder)->resolve($request),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $this->validateOrderPayload($request);
        $confirm = $request->boolean('confirm');

        $order = $this->rentalOrderService->createOrder(
            data: $validated,
            actor: $request->user(),
            request: $request,
            confirmImmediately: $confirm,
        );

        return response()->json([
            'message' => $confirm
                ? 'Rental order created and confirmed.'
                : 'Rental order saved as draft.',
            'rental_order' => RentalOrderResource::make($order)->resolve($request),
        ], 201);
    }

    public function update(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        $validated = $this->validateOrderPayload($request, $rentalOrder);

        $order = $this->rentalOrderService->updateOrder(
            order: $rentalOrder,
            data: $validated,
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => 'Rental order updated.',
            'rental_order' => RentalOrderResource::make($order)->resolve($request),
        ]);
    }

    public function confirm(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        $order = $this->rentalOrderService->confirmOrder(
            order: $rentalOrder,
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => 'Rental order confirmed and owned stock reserved.',
            'rental_order' => RentalOrderResource::make($order)->resolve($request),
        ]);
    }

    public function cancel(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:500'],
        ]);

        $order = $this->rentalOrderService->cancelOrder(
            order: $rentalOrder,
            actor: $request->user(),
            request: $request,
            reason: $validated['reason'] ?? null,
        );

        return response()->json([
            'message' => 'Rental order cancelled.',
            'rental_order' => RentalOrderResource::make($order)->resolve($request),
        ]);
    }

    public function destroy(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        $this->rentalOrderService->deleteDraftOrder($rentalOrder, $request);

        return response()->json([
            'message' => 'Draft rental order deleted.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateOrderPayload(Request $request, ?RentalOrder $existing = null): array
    {
        return $request->validate([
            'order_number' => [
                'nullable',
                'string',
                'max:50',
                Rule::unique('rental_orders', 'order_number')->ignore($existing?->id),
            ],
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'job_site_id' => ['nullable', 'integer', 'exists:job_sites,id'],
            'start_date' => ['required', 'date'],
            'expected_return_date' => ['required', 'date', 'after_or_equal:start_date'],
            'return_due_date' => ['nullable', 'date', 'after_or_equal:expected_return_date'],
            'is_extension' => ['sometimes', 'boolean'],
            'parent_order_id' => ['nullable', 'integer', 'exists:rental_orders,id'],
            'rate_period_type' => ['required', Rule::enum(RatePeriodType::class)],
            'custom_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'fixed_rate_override' => ['nullable', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'delivery_charge' => ['nullable', 'numeric', 'min:0'],
            'deposit_amount' => ['nullable', 'numeric', 'min:0'],
            'discount_amount' => ['nullable', 'numeric', 'min:0'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'confirm' => ['sometimes', 'boolean'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.material_id' => ['required', 'integer', 'exists:materials,id'],
            'items.*.requested_qty' => ['required', 'integer', 'min:1', 'max:1000000'],
            'items.*.rate_plan_id' => ['nullable', 'integer', 'exists:rate_plans,id'],
            'items.*.rate_period_type' => ['nullable', Rule::enum(RatePeriodType::class)],
            'items.*.unit_rate' => ['nullable', 'numeric', 'min:0'],
            'items.*.notes' => ['nullable', 'string', 'max:1000'],
            'items.*.allocations' => ['sometimes', 'array'],
            'items.*.allocations.*.source_type' => ['required', Rule::enum(AllocationSourceType::class)],
            'items.*.allocations.*.location_id' => ['nullable', 'integer', 'exists:locations,id'],
            'items.*.allocations.*.supplier_id' => ['nullable', 'integer', 'exists:suppliers,id'],
            'items.*.allocations.*.allocated_qty' => ['required', 'integer', 'min:1', 'max:1000000'],
            'items.*.allocations.*.supplier_unit_cost' => ['nullable', 'numeric', 'min:0'],
            'items.*.allocations.*.supplier_total_cost' => ['nullable', 'numeric', 'min:0'],
            'items.*.allocations.*.supplier_return_due_date' => ['nullable', 'date'],
            'items.*.allocations.*.delivery_mode' => ['nullable', Rule::enum(SupplierDeliveryMode::class)],
            'items.*.allocations.*.notes' => ['nullable', 'string', 'max:1000'],
        ]);
    }
}
