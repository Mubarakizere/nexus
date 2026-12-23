<?php

namespace App\Services;

use App\Enums\AllocationSourceType;
use App\Models\CompanySetting;
use App\Models\Dispatch;
use App\Models\RentalOrder;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class DocumentService
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * Issue (assign sequential PF- number if new) and return the Proforma Invoice payload.
     *
     * @return array<string, mixed>
     */
    public function issueProforma(RentalOrder $order, User $actor, ?Request $request = null): array
    {
        $settings = CompanySetting::current();

        if (! $order->proforma_number) {
            DB::transaction(function () use ($order, $settings, $actor, $request): void {
                $order->refresh();
                if ($order->proforma_number) {
                    return;
                }

                $proformaNumber = $this->nextOrderDocNumber(
                    column: 'proforma_number',
                    prefix: $settings->proforma_prefix ?: 'PF-',
                );

                $order->update([
                    'proforma_number' => $proformaNumber,
                    'proforma_issued_at' => now(),
                ]);

                $this->auditLogger->log(
                    action: 'document.proforma_issued',
                    summary: sprintf('Issued proforma %s for order %s.', $proformaNumber, $order->order_number),
                    auditable: $order,
                    newValues: ['proforma_number' => $proformaNumber, 'order_number' => $order->order_number],
                    actor: $actor,
                    request: $request,
                );
            });
        }

        return $this->proformaPayload($order->fresh());
    }

    /**
     * Build Proforma Invoice document data (supports preview or issued number).
     *
     * @return array<string, mixed>
     */
    public function proformaPayload(RentalOrder $order): array
    {
        $settings = CompanySetting::current();
        $order->load(['customer', 'jobSite', 'items.material:id,code,name,unit,category,specifications']);

        $validUntil = $order->created_at
            ? $order->created_at->copy()->addDays((int) $settings->default_payment_terms_days)->format('Y-m-d')
            : now()->addDays((int) $settings->default_payment_terms_days)->format('Y-m-d');

        return [
            'document_type' => 'proforma',
            'title' => 'Proforma Invoice',
            'document_number' => $order->proforma_number ?? 'PREVIEW',
            'is_issued' => $order->proforma_number !== null,
            'issued_at' => $order->proforma_issued_at?->toISOString(),
            'valid_until' => $validUntil,
            'company' => $this->companyBlock($settings),
            'order' => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'status' => $order->status->value,
                'status_label' => $order->status->label(),
                'start_date' => $order->start_date?->format('Y-m-d'),
                'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                'rate_period_label' => $order->rate_period_type->label(),
                'currency' => $order->currency,
                'notes' => $order->notes,
            ],
            'customer' => [
                'name' => $order->customer->name,
                'contact_person' => $order->customer->contact_person,
                'phone' => $order->customer->phone,
                'email' => $order->customer->email,
                'billing_address' => $order->customer->billing_address,
                'tax_id' => $order->customer->tax_id,
            ],
            'job_site' => $order->jobSite ? [
                'site_name' => $order->jobSite->site_name,
                'address' => $order->jobSite->address,
                'site_contact' => $order->jobSite->site_contact,
                'phone' => $order->jobSite->phone,
            ] : null,
            'items' => $order->items->map(fn ($item) => [
                'id' => $item->id,
                'code' => $item->material->code,
                'name' => $item->material->name,
                'specifications' => $item->material->specifications,
                'unit' => $item->material->unit,
                'quantity' => (int) $item->requested_qty,
                'rate_period_label' => $item->rate_period_type->label(),
                'unit_rate' => (float) $item->unit_rate,
                'duration_days' => (int) $item->duration_days,
                'billing_units' => (float) $item->billing_units,
                'calculation_summary' => $item->calculation_summary,
                'line_subtotal' => (float) $item->line_subtotal,
            ])->values()->all(),
            'totals' => [
                'currency' => $order->currency,
                'subtotal' => (float) $order->subtotal,
                'delivery_charge' => (float) $order->delivery_charge,
                'discount_amount' => (float) $order->discount_amount,
                'tax_rate' => (float) $order->tax_rate,
                'tax_amount' => (float) $order->tax_amount,
                'total_amount' => (float) $order->total_amount,
                'deposit_amount' => (float) $order->deposit_amount,
            ],
            'terms' => [
                'payment_terms_days' => (int) $settings->default_payment_terms_days,
                'footer_notes' => $settings->document_footer_notes,
            ],
        ];
    }

    /**
     * Issue (assign sequential PK- number if new) and return the Consolidated Price-Free Packlist.
     *
     * @return array<string, mixed>
     */
    public function issuePacklist(RentalOrder $order, User $actor, ?Request $request = null): array
    {
        $settings = CompanySetting::current();

        if (! $order->packlist_number) {
            DB::transaction(function () use ($order, $settings, $actor, $request): void {
                $order->refresh();
                if ($order->packlist_number) {
                    return;
                }

                $packlistNumber = $this->nextOrderDocNumber(
                    column: 'packlist_number',
                    prefix: $settings->packlist_prefix ?: 'PK-',
                );

                $order->update([
                    'packlist_number' => $packlistNumber,
                    'packlist_issued_at' => now(),
                ]);

                $this->auditLogger->log(
                    action: 'document.packlist_issued',
                    summary: sprintf('Issued price-free packlist %s for order %s.', $packlistNumber, $order->order_number),
                    auditable: $order,
                    newValues: ['packlist_number' => $packlistNumber, 'order_number' => $order->order_number],
                    actor: $actor,
                    request: $request,
                );
            });
        }

        return $this->packlistPayload($order->fresh());
    }

    /**
     * Build consolidated price-free packlist strictly excluding all prices & supplier costs.
     *
     * @return array<string, mixed>
     */
    public function packlistPayload(RentalOrder $order): array
    {
        $settings = CompanySetting::current();
        $order->load([
            'customer:id,name,contact_person,phone,billing_address',
            'jobSite:id,site_name,address,site_contact,phone,delivery_notes',
            'items.material',
            'items.allocations.location:id,code,name',
            'items.allocations.supplier:id,name',
        ]);

        // Group across order items by material_id so customer/store sees one consolidated row per material
        $consolidated = [];

        foreach ($order->items as $item) {
            $mat = $item->material;
            $matId = $mat->id;

            if (! isset($consolidated[$matId])) {
                $consolidated[$matId] = [
                    'material_id' => $mat->id,
                    'code' => $mat->code,
                    'name' => $mat->name,
                    'category' => $mat->category,
                    'specifications' => $mat->specifications,
                    'unit' => $mat->unit,
                    'weight_kg' => $mat->weight_kg,
                    'photo_url' => $mat->photo_path ? url('storage/'.$mat->photo_path) : null,
                    'total_qty' => 0,
                    'dispatched_qty' => 0,
                    'remaining_qty' => 0,
                    'estimated_weight_kg' => 0.0,
                    'sources' => [],
                ];
            }

            if ($item->allocations->isEmpty()) {
                $consolidated[$matId]['total_qty'] += (int) $item->requested_qty;
                $consolidated[$matId]['remaining_qty'] += (int) $item->requested_qty;
            } else {
                foreach ($item->allocations as $alloc) {
                    $qty = (int) $alloc->allocated_qty;
                    $disp = (int) $alloc->dispatched_qty;
                    $consolidated[$matId]['total_qty'] += $qty;
                    $consolidated[$matId]['dispatched_qty'] += $disp;
                    $consolidated[$matId]['remaining_qty'] += max(0, $qty - $disp);

                    $consolidated[$matId]['sources'][] = [
                        'source_type' => $alloc->source_type->value,
                        'source_label' => $alloc->source_type->label(),
                        'origin' => $alloc->source_type === AllocationSourceType::Owned
                            ? sprintf('%s (%s)', $alloc->location?->name ?? 'Yard', $alloc->location?->code ?? '')
                            : ($alloc->supplier?->name ?? 'External Supplier'),
                        'delivery_mode_label' => $alloc->delivery_mode?->label(),
                        'quantity' => $qty,
                        'dispatched_qty' => $disp,
                    ];
                }
            }

            if ($mat->weight_kg !== null) {
                $consolidated[$matId]['estimated_weight_kg'] = round(
                    $consolidated[$matId]['total_qty'] * (float) $mat->weight_kg,
                    2,
                );
            }
        }

        $itemsList = array_values($consolidated);

        return [
            'document_type' => 'packlist',
            'title' => 'Consolidated Packlist',
            'price_free' => true,
            'document_number' => $order->packlist_number ?? 'PREVIEW',
            'is_issued' => $order->packlist_number !== null,
            'issued_at' => $order->packlist_issued_at?->toISOString(),
            'company' => $this->companyBlock($settings),
            'order' => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'status' => $order->status->value,
                'status_label' => $order->status->label(),
                'start_date' => $order->start_date?->format('Y-m-d'),
                'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                'is_mixed_source' => (bool) $order->is_mixed_source,
            ],
            'customer' => [
                'name' => $order->customer->name,
                'contact_person' => $order->customer->contact_person,
                'phone' => $order->customer->phone,
            ],
            'job_site' => $order->jobSite ? [
                'site_name' => $order->jobSite->site_name,
                'address' => $order->jobSite->address,
                'site_contact' => $order->jobSite->site_contact,
                'phone' => $order->jobSite->phone,
                'delivery_notes' => $order->jobSite->delivery_notes,
            ] : null,
            'items' => $itemsList,
            'summary' => [
                'total_line_items' => count($itemsList),
                'total_units' => array_sum(array_column($itemsList, 'total_qty')),
                'total_weight_kg' => round(array_sum(array_column($itemsList, 'estimated_weight_kg')), 2),
            ],
        ];
    }

    /**
     * Build Delivery Note payload linked to a physical Dispatch.
     *
     * @return array<string, mixed>
     */
    public function deliveryNotePayload(Dispatch $dispatch): array
    {
        $settings = CompanySetting::current();

        $dispatch->load([
            'rentalOrder.customer:id,name,contact_person,phone,billing_address',
            'rentalOrder.jobSite:id,site_name,address,site_contact,phone',
            'dispatcher:id,name,email',
            'items.material:id,code,name,specifications,unit,weight_kg',
            'items.location:id,code,name',
            'items.supplier:id,name',
        ]);

        $order = $dispatch->rentalOrder;

        return [
            'document_type' => 'delivery_note',
            'title' => 'Delivery Note',
            'document_number' => $dispatch->delivery_note_number,
            'dispatch_number' => $dispatch->dispatch_number,
            'dispatch_date' => $dispatch->dispatch_date?->format('Y-m-d'),
            'company' => $this->companyBlock($settings),
            'order' => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'start_date' => $order->start_date?->format('Y-m-d'),
                'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
            ],
            'customer' => [
                'name' => $order->customer->name,
                'contact_person' => $order->customer->contact_person,
                'phone' => $order->customer->phone,
            ],
            'job_site' => $order->jobSite ? [
                'site_name' => $order->jobSite->site_name,
                'address' => $order->jobSite->address,
                'site_contact' => $order->jobSite->site_contact,
                'phone' => $order->jobSite->phone,
            ] : null,
            'logistics' => [
                'destination' => $dispatch->destination,
                'driver_name' => $dispatch->driver_name,
                'driver_phone' => $dispatch->driver_phone,
                'vehicle_plate' => $dispatch->vehicle_plate,
                'receiver_name' => $dispatch->receiver_name,
                'dispatched_by' => $dispatch->dispatcher?->name,
                'notes' => $dispatch->notes,
            ],
            'items' => $dispatch->items->map(fn ($di) => [
                'id' => $di->id,
                'code' => $di->material->code,
                'name' => $di->material->name,
                'specifications' => $di->material->specifications,
                'unit' => $di->material->unit,
                'source_type' => $di->source_type->value,
                'source_label' => $di->source_type->label(),
                'origin' => $di->source_type === AllocationSourceType::Owned
                    ? sprintf('%s (%s)', $di->location?->name ?? 'Yard', $di->location?->code ?? '')
                    : ($di->supplier?->name ?? 'Supplier'),
                'quantity' => (int) $di->quantity,
                'notes' => $di->notes,
            ])->values()->all(),
            'total_units' => (int) $dispatch->items->sum('quantity'),
            'footer_notes' => $settings->document_footer_notes,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function companyBlock(CompanySetting $settings): array
    {
        return [
            'company_name' => $settings->company_name,
            'legal_name' => $settings->legal_name,
            'email' => $settings->email,
            'phone' => $settings->phone,
            'address' => $settings->address,
            'tax_id' => $settings->tax_id,
        ];
    }

    private function nextOrderDocNumber(string $column, string $prefix): string
    {
        $existing = RentalOrder::query()
            ->where($column, 'like', $prefix.'%')
            ->pluck($column);

        $max = 0;
        $prefixLen = strlen($prefix);

        foreach ($existing as $num) {
            $tail = substr((string) $num, $prefixLen);
            if ($tail !== '' && ctype_digit($tail)) {
                $max = max($max, (int) $tail);
            }
        }

        return sprintf('%s%04d', $prefix, $max + 1);
    }
}
