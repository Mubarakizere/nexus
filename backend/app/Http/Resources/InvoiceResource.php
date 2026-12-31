<?php

namespace App\Http\Resources;

use App\Enums\InvoiceStatus;
use App\Models\Invoice;
use App\Models\InvoiceItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Invoice */
class InvoiceResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $isOverdue = $this->isEffectivelyOverdue();
        $effectiveStatus = $isOverdue ? InvoiceStatus::Overdue : $this->status;

        return [
            'id' => $this->id,
            'invoice_number' => $this->invoice_number,
            'rental_order_id' => $this->rental_order_id,
            'order_number' => $this->whenLoaded('rentalOrder', fn () => $this->rentalOrder?->order_number),
            'customer_id' => $this->customer_id,
            'customer' => $this->whenLoaded('customer', fn () => $this->customer ? [
                'id' => $this->customer->id,
                'name' => $this->customer->name,
                'contact_person' => $this->customer->contact_person,
                'phone' => $this->customer->phone,
                'email' => $this->customer->email,
            ] : null),
            'issue_date' => $this->issue_date?->format('Y-m-d'),
            'due_date' => $this->due_date?->format('Y-m-d'),
            'subtotal' => (float) $this->subtotal,
            'late_fee' => (float) $this->late_fee,
            'delivery_charge' => (float) $this->delivery_charge,
            'repair_fee' => (float) $this->repair_fee,
            'replacement_fee' => (float) $this->replacement_fee,
            'discount_amount' => (float) $this->discount_amount,
            'tax_rate' => (float) $this->tax_rate,
            'tax_amount' => (float) $this->tax_amount,
            'deposit_applied' => (float) $this->deposit_applied,
            'total_amount' => (float) $this->total_amount,
            'paid_amount' => (float) $this->paid_amount,
            'credit_amount' => (float) ($this->credit_amount ?? 0),
            'balance_due' => (float) $this->balance_due,
            'currency' => $this->currency,
            'status' => $effectiveStatus->value,
            'status_label' => $effectiveStatus->label(),
            'is_overdue' => $isOverdue,
            'notes' => $this->notes,
            'issuer' => $this->whenLoaded('issuer', fn () => $this->issuer ? [
                'id' => $this->issuer->id,
                'name' => $this->issuer->name,
                'email' => $this->issuer->email,
            ] : null),
            'payments_count' => $this->whenCounted('payments', fn () => $this->payments_count, fn () => $this->relationLoaded('payments') ? $this->payments->count() : 0),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn (InvoiceItem $item) => [
                'id' => $item->id,
                'rental_order_item_id' => $item->rental_order_item_id,
                'material_id' => $item->material_id,
                'item_type' => $item->item_type,
                'description' => $item->description,
                'quantity' => (float) $item->quantity,
                'unit_price' => (float) $item->unit_price,
                'duration_days' => (int) $item->duration_days,
                'line_total' => (float) $item->line_total,
                'notes' => $item->notes,
            ])->values()->all()),
            'payments' => $this->whenLoaded('payments', fn () => PaymentResource::collection($this->payments)->resolve($request)),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
