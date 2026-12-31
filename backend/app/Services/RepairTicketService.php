<?php

namespace App\Services;

use App\Enums\StockCondition;
use App\Models\CompanySetting;
use App\Models\Location;
use App\Models\Material;
use App\Models\RepairTicket;
use App\Models\StockBalance;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RepairTicketService
{
    public function __construct(
        private readonly StockService $stockService,
        private readonly AuditLogger $auditLogger,
    ) {
    }

    /**
     * Open a repair ticket and move damaged units into under_repair (or track existing under_repair units).
     *
     * @param  array<string, mixed>  $data
     */
    public function openTicket(array $data, User $actor, ?Request $request = null): RepairTicket
    {
        return DB::transaction(function () use ($data, $actor, $request): RepairTicket {
            /** @var Material $material */
            $material = Material::query()->findOrFail((int) $data['material_id']);
            /** @var Location $location */
            $location = Location::query()->findOrFail((int) $data['location_id']);

            $qty = (int) $data['quantity'];
            $source = (string) ($data['source_condition'] ?? 'damaged');
            $ticketNumber = $this->nextTicketNumber();
            $settings = CompanySetting::current();
            $currency = strtoupper(trim((string) ($data['currency'] ?? $settings->currency ?: 'RWF')));

            $balance = StockBalance::query()
                ->where('material_id', $material->id)
                ->where('location_id', $location->id)
                ->lockForUpdate()
                ->first();

            if ($source === 'damaged') {
                $availableDamaged = (int) ($balance?->damaged_qty ?? 0);
                if ($availableDamaged < $qty) {
                    throw ValidationException::withMessages([
                        'quantity' => sprintf('Only %d damaged units exist at %s.', $availableDamaged, $location->name),
                    ]);
                }

                $this->stockService->adjustCondition(
                    material: $material,
                    location: $location,
                    from: StockCondition::Damaged,
                    to: StockCondition::UnderRepair,
                    quantity: $qty,
                    reason: sprintf('Repair ticket %s opened: %s', $ticketNumber, $data['issue_description']),
                    actor: $actor,
                    request: $request,
                );
            } else {
                $availableUnderRepair = (int) ($balance?->under_repair_qty ?? 0);
                if ($availableUnderRepair < $qty) {
                    throw ValidationException::withMessages([
                        'quantity' => sprintf('Only %d under-repair units exist at %s.', $availableUnderRepair, $location->name),
                    ]);
                }
            }

            $ticket = RepairTicket::query()->create([
                'ticket_number' => $ticketNumber,
                'material_id' => $material->id,
                'location_id' => $location->id,
                'source_condition' => $source,
                'quantity' => $qty,
                'status' => 'in_progress',
                'vendor_name' => ! empty($data['vendor_name']) ? trim((string) $data['vendor_name']) : null,
                'estimated_cost' => round((float) ($data['estimated_cost'] ?? 0), 2),
                'actual_cost' => 0,
                'currency' => $currency,
                'opened_date' => $data['opened_date'] ?? now()->format('Y-m-d'),
                'expected_completion_date' => $data['expected_completion_date'] ?? null,
                'issue_description' => trim((string) $data['issue_description']),
                'opened_by' => $actor->id,
            ]);

            $ticket->load(['material:id,code,name,unit', 'location:id,code,name', 'opener:id,name']);

            $this->auditLogger->log(
                action: 'repair_ticket.opened',
                summary: sprintf(
                    'Opened repair ticket %s for %d %s of %s at %s.',
                    $ticket->ticket_number,
                    $qty,
                    $material->unit,
                    $material->name,
                    $location->name,
                ),
                auditable: $ticket,
                newValues: [
                    'ticket_number' => $ticket->ticket_number,
                    'quantity' => $qty,
                    'source_condition' => $source,
                    'vendor_name' => $ticket->vendor_name,
                    'estimated_cost' => $ticket->estimated_cost,
                ],
                actor: $actor,
                request: $request,
            );

            return $ticket;
        });
    }

    /**
     * Log repaired and/or scrapped units on a repair ticket and restore repaired units to available stock.
     *
     * @param  array<string, mixed>  $data
     */
    public function completeTicket(
        RepairTicket $ticket,
        array $data,
        User $actor,
        ?Request $request = null,
    ): RepairTicket {
        return DB::transaction(function () use ($ticket, $data, $actor, $request): RepairTicket {
            /** @var RepairTicket $locked */
            $locked = RepairTicket::query()
                ->with(['material', 'location'])
                ->lockForUpdate()
                ->findOrFail($ticket->id);

            $remaining = $locked->remainingQty();
            if ($remaining <= 0) {
                throw ValidationException::withMessages([
                    'repaired_qty' => 'This repair ticket is already closed.',
                ]);
            }

            $repairedNow = (int) ($data['repaired_qty'] ?? 0);
            $scrappedNow = (int) ($data['scrapped_qty'] ?? 0);

            if ($repairedNow + $scrappedNow <= 0) {
                throw ValidationException::withMessages([
                    'repaired_qty' => 'Enter at least 1 repaired or scrapped unit.',
                ]);
            }

            if ($repairedNow + $scrappedNow > $remaining) {
                throw ValidationException::withMessages([
                    'repaired_qty' => sprintf(
                        'Repaired + scrapped (%d) cannot exceed remaining open quantity (%d).',
                        $repairedNow + $scrappedNow,
                        $remaining,
                    ),
                ]);
            }

            if ($repairedNow > 0) {
                $this->stockService->adjustCondition(
                    material: $locked->material,
                    location: $locked->location,
                    from: StockCondition::UnderRepair,
                    to: StockCondition::Available,
                    quantity: $repairedNow,
                    reason: sprintf('Repair completed (%s)', $locked->ticket_number),
                    actor: $actor,
                    request: $request,
                );
            }

            if ($scrappedNow > 0) {
                $this->stockService->adjustCondition(
                    material: $locked->material,
                    location: $locked->location,
                    from: StockCondition::UnderRepair,
                    to: StockCondition::Lost,
                    quantity: $scrappedNow,
                    reason: sprintf('Written off / unrepairable (%s)', $locked->ticket_number),
                    actor: $actor,
                    request: $request,
                );
            }

            $newRepaired = (int) $locked->repaired_qty + $repairedNow;
            $newScrapped = (int) $locked->scrapped_qty + $scrappedNow;
            $newRemaining = max(0, (int) $locked->quantity - $newRepaired - $newScrapped);

            $newStatus = match (true) {
                $newRemaining > 0 => 'partial',
                $newRepaired === 0 && $newScrapped > 0 => 'scrapped',
                default => 'completed',
            };

            $newActualCost = round((float) $locked->actual_cost + (float) ($data['actual_cost'] ?? 0), 2);

            $locked->update([
                'repaired_qty' => $newRepaired,
                'scrapped_qty' => $newScrapped,
                'actual_cost' => $newActualCost,
                'status' => $newStatus,
                'completed_date' => $newRemaining === 0 ? ($data['completed_date'] ?? now()->format('Y-m-d')) : null,
                'resolution_notes' => $data['resolution_notes'] ?? $locked->resolution_notes,
                'completed_by' => $newRemaining === 0 ? $actor->id : $locked->completed_by,
            ]);

            $locked->load(['material:id,code,name,unit', 'location:id,code,name', 'opener:id,name', 'completer:id,name']);

            $this->auditLogger->log(
                action: 'repair_ticket.updated',
                summary: sprintf(
                    'Logged repair on %s: %d repaired to available, %d scrapped (status: %s).',
                    $locked->ticket_number,
                    $repairedNow,
                    $scrappedNow,
                    $newStatus,
                ),
                auditable: $locked,
                newValues: [
                    'repaired_now' => $repairedNow,
                    'scrapped_now' => $scrappedNow,
                    'actual_cost' => $newActualCost,
                    'status' => $newStatus,
                ],
                actor: $actor,
                request: $request,
            );

            return $locked;
        });
    }

    private function nextTicketNumber(): string
    {
        $prefix = 'RPR-';
        $latest = RepairTicket::query()
            ->where('ticket_number', 'like', $prefix . '%')
            ->orderByDesc('id')
            ->value('ticket_number');

        $next = 1;
        if (is_string($latest) && preg_match('/(\d+)$/', $latest, $m)) {
            $next = (int) $m[1] + 1;
        }

        return sprintf('%s%04d', $prefix, $next);
    }
}
