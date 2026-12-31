<?php

namespace App\Services;

use App\Enums\AllocationSourceType;
use App\Enums\RatePeriodType;
use App\Models\CompanySetting;
use App\Models\Dispatch;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\RentalOrder;
use App\Models\SupplierPayment;
use App\Models\User;
use App\Support\CurrencyWords;
use Carbon\Carbon;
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
        $order->load(['customer', 'jobSite', 'parentOrder:id,order_number', 'items.material:id,code,name,unit,category,specifications,replacement_value']);

        $validUntil = $order->created_at
            ? $order->created_at->copy()->addDays((int) $settings->default_payment_terms_days)->format('Y-m-d')
            : now()->addDays((int) $settings->default_payment_terms_days)->format('Y-m-d');

        $agreement = $this->agreementPayload($order, $settings);
        $issuedAt = $order->proforma_issued_at ? Carbon::parse($order->proforma_issued_at) : now();

        return [
            'document_type' => 'proforma',
            'title' => 'Scaffolds Rental Service Summary Agreement',
            'document_number' => $order->proforma_number ?? 'PREVIEW',
            'is_issued' => $order->proforma_number !== null,
            'issued_at' => $order->proforma_issued_at?->toISOString(),
            'issued_date_formatted' => $issuedAt->format('l, F j, Y'),
            'issued_date_medium' => $issuedAt->format('j F Y'),
            'city' => $this->companyCity($settings),
            'valid_until' => $validUntil,
            'company' => $this->companyBlock($settings),
            'order' => $agreement['order'],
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
            'agreement' => $agreement['breakdown'],
            'items' => $agreement['items'],
            'replacement_items' => $agreement['replacement_items'],
            'totals' => $agreement['totals'],
            'terms' => $agreement['terms'],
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
            'customer:id,name,contact_person,phone,email,billing_address',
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
                'email' => $order->customer->email,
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
     * Build Delivery Note payload linked to a physical Dispatch (client-template logistics & balance sheet, price-free).
     *
     * @return array<string, mixed>
     */
    public function deliveryNotePayload(Dispatch $dispatch): array
    {
        $settings = CompanySetting::current();

        $dispatch->load([
            'rentalOrder.customer:id,name,contact_person,phone,email,billing_address,tax_id',
            'rentalOrder.jobSite:id,site_name,address,site_contact,phone',
            'rentalOrder.parentOrder:id,order_number',
            'rentalOrder.items.material:id,code,name,unit,category,specifications,photo_path',
            'rentalOrder.items.allocations:id,rental_order_item_id,allocated_qty,dispatched_qty,returned_qty',
            'rentalOrder.dispatches' => fn ($q) => $q->where('id', '<=', $dispatch->id)->with('items')->orderBy('id'),
            'dispatcher:id,name,email',
            'items.material:id,code,name,specifications,unit,weight_kg,photo_path',
            'items.location:id,code,name',
            'items.supplier:id,name',
        ]);

        $order = $dispatch->rentalOrder;
        $dispatchCarbon = $dispatch->dispatch_date ? Carbon::parse($dispatch->dispatch_date) : now();

        $thisDispatchByMaterial = [];
        foreach ($dispatch->items as $di) {
            $thisDispatchByMaterial[$di->material_id] = ($thisDispatchByMaterial[$di->material_id] ?? 0) + (int) $di->quantity;
        }

        $cumulativeDispatchedByMaterial = [];
        foreach ($order->dispatches as $pastDispatch) {
            foreach ($pastDispatch->items as $pdi) {
                $cumulativeDispatchedByMaterial[$pdi->material_id] =
                    ($cumulativeDispatchedByMaterial[$pdi->material_id] ?? 0) + (int) $pdi->quantity;
            }
        }

        $materialRows = [];
        foreach ($order->items as $orderItem) {
            $mat = $orderItem->material;
            if (! $mat) {
                continue;
            }

            if (! isset($materialRows[$mat->id])) {
                $materialRows[$mat->id] = [
                    'material_id' => $mat->id,
                    'code' => $mat->code,
                    'name' => $mat->name,
                    'specifications' => $mat->specifications,
                    'unit' => $mat->unit,
                    'photo_url' => $mat->photo_path ? url('storage/'.$mat->photo_path) : null,
                    'ordered_qty' => 0,
                    'returned_qty' => 0,
                ];
            }

            $materialRows[$mat->id]['ordered_qty'] += (int) $orderItem->requested_qty;
            $materialRows[$mat->id]['returned_qty'] += (int) $orderItem->allocations->sum('returned_qty');
        }

        foreach ($dispatch->items as $di) {
            $mat = $di->material;
            if ($mat && ! isset($materialRows[$mat->id])) {
                $materialRows[$mat->id] = [
                    'material_id' => $mat->id,
                    'code' => $mat->code,
                    'name' => $mat->name,
                    'specifications' => $mat->specifications,
                    'unit' => $mat->unit,
                    'photo_url' => $mat->photo_path ? url('storage/'.$mat->photo_path) : null,
                    'ordered_qty' => 0,
                    'returned_qty' => 0,
                ];
            }
        }

        $deliveryRows = [];
        $lineNo = 1;
        foreach ($materialRows as $matId => $row) {
            $orderedQty = (int) $row['ordered_qty'];
            $dispatchedTotal = (int) ($cumulativeDispatchedByMaterial[$matId] ?? 0);
            $thisTripQty = (int) ($thisDispatchByMaterial[$matId] ?? 0);
            $returnedQty = (int) $row['returned_qty'];
            $gatepassVariance = $dispatchedTotal - $orderedQty;
            $remainingFinal = max(0, $dispatchedTotal - $returnedQty);

            $status = $dispatchedTotal < $orderedQty
                ? 'partial'
                : ($dispatchedTotal > $orderedQty ? 'over' : 'complete');

            $deliveryRows[] = [
                'line_no' => $lineNo++,
                'material_id' => $matId,
                'code' => $row['code'],
                'name' => $row['name'],
                'specifications' => $row['specifications'],
                'unit' => $row['unit'],
                'photo_url' => $row['photo_url'],
                'ordered_qty' => $orderedQty,
                'this_dispatch_qty' => $thisTripQty,
                'dispatched_cumulative_qty' => $dispatchedTotal,
                'gatepass_variance_qty' => $gatepassVariance,
                'total_owned_qty' => $dispatchedTotal,
                'returned_qty' => $returnedQty,
                'remaining_final_qty' => $remainingFinal,
                'balance_status' => $status,
            ];
        }

        $customerName = trim((string) $order->customer->name);
        $nameParts = preg_split('/\s+/', $customerName) ?: [];
        $shortCustomerName = strtoupper((string) ($nameParts[0] ?? $customerName));

        return [
            'document_type' => 'delivery_note',
            'title' => 'DELIVERY NOTE',
            'price_free' => true,
            'document_number' => $dispatch->delivery_note_number,
            'dispatch_id' => $dispatch->id,
            'dispatch_number' => $dispatch->dispatch_number,
            'dispatch_date' => $dispatchCarbon->format('Y-m-d'),
            'dispatch_date_long' => $dispatchCarbon->format('l, j F Y'),
            'dispatch_date_medium' => $dispatchCarbon->format('j F Y'),
            'dispatch_short_tag' => strtoupper($dispatchCarbon->format('jS M')),
            'city' => $this->companyCity($settings),
            'company' => $this->companyBlock($settings),
            'order' => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'status' => $order->status->value,
                'status_label' => $order->status->label(),
                'start_date' => $order->start_date?->format('Y-m-d'),
                'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                'return_due_date' => $order->return_due_date?->format('Y-m-d'),
                'is_extension' => (bool) $order->is_extension,
                'parent_order_number' => $order->parentOrder?->order_number,
            ],
            'customer' => [
                'name' => $order->customer->name,
                'short_name' => $shortCustomerName,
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
            'logistics' => [
                'destination' => $dispatch->destination,
                'project_plot_no' => $dispatch->project_plot_no ?: $order->jobSite?->site_name,
                'driver_name' => $dispatch->driver_name,
                'driver_phone' => $dispatch->driver_phone,
                'vehicle_plate' => $dispatch->vehicle_plate,
                'receiver_name' => $dispatch->receiver_name,
                'receiver_signature_url' => $dispatch->receiver_signature_path ? url('storage/'.$dispatch->receiver_signature_path) : null,
                'dispatched_by' => $dispatch->dispatcher?->name,
                'notes' => $dispatch->notes,
            ],
            'delivery_rows' => $deliveryRows,
            'items' => $dispatch->items->map(fn ($di) => [
                'id' => $di->id,
                'material_id' => $di->material_id,
                'code' => $di->material->code,
                'name' => $di->material->name,
                'specifications' => $di->material->specifications,
                'unit' => $di->material->unit,
                'photo_url' => $di->material->photo_path ? url('storage/'.$di->material->photo_path) : null,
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
     * Build shared client-template agreement breakdown, replacement prices, and amount-in-words.
     *
     * @return array<string, mixed>
     */
    private function agreementPayload(RentalOrder $order, CompanySetting $settings): array
    {
        $startDate = $order->start_date?->format('Y-m-d');
        $endDate = $order->expected_return_date?->format('Y-m-d');
        $durationDays = ($startDate && $endDate)
            ? max(1, Carbon::parse($startDate)->diffInDays(Carbon::parse($endDate)) + 1)
            : 1;

        $returnDue = $order->return_due_date
            ?? ($order->expected_return_date ? Carbon::parse($order->expected_return_date)->addDay() : null);

        $serializedItems = $order->items->map(fn ($item) => [
            'id' => $item->id,
            'code' => $item->material->code,
            'name' => $item->material->name,
            'specifications' => $item->material->specifications,
            'unit' => $item->material->unit,
            'quantity' => (int) $item->requested_qty,
            'rate_period_type' => $item->rate_period_type->value,
            'rate_period_label' => $item->rate_period_type->label(),
            'unit_rate' => (float) $item->unit_rate,
            'daily_line_total' => $item->rate_period_type === RatePeriodType::Daily
                ? round((int) $item->requested_qty * (float) $item->unit_rate, 2)
                : null,
            'duration_days' => (int) $item->duration_days,
            'billing_units' => (float) $item->billing_units,
            'calculation_summary' => $item->calculation_summary,
            'line_subtotal' => (float) $item->line_subtotal,
        ])->values();

        $dailyItems = $serializedItems->filter(fn ($i) => $i['rate_period_type'] === RatePeriodType::Daily->value)->values()->all();
        $otherItems = $serializedItems->filter(fn ($i) => $i['rate_period_type'] !== RatePeriodType::Daily->value)->values()->all();

        $dailyRateTotal = round(array_sum(array_map(fn ($i) => (float) ($i['daily_line_total'] ?? 0), $dailyItems)), 2);
        $dailyRentalTotal = round(array_sum(array_map(fn ($i) => (float) $i['line_subtotal'], $dailyItems)), 2);
        $otherTotal = round(array_sum(array_map(fn ($i) => (float) $i['line_subtotal'], $otherItems)), 2);

        $replacementItems = [];
        foreach ($order->items as $item) {
            $mat = $item->material;
            if (! $mat || $mat->replacement_value === null) {
                continue;
            }
            $replacementItems[$mat->id] = [
                'material_id' => $mat->id,
                'code' => $mat->code,
                'name' => $mat->name,
                'unit' => $mat->unit,
                'replacement_value' => (float) $mat->replacement_value,
            ];
        }

        $clauses = array_merge(
            CompanySetting::defaultAgreementClauses(),
            is_array($settings->agreement_clauses) ? $settings->agreement_clauses : [],
        );

        return [
            'order' => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'status' => $order->status->value,
                'status_label' => $order->status->label(),
                'is_extension' => (bool) $order->is_extension,
                'parent_order_number' => $order->parentOrder?->order_number,
                'start_date' => $startDate,
                'start_date_formatted' => $startDate ? Carbon::parse($startDate)->format('d-M-y') : null,
                'expected_return_date' => $endDate,
                'expected_return_date_formatted' => $endDate ? Carbon::parse($endDate)->format('d-M-y') : null,
                'return_due_date' => $returnDue?->format('Y-m-d'),
                'return_due_date_formatted' => $returnDue?->format('l, F j, Y'),
                'duration_days' => $durationDays,
                'rate_period_label' => $order->rate_period_type->label(),
                'currency' => $order->currency,
                'notes' => $order->notes,
            ],
            'items' => $serializedItems->all(),
            'breakdown' => [
                'duration_days' => $durationDays,
                'daily_items' => $dailyItems,
                'other_items' => $otherItems,
                'daily_rate_total' => $dailyRateTotal,
                'daily_rental_total' => $dailyRentalTotal,
                'other_total' => $otherTotal,
            ],
            'replacement_items' => array_values($replacementItems),
            'totals' => [
                'currency' => $order->currency,
                'subtotal' => (float) $order->subtotal,
                'delivery_charge' => (float) $order->delivery_charge,
                'discount_amount' => (float) $order->discount_amount,
                'tax_rate' => (float) $order->tax_rate,
                'tax_amount' => (float) $order->tax_amount,
                'total_amount' => (float) $order->total_amount,
                'deposit_amount' => (float) $order->deposit_amount,
                'amount_in_words' => CurrencyWords::toWords((float) $order->total_amount, $order->currency),
            ],
            'terms' => [
                'payment_terms_days' => (int) $settings->default_payment_terms_days,
                'payment_accounts' => $settings->payment_accounts ?? [],
                'clauses' => $clauses,
                'footer_notes' => $settings->document_footer_notes,
            ],
        ];
    }

    /**
     * Build Return & Closing Report reconciling ordered, dispatched, returned by condition, and supplier closures.
     *
     * @return array<string, mixed>
     */
    public function closingReportPayload(RentalOrder $order): array
    {
        $settings = CompanySetting::current();

        $order->load([
            'customer:id,name,contact_person,phone,email,billing_address',
            'jobSite:id,site_name,address,site_contact,phone',
            'items.material:id,code,name,unit,specifications,replacement_value',
            'items.allocations.supplier:id,name,phone',
            'returnInspections.inspector:id,name,email',
            'returnInspections.items.material:id,code,name,unit',
        ]);

        $conditionByMaterial = [];
        $inspectionsList = [];

        foreach ($order->returnInspections->sortBy('id') as $insp) {
            $inspUnits = 0;
            foreach ($insp->items as $ri) {
                $mId = $ri->material_id;
                if (! isset($conditionByMaterial[$mId])) {
                    $conditionByMaterial[$mId] = [
                        'good' => 0,
                        'damaged' => 0,
                        'under_repair' => 0,
                        'lost' => 0,
                        'repair_fee' => 0.0,
                        'replacement_fee' => 0.0,
                    ];
                }
                $conditionByMaterial[$mId]['good'] += (int) $ri->returned_good_qty;
                $conditionByMaterial[$mId]['damaged'] += (int) $ri->damaged_qty;
                $conditionByMaterial[$mId]['under_repair'] += (int) $ri->under_repair_qty;
                $conditionByMaterial[$mId]['lost'] += (int) $ri->lost_qty;
                $conditionByMaterial[$mId]['repair_fee'] += (float) $ri->repair_fee;
                $conditionByMaterial[$mId]['replacement_fee'] += (float) $ri->replacement_fee;
                $inspUnits += $ri->totalAccountedQty();
            }

            $inspectionsList[] = [
                'id' => $insp->id,
                'return_number' => $insp->return_number,
                'return_date' => $insp->return_date?->format('Y-m-d'),
                'inspector_name' => $insp->inspector?->name,
                'total_units' => $inspUnits,
                'total_repair_fee' => (float) $insp->total_repair_fee,
                'total_replacement_fee' => (float) $insp->total_replacement_fee,
                'notes' => $insp->notes,
            ];
        }

        $itemsMap = [];
        $supplierObligations = [];

        foreach ($order->items as $orderItem) {
            $mat = $orderItem->material;
            if (! $mat) {
                continue;
            }
            if (! isset($itemsMap[$mat->id])) {
                $cond = $conditionByMaterial[$mat->id] ?? [
                    'good' => 0, 'damaged' => 0, 'under_repair' => 0, 'lost' => 0, 'repair_fee' => 0.0, 'replacement_fee' => 0.0,
                ];
                $itemsMap[$mat->id] = [
                    'material_id' => $mat->id,
                    'code' => $mat->code,
                    'name' => $mat->name,
                    'unit' => $mat->unit,
                    'ordered_qty' => 0,
                    'dispatched_qty' => 0,
                    'returned_good_qty' => $cond['good'],
                    'damaged_qty' => $cond['damaged'],
                    'under_repair_qty' => $cond['under_repair'],
                    'lost_qty' => $cond['lost'],
                    'total_returned_qty' => 0,
                    'remaining_out_qty' => 0,
                    'repair_fee' => round($cond['repair_fee'], 2),
                    'replacement_fee' => round($cond['replacement_fee'], 2),
                ];
            }

            $itemsMap[$mat->id]['ordered_qty'] += (int) $orderItem->requested_qty;

            foreach ($orderItem->allocations as $alloc) {
                $itemsMap[$mat->id]['dispatched_qty'] += (int) $alloc->dispatched_qty;
                $itemsMap[$mat->id]['total_returned_qty'] += (int) $alloc->returned_qty;

                if ($alloc->source_type === AllocationSourceType::Supplier && $alloc->dispatched_qty > 0) {
                    $supplierObligations[] = [
                        'allocation_id' => $alloc->id,
                        'supplier_name' => $alloc->supplier?->name ?? 'Supplier',
                        'material_name' => $mat->name,
                        'dispatched_qty' => (int) $alloc->dispatched_qty,
                        'returned_from_customer_qty' => (int) $alloc->returned_qty,
                        'supplier_returned_qty' => (int) $alloc->supplier_returned_qty,
                        'remaining_supplier_return_qty' => $alloc->remainingSupplierReturnQty(),
                        'supplier_return_due_date' => $alloc->supplier_return_due_date?->format('Y-m-d'),
                        'supplier_status' => $alloc->supplier_status,
                    ];
                }
            }
        }

        $itemsList = array_values(array_map(function (array $row): array {
            $row['remaining_out_qty'] = max(0, $row['dispatched_qty'] - $row['total_returned_qty']);

            return $row;
        }, $itemsMap));

        $orderPrefix = $settings->order_prefix ?: 'ORD-';
        $tail = str_starts_with($order->order_number, $orderPrefix)
            ? substr($order->order_number, strlen($orderPrefix))
            : (string) $order->id;

        return [
            'document_type' => 'closing_report',
            'title' => 'Return & Closing Report',
            'document_number' => 'CLS-'.$tail,
            'issued_date_formatted' => now()->format('l, F j, Y'),
            'city' => $this->companyCity($settings),
            'company' => $this->companyBlock($settings),
            'order' => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'status' => $order->status->value,
                'status_label' => $order->status->label(),
                'start_date' => $order->start_date?->format('Y-m-d'),
                'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                'currency' => $order->currency,
            ],
            'customer' => [
                'name' => $order->customer->name,
                'contact_person' => $order->customer->contact_person,
                'phone' => $order->customer->phone,
                'email' => $order->customer->email,
            ],
            'job_site' => $order->jobSite ? [
                'site_name' => $order->jobSite->site_name,
                'address' => $order->jobSite->address,
                'site_contact' => $order->jobSite->site_contact,
                'phone' => $order->jobSite->phone,
            ] : null,
            'items' => $itemsList,
            'inspections' => $inspectionsList,
            'supplier_obligations' => $supplierObligations,
            'summary' => [
                'total_ordered' => array_sum(array_column($itemsList, 'ordered_qty')),
                'total_dispatched' => array_sum(array_column($itemsList, 'dispatched_qty')),
                'total_good' => array_sum(array_column($itemsList, 'returned_good_qty')),
                'total_damaged' => array_sum(array_column($itemsList, 'damaged_qty')),
                'total_under_repair' => array_sum(array_column($itemsList, 'under_repair_qty')),
                'total_lost' => array_sum(array_column($itemsList, 'lost_qty')),
                'total_returned' => array_sum(array_column($itemsList, 'total_returned_qty')),
                'total_remaining_out' => array_sum(array_column($itemsList, 'remaining_out_qty')),
                'total_repair_fee' => round(array_sum(array_column($itemsList, 'repair_fee')), 2),
                'total_replacement_fee' => round(array_sum(array_column($itemsList, 'replacement_fee')), 2),
                'currency' => $order->currency,
            ],
        ];
    }

    /**
     * Build Final Invoice document payload (supports invoice statement, payments, and balance due).
     *
     * @return array<string, mixed>
     */
    public function finalInvoicePayload(Invoice $invoice): array
    {
        $settings = CompanySetting::current();

        $invoice->load([
            'customer:id,name,contact_person,phone,email,billing_address,tax_id',
            'rentalOrder.jobSite:id,site_name,address,site_contact,phone',
            'rentalOrder.items.material:id,code,name,unit,specifications,replacement_value',
            'items.material:id,code,name,unit',
            'payments.recorder:id,name,email',
        ]);

        $order = $invoice->rentalOrder;
        $agreement = $this->agreementPayload($order, $settings);
        $issueCarbon = $invoice->issue_date ? Carbon::parse($invoice->issue_date) : now();
        $isOverdue = $invoice->isEffectivelyOverdue();
        $effectiveLabel = $isOverdue ? 'Overdue' : $invoice->status->label();

        return [
            'document_type' => 'final_invoice',
            'title' => 'FINAL RENTAL INVOICE & STATEMENT',
            'invoice_id' => $invoice->id,
            'document_number' => $invoice->invoice_number,
            'issue_date' => $issueCarbon->format('Y-m-d'),
            'issue_date_medium' => $issueCarbon->format('j F Y'),
            'due_date' => $invoice->due_date?->format('Y-m-d'),
            'due_date_formatted' => $invoice->due_date ? Carbon::parse($invoice->due_date)->format('l, F j, Y') : null,
            'status' => $isOverdue ? 'overdue' : $invoice->status->value,
            'status_label' => $effectiveLabel,
            'city' => $this->companyCity($settings),
            'company' => $this->companyBlock($settings),
            'order' => $agreement['order'],
            'customer' => [
                'name' => $invoice->customer->name,
                'contact_person' => $invoice->customer->contact_person,
                'phone' => $invoice->customer->phone,
                'email' => $invoice->customer->email,
                'billing_address' => $invoice->customer->billing_address,
                'tax_id' => $invoice->customer->tax_id,
            ],
            'job_site' => $order->jobSite ? [
                'site_name' => $order->jobSite->site_name,
                'address' => $order->jobSite->address,
                'site_contact' => $order->jobSite->site_contact,
                'phone' => $order->jobSite->phone,
            ] : null,
            'invoice_items' => $invoice->items->map(fn ($item) => [
                'id' => $item->id,
                'item_type' => $item->item_type,
                'description' => $item->description,
                'quantity' => (float) $item->quantity,
                'unit_price' => (float) $item->unit_price,
                'duration_days' => (int) $item->duration_days,
                'line_total' => (float) $item->line_total,
            ])->values()->all(),
            'payments' => $invoice->payments->map(fn ($pay) => [
                'id' => $pay->id,
                'receipt_number' => $pay->receipt_number,
                'payment_date' => $pay->payment_date?->format('Y-m-d'),
                'amount' => (float) $pay->amount,
                'payment_method_label' => $pay->payment_method->label(),
                'reference_no' => $pay->reference_no,
            ])->values()->all(),
            'totals' => [
                'currency' => $invoice->currency,
                'subtotal' => (float) $invoice->subtotal,
                'late_fee' => (float) $invoice->late_fee,
                'delivery_charge' => (float) $invoice->delivery_charge,
                'repair_fee' => (float) $invoice->repair_fee,
                'replacement_fee' => (float) $invoice->replacement_fee,
                'discount_amount' => (float) $invoice->discount_amount,
                'tax_rate' => (float) $invoice->tax_rate,
                'tax_amount' => (float) $invoice->tax_amount,
                'deposit_applied' => (float) $invoice->deposit_applied,
                'total_amount' => (float) $invoice->total_amount,
                'paid_amount' => (float) $invoice->paid_amount,
                'balance_due' => (float) $invoice->balance_due,
                'amount_in_words' => CurrencyWords::toWords((float) $invoice->total_amount, $invoice->currency),
                'balance_in_words' => CurrencyWords::toWords((float) $invoice->balance_due, $invoice->currency),
            ],
            'terms' => $agreement['terms'],
            'notes' => $invoice->notes,
        ];
    }

    /**
     * Build Official Payment Receipt payload.
     *
     * @return array<string, mixed>
     */
    public function paymentReceiptPayload(Payment $payment): array
    {
        $settings = CompanySetting::current();

        $payment->load([
            'invoice.rentalOrder:id,order_number',
            'customer:id,name,contact_person,phone,email,billing_address,tax_id',
            'recorder:id,name,email',
        ]);

        $invoice = $payment->invoice;
        $payCarbon = $payment->payment_date ? Carbon::parse($payment->payment_date) : now();
        $isOverdue = $invoice->isEffectivelyOverdue();

        return [
            'document_type' => 'payment_receipt',
            'title' => 'OFFICIAL PAYMENT RECEIPT',
            'payment_id' => $payment->id,
            'document_number' => $payment->receipt_number,
            'payment_date' => $payCarbon->format('Y-m-d'),
            'payment_date_medium' => $payCarbon->format('j F Y'),
            'city' => $this->companyCity($settings),
            'company' => $this->companyBlock($settings),
            'order' => [
                'id' => $invoice->rental_order_id,
                'order_number' => $invoice->rentalOrder?->order_number ?? '',
            ],
            'customer' => [
                'name' => $payment->customer->name,
                'contact_person' => $payment->customer->contact_person,
                'phone' => $payment->customer->phone,
                'email' => $payment->customer->email,
            ],
            'invoice' => [
                'id' => $invoice->id,
                'invoice_number' => $invoice->invoice_number,
                'order_number' => $invoice->rentalOrder?->order_number ?? '',
                'total_amount' => (float) $invoice->total_amount,
                'paid_amount' => (float) $invoice->paid_amount,
                'balance_due' => (float) $invoice->balance_due,
                'currency' => $invoice->currency,
                'status_label' => $isOverdue ? 'Overdue' : $invoice->status->label(),
            ],
            'payment' => [
                'amount' => (float) $payment->amount,
                'amount_in_words' => CurrencyWords::toWords((float) $payment->amount, $invoice->currency),
                'payment_method' => $payment->payment_method->value,
                'payment_method_label' => $payment->payment_method->label(),
                'payment_account_label' => $payment->payment_account_label,
                'reference_no' => $payment->reference_no,
                'notes' => $payment->notes,
                'recorder_name' => $payment->recorder?->name,
            ],
        ];
    }

    /**
     * Build payload for a Supplier Payment Voucher (SPAY-).
     *
     * @return array<string, mixed>
     */
    public function supplierPaymentVoucherPayload(SupplierPayment $payment): array
    {
        $payment->loadMissing([
            'supplier:id,name,contact_person,phone,email',
            'rentalOrder:id,order_number',
            'purchase:id,reference_no',
            'orderAllocation.orderItem.material:id,code,name',
            'recorder:id,name',
        ]);

        $settings = CompanySetting::current();
        $currency = $payment->currency ?: ($settings->currency ?: 'RWF');

        $appliedTo = 'General Supplier Account';
        if ($payment->rentalOrder) {
            $mat = $payment->orderAllocation?->orderItem?->material?->name;
            $appliedTo = $mat
                ? sprintf('%s (%s)', $payment->rentalOrder->order_number, $mat)
                : $payment->rentalOrder->order_number;
        } elseif ($payment->purchase) {
            $appliedTo = sprintf('Purchase %s', $payment->purchase->reference_no);
        }

        return [
            'document_type' => 'supplier_payment_voucher',
            'document_number' => $payment->payment_number,
            'payment_date' => $payment->payment_date?->format('Y-m-d'),
            'payment_date_medium' => $payment->payment_date?->format('d M Y'),
            'company' => $this->companyBlock($settings),
            'supplier' => [
                'id' => $payment->supplier?->id,
                'name' => $payment->supplier?->name ?? 'Supplier',
                'contact_person' => $payment->supplier?->contact_person,
                'phone' => $payment->supplier?->phone,
                'email' => $payment->supplier?->email,
            ],
            'payment' => [
                'id' => $payment->id,
                'payment_number' => $payment->payment_number,
                'amount' => (float) $payment->amount,
                'currency' => $currency,
                'amount_in_words' => CurrencyWords::toWords((float) $payment->amount, $currency),
                'payment_method' => $payment->payment_method->value,
                'payment_method_label' => $payment->payment_method->label(),
                'reference' => $payment->reference,
                'applied_to' => $appliedTo,
                'notes' => $payment->notes,
                'recorded_by_name' => $payment->recorder?->name,
            ],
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
            'authorized_signatory_name' => $settings->authorized_signatory_name,
            'authorized_signatory_phone' => $settings->authorized_signatory_phone,
            'logo_url' => $settings->logo_url,
            'stamp_url' => $settings->stamp_url,
            'signature_url' => $settings->signature_url,
        ];
    }

    private function companyCity(CompanySetting $settings): string
    {
        if (! empty($settings->address)) {
            if (preg_match('/kigali/i', $settings->address)) {
                return 'Kigali';
            }
            $cityPart = trim(explode(',', $settings->address)[0] ?? '');
            if ($cityPart !== '') {
                return $cityPart;
            }
        }

        return 'Kigali';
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
