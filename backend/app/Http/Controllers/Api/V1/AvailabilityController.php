<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Material;
use App\Services\AvailabilityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AvailabilityController extends Controller
{
    public function __construct(private readonly AvailabilityService $availabilityService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'material_id' => ['nullable', 'integer', 'exists:materials,id'],
            'category_id' => ['nullable', 'integer', 'exists:material_categories,id'],
            'search' => ['nullable', 'string', 'max:120'],
            'requested_qty' => ['nullable', 'integer', 'min:1', 'max:1000000'],
            'exclude_order_id' => ['nullable', 'integer', 'min:1'],
            'exclude_reservation_id' => ['nullable', 'integer', 'min:1'],
            'include_inactive' => ['sometimes', 'boolean'],
        ]);

        $query = Material::query()->orderBy('name');

        if (! empty($validated['material_id'])) {
            $query->where('id', $validated['material_id']);
        } elseif (! $request->boolean('include_inactive')) {
            $query->where('is_active', true);
        }

        if (! empty($validated['category_id'])) {
            $query->where('category_id', $validated['category_id']);
        }

        if (! empty($validated['search'])) {
            $search = trim($validated['search']);
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%")
                    ->orWhere('category', 'like', "%{$search}%");
            });
        }

        $materials = $query->limit(100)->get();

        $results = $this->availabilityService->checkMany(
            $materials,
            $validated['start_date'],
            $validated['end_date'],
            $validated['exclude_order_id'] ?? null,
            $validated['exclude_reservation_id'] ?? null,
        );

        $requestedQty = isset($validated['requested_qty']) ? (int) $validated['requested_qty'] : null;

        if ($requestedQty !== null) {
            $results = array_map(function (array $row) use ($requestedQty): array {
                $row['requested_qty'] = $requestedQty;
                $row['shortfall_qty'] = max(0, $requestedQty - (int) $row['available_for_dates']);

                return $row;
            }, $results);
        }

        return response()->json([
            'start_date' => $validated['start_date'],
            'end_date' => $validated['end_date'],
            'requested_qty' => $requestedQty,
            'data' => $results,
        ]);
    }
}
