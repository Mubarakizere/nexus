<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\RatePeriodType;
use App\Http\Controllers\Controller;
use App\Models\CompanySetting;
use App\Models\RatePlan;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class RatePlanController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = RatePlan::query()
            ->with('material:id,code,name,unit,category,is_active')
            ->orderBy('material_id')
            ->orderBy('period_type')
            ->orderBy('rate_amount');

        if ($materialId = $request->integer('material_id')) {
            $query->where('material_id', $materialId);
        }

        if ($periodType = trim((string) $request->string('period_type'))) {
            $query->where('period_type', $periodType);
        }

        if ($request->filled('is_active')) {
            $query->where('is_active', $request->boolean('is_active'));
        }

        if ($effectiveOn = trim((string) $request->string('effective_on'))) {
            $query->effectiveOn($effectiveOn);
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhereHas('material', fn ($m) => $m
                        ->where('name', 'like', "%{$search}%")
                        ->orWhere('code', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 50), 1), 100);
        $paginator = $query->paginate($perPage);

        $rows = array_map(fn (RatePlan $rp) => $this->serializeRatePlan($rp), $paginator->items());

        return response()->json([
            'data' => $rows,
            'period_types' => RatePeriodType::options(),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'material_id' => ['required', 'integer', 'exists:materials,id'],
            'name' => ['nullable', 'string', 'max:120'],
            'period_type' => ['required', Rule::enum(RatePeriodType::class)],
            'custom_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'rate_amount' => ['required', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => [
                'nullable',
                'date',
                ...($request->filled('effective_from') ? ['after_or_equal:effective_from'] : []),
            ],
            'applicable_unit' => ['nullable', 'string', 'max:50'],
            'is_active' => ['sometimes', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $currency = ! empty($validated['currency'])
            ? strtoupper(trim($validated['currency']))
            : CompanySetting::current()->currency;

        $ratePlan = RatePlan::query()->create([
            'material_id' => $validated['material_id'],
            'name' => ! empty($validated['name']) ? trim($validated['name']) : null,
            'period_type' => $validated['period_type'],
            'custom_days' => $validated['period_type'] === RatePeriodType::Custom->value
                ? ($validated['custom_days'] ?? null)
                : null,
            'rate_amount' => $validated['rate_amount'],
            'currency' => $currency,
            'effective_from' => $validated['effective_from'] ?? null,
            'effective_to' => $validated['effective_to'] ?? null,
            'applicable_unit' => ! empty($validated['applicable_unit']) ? trim($validated['applicable_unit']) : null,
            'is_active' => $validated['is_active'] ?? true,
            'notes' => $validated['notes'] ?? null,
        ]);

        $ratePlan->load('material:id,code,name,unit,category,is_active');

        $this->auditLogger->log(
            action: 'rate_plan.created',
            summary: sprintf(
                'Created %s rate plan (%s %s) for %s.',
                $ratePlan->period_type->label(),
                number_format($ratePlan->rate_amount),
                $ratePlan->currency,
                $ratePlan->material->name,
            ),
            auditable: $ratePlan,
            newValues: $ratePlan->only([
                'material_id', 'period_type', 'custom_days', 'rate_amount', 'currency', 'effective_from', 'effective_to', 'is_active',
            ]),
            request: $request,
        );

        return response()->json([
            'message' => 'Rate plan created.',
            'rate_plan' => $this->serializeRatePlan($ratePlan),
        ], 201);
    }

    public function update(Request $request, RatePlan $ratePlan): JsonResponse
    {
        $validated = $request->validate([
            'material_id' => ['required', 'integer', 'exists:materials,id'],
            'name' => ['nullable', 'string', 'max:120'],
            'period_type' => ['required', Rule::enum(RatePeriodType::class)],
            'custom_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'rate_amount' => ['required', 'numeric', 'min:0'],
            'currency' => ['nullable', 'string', 'max:10'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => [
                'nullable',
                'date',
                ...($request->filled('effective_from') ? ['after_or_equal:effective_from'] : []),
            ],
            'applicable_unit' => ['nullable', 'string', 'max:50'],
            'is_active' => ['required', 'boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $oldValues = $ratePlan->only([
            'material_id', 'period_type', 'custom_days', 'rate_amount', 'currency', 'effective_from', 'effective_to', 'is_active',
        ]);

        $currency = ! empty($validated['currency'])
            ? strtoupper(trim($validated['currency']))
            : $ratePlan->currency;

        $ratePlan->update([
            'material_id' => $validated['material_id'],
            'name' => ! empty($validated['name']) ? trim($validated['name']) : null,
            'period_type' => $validated['period_type'],
            'custom_days' => $validated['period_type'] === RatePeriodType::Custom->value
                ? ($validated['custom_days'] ?? null)
                : null,
            'rate_amount' => $validated['rate_amount'],
            'currency' => $currency,
            'effective_from' => $validated['effective_from'] ?? null,
            'effective_to' => $validated['effective_to'] ?? null,
            'applicable_unit' => ! empty($validated['applicable_unit']) ? trim($validated['applicable_unit']) : null,
            'is_active' => $validated['is_active'],
            'notes' => $validated['notes'] ?? null,
        ]);

        $ratePlan->refresh()->load('material:id,code,name,unit,category,is_active');

        $this->auditLogger->log(
            action: 'rate_plan.updated',
            summary: sprintf(
                'Updated %s rate plan for %s (%s %s).',
                $ratePlan->period_type->label(),
                $ratePlan->material->name,
                number_format($ratePlan->rate_amount),
                $ratePlan->currency,
            ),
            auditable: $ratePlan,
            oldValues: $oldValues,
            newValues: $ratePlan->only([
                'material_id', 'period_type', 'custom_days', 'rate_amount', 'currency', 'effective_from', 'effective_to', 'is_active',
            ]),
            request: $request,
        );

        return response()->json([
            'message' => 'Rate plan updated.',
            'rate_plan' => $this->serializeRatePlan($ratePlan),
        ]);
    }

    public function destroy(Request $request, RatePlan $ratePlan): JsonResponse
    {
        $ratePlan->load('material:id,name');
        $snapshot = $ratePlan->only(['material_id', 'rate_amount', 'currency']);
        $snapshot['material_name'] = $ratePlan->material?->name;

        $ratePlan->delete();

        $this->auditLogger->log(
            action: 'rate_plan.deleted',
            summary: sprintf('Deleted rate plan for %s.', $snapshot['material_name'] ?? 'material'),
            auditable: $ratePlan,
            oldValues: $snapshot,
            request: $request,
        );

        return response()->json([
            'message' => 'Rate plan deleted.',
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeRatePlan(RatePlan $ratePlan): array
    {
        return [
            'id' => $ratePlan->id,
            'material_id' => $ratePlan->material_id,
            'material' => $ratePlan->material ? [
                'id' => $ratePlan->material->id,
                'code' => $ratePlan->material->code,
                'name' => $ratePlan->material->name,
                'unit' => $ratePlan->material->unit,
                'category' => $ratePlan->material->category,
                'is_active' => $ratePlan->material->is_active,
            ] : null,
            'name' => $ratePlan->name,
            'period_type' => $ratePlan->period_type->value,
            'period_label' => $ratePlan->period_type->label(),
            'custom_days' => $ratePlan->custom_days,
            'rate_amount' => (float) $ratePlan->rate_amount,
            'currency' => $ratePlan->currency,
            'effective_from' => $ratePlan->effective_from?->format('Y-m-d'),
            'effective_to' => $ratePlan->effective_to?->format('Y-m-d'),
            'applicable_unit' => $ratePlan->applicable_unit,
            'is_active' => $ratePlan->is_active,
            'notes' => $ratePlan->notes,
            'created_at' => $ratePlan->created_at?->toISOString(),
            'updated_at' => $ratePlan->updated_at?->toISOString(),
        ];
    }
}
