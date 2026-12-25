<?php

namespace App\Http\Resources;

use App\Enums\AllocationSourceType;
use App\Models\OrderAllocation;
use App\Models\RentalOrder;
use App\Models\RentalOrderItem;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin RentalOrder */
class RentalOrderResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $ownedQty = 0;
        $supplierQty = 0;
        $dispatchedQty = 0;
        $returnedQty = 0;
        $supplierCost = 0.0;

        if ($this->relationLoaded('items')) {
            foreach ($this->items as $item) {
                if (! $item->relationLoaded('allocations')) {
                    continue;
                }
                foreach ($item->allocations as $alloc) {
                    $dispatchedQty += (int) $alloc->dispatched_qty;
                    $returnedQty += (int) $alloc->returned_qty;
                    if ($alloc->source_type === AllocationSourceType::Owned) {
                        $ownedQty += (int) $alloc->allocated_qty;
                    } else {
                        $supplierQty += (int) $alloc->allocated_qty;
                        $supplierCost += (float) ($alloc->supplier_total_cost ?? 0);
                    }
                }
            }
        }

        $sourcingSummary = match (true) {
            $ownedQty > 0 && $supplierQty > 0 => 'mixed',
            $supplierQty > 0 => 'supplier',
            $ownedQty > 0 => 'owned',
            default => $this->is_mixed_source ? 'mixed' : 'unallocated',
        };

        $durationDays = $this->start_date && $this->expected_return_date
            ? max(1, Carbon::parse($this->start_date)->diffInDays(Carbon::parse($this->expected_return_date)) + 1)
            : 1;

        return [
            'id' => $this->id,
            'order_number' => $this->order_number,
            'proforma_number' => $this->proforma_number,
            'proforma_issued_at' => $this->proforma_issued_at?->toISOString(),
            'packlist_number' => $this->packlist_number,
            'packlist_issued_at' => $this->packlist_issued_at?->toISOString(),
            'customer_id' => $this->customer_id,
            'customer' => $this->whenLoaded('customer', fn () => [
                'id' => $this->customer->id,
                'name' => $this->customer->name,
                'contact_person' => $this->customer->contact_person,
                'phone' => $this->customer->phone,
            ]),
            'job_site_id' => $this->job_site_id,
            'job_site' => $this->whenLoaded('jobSite', fn () => $this->jobSite ? [
                'id' => $this->jobSite->id,
                'site_name' => $this->jobSite->site_name,
                'address' => $this->jobSite->address,
                'site_contact' => $this->jobSite->site_contact,
                'phone' => $this->jobSite->phone,
            ] : null),
            'start_date' => $this->start_date?->format('Y-m-d'),
            'expected_return_date' => $this->expected_return_date?->format('Y-m-d'),
            'return_due_date' => ($this->return_due_date ?? ($this->expected_return_date ? Carbon::parse($this->expected_return_date)->addDay() : null))?->format('Y-m-d'),
            'duration_days' => $durationDays,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'is_extension' => (bool) $this->is_extension,
            'parent_order_id' => $this->parent_order_id,
            'parent_order' => $this->whenLoaded('parentOrder', fn () => $this->parentOrder ? [
                'id' => $this->parentOrder->id,
                'order_number' => $this->parentOrder->order_number,
            ] : null),
            'rate_period_type' => $this->rate_period_type->value,
            'rate_period_label' => $this->rate_period_type->label(),
            'custom_days' => $this->custom_days,
            'fixed_rate_override' => $this->fixed_rate_override,
            'currency' => $this->currency,
            'delivery_charge' => (float) $this->delivery_charge,
            'deposit_amount' => (float) $this->deposit_amount,
            'discount_amount' => (float) $this->discount_amount,
            'tax_rate' => (float) $this->tax_rate,
            'subtotal' => (float) $this->subtotal,
            'tax_amount' => (float) $this->tax_amount,
            'total_amount' => (float) $this->total_amount,
            'is_mixed_source' => (bool) $this->is_mixed_source,
            'sourcing_summary' => $sourcingSummary,
            'owned_total_qty' => $ownedQty,
            'supplier_total_qty' => $supplierQty,
            'dispatched_total_qty' => $dispatchedQty,
            'remaining_to_dispatch_qty' => max(0, ($ownedQty + $supplierQty) - $dispatchedQty),
            'returned_total_qty' => $returnedQty,
            'remaining_to_return_qty' => max(0, $dispatchedQty - $returnedQty),
            'supplier_total_cost' => round($supplierCost, 2),
            'items_count' => $this->whenCounted('items', fn () => $this->items_count, fn () => $this->relationLoaded('items') ? $this->items->count() : 0),
            'notes' => $this->notes,
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'email' => $this->creator->email,
            ] : null),
            'confirmer' => $this->whenLoaded('confirmer', fn () => $this->confirmer ? [
                'id' => $this->confirmer->id,
                'name' => $this->confirmer->name,
                'email' => $this->confirmer->email,
            ] : null),
            'confirmed_at' => $this->confirmed_at?->toISOString(),
            'cancelled_at' => $this->cancelled_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
            'dispatches' => $this->whenLoaded('dispatches', fn () => DispatchResource::collection($this->dispatches)->resolve($request)),
            'return_inspections' => $this->whenLoaded('returnInspections', fn () => ReturnInspectionResource::collection($this->returnInspections)->resolve($request)),
            'invoices' => $this->whenLoaded('invoices', fn () => $this->invoices->map(fn ($inv) => [
                'id' => $inv->id,
                'invoice_number' => $inv->invoice_number,
                'status' => $inv->isEffectivelyOverdue() ? 'overdue' : $inv->status->value,
                'status_label' => $inv->isEffectivelyOverdue() ? 'Overdue' : $inv->status->label(),
                'total_amount' => (float) $inv->total_amount,
                'paid_amount' => (float) $inv->paid_amount,
                'balance_due' => (float) $inv->balance_due,
                'currency' => $inv->currency,
                'due_date' => $inv->due_date?->format('Y-m-d'),
            ])->values()->all()),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn (RentalOrderItem $item) => [
                'id' => $item->id,
                'material_id' => $item->material_id,
                'material' => $item->relationLoaded('material') && $item->material ? [
                    'id' => $item->material->id,
                    'code' => $item->material->code,
                    'name' => $item->material->name,
                    'unit' => $item->material->unit,
                    'category' => $item->material->category,
                    'replacement_value' => $item->material->replacement_value,
                ] : null,
                'requested_qty' => (int) $item->requested_qty,
                'rate_plan_id' => $item->rate_plan_id,
                'rate_period_type' => $item->rate_period_type->value,
                'rate_period_label' => $item->rate_period_type->label(),
                'unit_rate' => (float) $item->unit_rate,
                'duration_days' => (int) $item->duration_days,
                'billing_units' => (float) $item->billing_units,
                'calculation_summary' => $item->calculation_summary,
                'line_subtotal' => (float) $item->line_subtotal,
                'notes' => $item->notes,
                'allocations' => $item->relationLoaded('allocations')
                    ? $item->allocations->map(fn (OrderAllocation $alloc) => [
                        'id' => $alloc->id,
                        'source_type' => $alloc->source_type->value,
                        'source_label' => $alloc->source_type->label(),
                        'location_id' => $alloc->location_id,
                        'location' => $alloc->relationLoaded('location') && $alloc->location ? [
                            'id' => $alloc->location->id,
                            'code' => $alloc->location->code,
                            'name' => $alloc->location->name,
                        ] : null,
                        'supplier_id' => $alloc->supplier_id,
                        'supplier' => $alloc->relationLoaded('supplier') && $alloc->supplier ? [
                            'id' => $alloc->supplier->id,
                            'name' => $alloc->supplier->name,
                            'phone' => $alloc->supplier->phone,
                        ] : null,
                        'allocated_qty' => (int) $alloc->allocated_qty,
                        'dispatched_qty' => (int) $alloc->dispatched_qty,
                        'returned_qty' => (int) $alloc->returned_qty,
                        'remaining_to_return_qty' => $alloc->remainingToReturnQty(),
                        'supplier_returned_qty' => (int) $alloc->supplier_returned_qty,
                        'remaining_supplier_return_qty' => $alloc->remainingSupplierReturnQty(),
                        'supplier_unit_cost' => $alloc->supplier_unit_cost,
                        'supplier_total_cost' => $alloc->supplier_total_cost,
                        'supplier_return_due_date' => $alloc->supplier_return_due_date?->format('Y-m-d'),
                        'delivery_mode' => $alloc->delivery_mode?->value,
                        'delivery_mode_label' => $alloc->delivery_mode?->label(),
                        'supplier_status' => $alloc->supplier_status,
                        'supplier_returned_at' => $alloc->supplier_returned_at?->toISOString(),
                        'supplier_return_notes' => $alloc->supplier_return_notes,
                        'notes' => $alloc->notes,
                    ])->values()->all()
                    : [],
            ])->values()->all()),
        ];
    }
}
