<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\RepairTicket;
use App\Services\RepairTicketService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class RepairTicketController extends Controller
{
    public function __construct(private readonly RepairTicketService $service)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = RepairTicket::query()
            ->with([
                'material:id,code,name,unit',
                'location:id,code,name',
                'opener:id,name',
                'completer:id,name',
            ])
            ->orderByDesc('opened_date')
            ->orderByDesc('id');

        if ($status = trim((string) $request->string('status'))) {
            $query->where('status', $status);
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('ticket_number', 'like', "%{$search}%")
                    ->orWhere('vendor_name', 'like', "%{$search}%")
                    ->orWhere('issue_description', 'like', "%{$search}%")
                    ->orWhereHas('material', fn ($mq) => $mq->where('name', 'like', "%{$search}%")->orWhere('code', 'like', "%{$search}%"));
            });
        }

        $openTickets = RepairTicket::query()->whereIn('status', ['open', 'in_progress', 'partial'])->get();
        $unitsInRepair = (int) $openTickets->sum(fn (RepairTicket $t) => $t->remainingQty());
        $totalCost = round((float) RepairTicket::query()->sum('actual_cost'), 2);
        $repairedUnits = (int) RepairTicket::query()->sum('repaired_qty');

        $perPage = min(max((int) $request->integer('per_page', 25), 1), 100);
        $paginator = $query->paginate($perPage);

        $rows = collect($paginator->items())->map(fn (RepairTicket $t) => $this->serializeTicket($t))->all();

        return response()->json([
            'data' => $rows,
            'summary' => [
                'open_tickets_count' => $openTickets->count(),
                'units_in_repair' => $unitsInRepair,
                'total_actual_cost' => $totalCost,
                'repaired_units' => $repairedUnits,
            ],
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'material_id' => ['required', 'integer', 'exists:materials,id'],
            'location_id' => ['required', 'integer', 'exists:locations,id'],
            'source_condition' => ['required', 'string', Rule::in(['damaged', 'under_repair'])],
            'quantity' => ['required', 'integer', 'min:1'],
            'vendor_name' => ['nullable', 'string', 'max:255'],
            'estimated_cost' => ['nullable', 'numeric', 'min:0'],
            'opened_date' => ['nullable', 'date'],
            'expected_completion_date' => ['nullable', 'date'],
            'issue_description' => ['required', 'string', 'max:500'],
        ]);

        $ticket = $this->service->openTicket($validated, $request->user(), $request);

        return response()->json([
            'message' => sprintf('Repair ticket %s opened.', $ticket->ticket_number),
            'ticket' => $this->serializeTicket($ticket),
        ], 201);
    }

    public function complete(Request $request, RepairTicket $repairTicket): JsonResponse
    {
        $validated = $request->validate([
            'repaired_qty' => ['required', 'integer', 'min:0'],
            'scrapped_qty' => ['required', 'integer', 'min:0'],
            'actual_cost' => ['nullable', 'numeric', 'min:0'],
            'completed_date' => ['nullable', 'date'],
            'resolution_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $ticket = $this->service->completeTicket($repairTicket, $validated, $request->user(), $request);

        return response()->json([
            'message' => sprintf('Repair ticket %s updated.', $ticket->ticket_number),
            'ticket' => $this->serializeTicket($ticket),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeTicket(RepairTicket $t): array
    {
        return [
            'id' => $t->id,
            'ticket_number' => $t->ticket_number,
            'material_id' => $t->material_id,
            'material_code' => $t->material?->code ?? '',
            'material_name' => $t->material?->name ?? '',
            'material_unit' => $t->material?->unit ?? '',
            'location_id' => $t->location_id,
            'location_name' => $t->location?->name ?? '',
            'source_condition' => $t->source_condition,
            'quantity' => (int) $t->quantity,
            'repaired_qty' => (int) $t->repaired_qty,
            'scrapped_qty' => (int) $t->scrapped_qty,
            'remaining_qty' => $t->remainingQty(),
            'status' => $t->status,
            'vendor_name' => $t->vendor_name,
            'estimated_cost' => (float) $t->estimated_cost,
            'actual_cost' => (float) $t->actual_cost,
            'currency' => $t->currency,
            'opened_date' => $t->opened_date?->format('Y-m-d'),
            'expected_completion_date' => $t->expected_completion_date?->format('Y-m-d'),
            'completed_date' => $t->completed_date?->format('Y-m-d'),
            'issue_description' => $t->issue_description,
            'resolution_notes' => $t->resolution_notes,
            'opened_by_name' => $t->opener?->name,
            'completed_by_name' => $t->completer?->name,
        ];
    }
}
