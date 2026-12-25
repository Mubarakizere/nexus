<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AllocationSourceType;
use App\Http\Controllers\Controller;
use App\Http\Resources\ReturnInspectionResource;
use App\Models\OrderAllocation;
use App\Models\RentalOrder;
use App\Models\ReturnInspection;
use App\Services\ReturnInspectionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReturnInspectionController extends Controller
{
    public function __construct(private readonly ReturnInspectionService $returnInspectionService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = ReturnInspection::query()
            ->with([
                'rentalOrder:id,order_number,customer_id,status',
                'rentalOrder.customer:id,name',
                'inspector:id,name,email',
                'items.material:id,code,name,unit,replacement_value',
                'items.location:id,code,name',
                'items.supplier:id,name',
            ])
            ->latest('return_date')
            ->latest('id');

        if ($orderId = $request->integer('rental_order_id')) {
            $query->where('rental_order_id', $orderId);
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('return_number', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%")
                    ->orWhereHas('rentalOrder', fn ($ro) => $ro
                        ->where('order_number', 'like', "%{$search}%")
                        ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%")));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 10), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => ReturnInspectionResource::collection($paginator->items())->resolve($request),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function show(Request $request, ReturnInspection $returnInspection): JsonResponse
    {
        $returnInspection->load([
            'rentalOrder.customer:id,name,phone',
            'rentalOrder.jobSite:id,site_name,address',
            'inspector:id,name,email',
            'items.material:id,code,name,unit,replacement_value',
            'items.location:id,code,name',
            'items.supplier:id,name',
        ]);

        return response()->json([
            'return_inspection' => ReturnInspectionResource::make($returnInspection)->resolve($request),
        ]);
    }

    public function storeForOrder(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        $validated = $request->validate([
            'return_date' => ['required', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.order_allocation_id' => ['required', 'integer', 'exists:order_allocations,id'],
            'items.*.returned_good_qty' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'items.*.damaged_qty' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'items.*.under_repair_qty' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'items.*.lost_qty' => ['nullable', 'integer', 'min:0', 'max:1000000'],
            'items.*.repair_fee' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'items.*.replacement_fee' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'items.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $inspection = $this->returnInspectionService->recordInspection(
            order: $rentalOrder,
            data: $validated,
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => sprintf('Return inspection %s recorded.', $inspection->return_number),
            'return_inspection' => ReturnInspectionResource::make($inspection)->resolve($request),
        ], 201);
    }

    public function supplierReturns(Request $request): JsonResponse
    {
        $query = OrderAllocation::query()
            ->where('source_type', AllocationSourceType::Supplier->value)
            ->where('dispatched_qty', '>', 0)
            ->with([
                'supplier:id,name,contact_person,phone',
                'orderItem:id,rental_order_id,material_id',
                'orderItem.material:id,code,name,unit',
                'orderItem.rentalOrder:id,order_number,customer_id,status,expected_return_date,currency',
                'orderItem.rentalOrder.customer:id,name',
            ])
            ->orderByRaw('CASE WHEN dispatched_qty > supplier_returned_qty THEN 0 ELSE 1 END')
            ->orderBy('supplier_return_due_date')
            ->latest('id');

        if ($status = trim((string) $request->string('status'))) {
            if ($status === 'pending') {
                $query->whereColumn('supplier_returned_qty', '<', 'dispatched_qty');
            } elseif ($status === 'closed') {
                $query->whereColumn('supplier_returned_qty', '>=', 'dispatched_qty');
            }
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->whereHas('supplier', fn ($s) => $s->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('orderItem.material', fn ($m) => $m
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('code', 'like', "%{$search}%"))
                    ->orWhereHas('orderItem.rentalOrder', fn ($ro) => $ro
                        ->where('order_number', 'like', "%{$search}%")
                        ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%")));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 12), 1), 100);
        $paginator = $query->paginate($perPage);

        $rows = collect($paginator->items())->map(fn (OrderAllocation $alloc) => [
            'id' => $alloc->id,
            'rental_order_id' => $alloc->orderItem->rental_order_id,
            'order_number' => $alloc->orderItem->rentalOrder->order_number,
            'order_status' => $alloc->orderItem->rentalOrder->status->label(),
            'customer_name' => $alloc->orderItem->rentalOrder->customer?->name,
            'supplier_id' => $alloc->supplier_id,
            'supplier_name' => $alloc->supplier?->name,
            'supplier_phone' => $alloc->supplier?->phone,
            'material_id' => $alloc->orderItem->material_id,
            'material_code' => $alloc->orderItem->material?->code,
            'material_name' => $alloc->orderItem->material?->name,
            'unit' => $alloc->orderItem->material?->unit,
            'allocated_qty' => (int) $alloc->allocated_qty,
            'dispatched_qty' => (int) $alloc->dispatched_qty,
            'returned_from_customer_qty' => (int) $alloc->returned_qty,
            'supplier_returned_qty' => (int) $alloc->supplier_returned_qty,
            'remaining_supplier_return_qty' => $alloc->remainingSupplierReturnQty(),
            'supplier_return_due_date' => $alloc->supplier_return_due_date?->format('Y-m-d'),
            'supplier_status' => $alloc->supplier_status,
            'supplier_returned_at' => $alloc->supplier_returned_at?->toISOString(),
            'supplier_return_notes' => $alloc->supplier_return_notes,
        ])->values()->all();

        return response()->json([
            'data' => $rows,
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function recordSupplierReturn(Request $request, OrderAllocation $orderAllocation): JsonResponse
    {
        $validated = $request->validate([
            'quantity' => ['required', 'integer', 'min:1', 'max:1000000'],
            'returned_at' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $updated = $this->returnInspectionService->recordSupplierReturn(
            allocation: $orderAllocation,
            data: $validated,
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => 'Supplier return recorded.',
            'allocation' => [
                'id' => $updated->id,
                'supplier_returned_qty' => (int) $updated->supplier_returned_qty,
                'remaining_supplier_return_qty' => $updated->remainingSupplierReturnQty(),
                'supplier_status' => $updated->supplier_status,
                'supplier_returned_at' => $updated->supplier_returned_at?->toISOString(),
                'supplier_return_notes' => $updated->supplier_return_notes,
            ],
        ]);
    }
}
