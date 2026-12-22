<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Material;
use App\Models\StockReservation;
use App\Services\AuditLogger;
use App\Services\AvailabilityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class StockReservationController extends Controller
{
    public function __construct(
        private readonly AvailabilityService $availabilityService,
        private readonly AuditLogger $auditLogger,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = StockReservation::query()
            ->with(['material:id,code,name,unit', 'location:id,code,name', 'customer:id,name', 'jobSite:id,site_name'])
            ->latest('start_date')
            ->latest('id');

        if ($materialId = $request->integer('material_id')) {
            $query->where('material_id', $materialId);
        }

        if ($customerId = $request->integer('customer_id')) {
            $query->where('customer_id', $customerId);
        }

        if ($status = trim((string) $request->string('status'))) {
            $query->where('status', $status);
        }

        $perPage = min(max((int) $request->integer('per_page', 30), 1), 100);
        $paginator = $query->paginate($perPage);

        $rows = array_map(fn (StockReservation $res) => $this->serialize($res), $paginator->items());

        return response()->json([
            'data' => $rows,
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'material_id' => ['required', 'integer', 'exists:materials,id'],
            'location_id' => ['nullable', 'integer', 'exists:locations,id'],
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
            'job_site_id' => ['nullable', 'integer', 'exists:job_sites,id'],
            'rental_order_id' => ['nullable', 'integer', 'min:1'],
            'reference_code' => ['nullable', 'string', 'max:60'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'allocated_qty' => ['required', 'integer', 'min:1', 'max:1000000'],
            'status' => ['sometimes', Rule::in(['draft', 'confirmed', 'dispatched'])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $status = $validated['status'] ?? 'confirmed';

        $reservation = DB::transaction(function () use ($validated, $status, $request) {
            $material = Material::query()->lockForUpdate()->findOrFail($validated['material_id']);

            if (in_array($status, StockReservation::ACTIVE_STATUSES, true)) {
                $check = $this->availabilityService->checkMaterial(
                    $material,
                    $validated['start_date'],
                    $validated['end_date'],
                );

                if ((int) $validated['allocated_qty'] > (int) $check['available_for_dates']) {
                    throw ValidationException::withMessages([
                        'allocated_qty' => sprintf(
                            'Requested %d units exceeds date availability (%d available for %s to %s).',
                            $validated['allocated_qty'],
                            $check['available_for_dates'],
                            $validated['start_date'],
                            $validated['end_date'],
                        ),
                    ]);
                }
            }

            return StockReservation::query()->create([
                'material_id' => $material->id,
                'location_id' => $validated['location_id'] ?? null,
                'customer_id' => $validated['customer_id'] ?? null,
                'job_site_id' => $validated['job_site_id'] ?? null,
                'rental_order_id' => $validated['rental_order_id'] ?? null,
                'reference_code' => ! empty($validated['reference_code']) ? trim($validated['reference_code']) : null,
                'start_date' => $validated['start_date'],
                'end_date' => $validated['end_date'],
                'allocated_qty' => $validated['allocated_qty'],
                'returned_qty' => 0,
                'status' => $status,
                'notes' => $validated['notes'] ?? null,
                'created_by' => $request->user()->id,
            ]);
        });

        $reservation->load(['material:id,code,name,unit', 'location:id,code,name', 'customer:id,name', 'jobSite:id,site_name']);

        $this->auditLogger->log(
            action: 'stock_reservation.created',
            summary: sprintf(
                'Reserved %d %s (%s) from %s to %s.',
                $reservation->allocated_qty,
                $reservation->material->unit,
                $reservation->material->name,
                $reservation->start_date->format('Y-m-d'),
                $reservation->end_date->format('Y-m-d'),
            ),
            auditable: $reservation,
            newValues: $reservation->only(['material_id', 'customer_id', 'start_date', 'end_date', 'allocated_qty', 'status']),
            request: $request,
        );

        return response()->json([
            'message' => 'Stock hold created.',
            'reservation' => $this->serialize($reservation),
        ], 201);
    }

    public function update(Request $request, StockReservation $stockReservation): JsonResponse
    {
        $validated = $request->validate([
            'returned_qty' => ['sometimes', 'integer', 'min:0', 'max:'.$stockReservation->allocated_qty],
            'status' => ['sometimes', Rule::in(['confirmed', 'dispatched', 'partially_returned', 'returned', 'cancelled'])],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $returnedQty = array_key_exists('returned_qty', $validated)
            ? (int) $validated['returned_qty']
            : (int) $stockReservation->returned_qty;

        $status = $validated['status'] ?? $stockReservation->status;

        if ($returnedQty >= (int) $stockReservation->allocated_qty && $status !== 'cancelled') {
            $status = 'returned';
        } elseif ($returnedQty > 0 && $status === 'dispatched') {
            $status = 'partially_returned';
        }

        $oldValues = $stockReservation->only(['returned_qty', 'status', 'notes']);

        $stockReservation->update([
            'returned_qty' => $returnedQty,
            'status' => $status,
            'notes' => array_key_exists('notes', $validated) ? $validated['notes'] : $stockReservation->notes,
        ]);

        $stockReservation->refresh()->load(['material:id,code,name,unit', 'location:id,code,name', 'customer:id,name', 'jobSite:id,site_name']);

        $this->auditLogger->log(
            action: 'stock_reservation.updated',
            summary: sprintf(
                'Updated stock hold #%d (%s: %d/%d returned).',
                $stockReservation->id,
                $stockReservation->status,
                $stockReservation->returned_qty,
                $stockReservation->allocated_qty,
            ),
            auditable: $stockReservation,
            oldValues: $oldValues,
            newValues: $stockReservation->only(['returned_qty', 'status', 'notes']),
            request: $request,
        );

        return response()->json([
            'message' => 'Stock hold updated.',
            'reservation' => $this->serialize($stockReservation),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serialize(StockReservation $res): array
    {
        return [
            'id' => $res->id,
            'material_id' => $res->material_id,
            'material' => $res->material,
            'location_id' => $res->location_id,
            'location' => $res->location,
            'customer_id' => $res->customer_id,
            'customer' => $res->customer,
            'job_site_id' => $res->job_site_id,
            'job_site' => $res->jobSite,
            'rental_order_id' => $res->rental_order_id,
            'reference_code' => $res->reference_code ?: sprintf('RES-%d', $res->id),
            'start_date' => $res->start_date?->format('Y-m-d'),
            'end_date' => $res->end_date?->format('Y-m-d'),
            'allocated_qty' => (int) $res->allocated_qty,
            'returned_qty' => (int) $res->returned_qty,
            'unreturned_qty' => $res->unreturnedQty(),
            'status' => $res->status,
            'notes' => $res->notes,
        ];
    }
}
