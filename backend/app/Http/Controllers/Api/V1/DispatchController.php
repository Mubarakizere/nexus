<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\DispatchResource;
use App\Models\Dispatch;
use App\Models\RentalOrder;
use App\Services\DispatchService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class DispatchController extends Controller
{
    public function __construct(private readonly DispatchService $dispatchService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Dispatch::query()
            ->with([
                'rentalOrder:id,order_number,customer_id',
                'rentalOrder.customer:id,name',
                'dispatcher:id,name,email',
                'items.material:id,code,name,unit',
                'items.location:id,code,name',
                'items.supplier:id,name',
            ])
            ->latest('dispatch_date')
            ->latest('id');

        if ($orderId = $request->integer('rental_order_id')) {
            $query->where('rental_order_id', $orderId);
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('dispatch_number', 'like', "%{$search}%")
                    ->orWhere('delivery_note_number', 'like', "%{$search}%")
                    ->orWhere('driver_name', 'like', "%{$search}%")
                    ->orWhere('vehicle_plate', 'like', "%{$search}%")
                    ->orWhere('destination', 'like', "%{$search}%")
                    ->orWhereHas('rentalOrder', fn ($ro) => $ro->where('order_number', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 10), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => DispatchResource::collection($paginator->items())->resolve($request),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function show(Request $request, Dispatch $dispatch): JsonResponse
    {
        $dispatch->load([
            'rentalOrder:id,order_number,customer_id',
            'rentalOrder.customer:id,name',
            'dispatcher:id,name,email',
            'items.material:id,code,name,unit',
            'items.location:id,code,name',
            'items.supplier:id,name',
        ]);

        return response()->json([
            'dispatch' => DispatchResource::make($dispatch)->resolve($request),
        ]);
    }

    public function storeForOrder(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        $validated = $request->validate([
            'dispatch_date' => ['required', 'date'],
            'destination' => ['nullable', 'string', 'max:255'],
            'project_plot_no' => ['nullable', 'string', 'max:160'],
            'driver_name' => ['required', 'string', 'max:120'],
            'driver_phone' => ['nullable', 'string', 'max:40'],
            'vehicle_plate' => ['nullable', 'string', 'max:40'],
            'receiver_name' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.order_allocation_id' => ['required', 'integer', 'exists:order_allocations,id'],
            'items.*.quantity' => ['required', 'integer', 'min:1', 'max:1000000'],
            'items.*.notes' => ['nullable', 'string', 'max:500'],
        ]);

        $dispatch = $this->dispatchService->createDispatch(
            order: $rentalOrder,
            data: $validated,
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => sprintf('Dispatched with Delivery Note %s.', $dispatch->delivery_note_number),
            'dispatch' => DispatchResource::make($dispatch)->resolve($request),
        ], 201);
    }

    public function uploadReceiverSignature(Request $request, Dispatch $dispatch): JsonResponse
    {
        $request->validate([
            'signature' => ['required', 'image', 'mimes:png,jpg,jpeg,webp', 'max:4096'],
        ]);

        $previous = $dispatch->receiver_signature_path;
        $newPath = $request->file('signature')->store('dispatches/signatures', 'public');

        $dispatch->update(['receiver_signature_path' => $newPath]);

        if ($previous && Storage::disk('public')->exists($previous)) {
            Storage::disk('public')->delete($previous);
        }

        $dispatch->load([
            'rentalOrder:id,order_number,customer_id',
            'rentalOrder.customer:id,name',
            'dispatcher:id,name,email',
            'items.material:id,code,name,unit',
            'items.location:id,code,name',
            'items.supplier:id,name',
        ]);

        return response()->json([
            'message' => 'Receiver signature uploaded.',
            'dispatch' => DispatchResource::make($dispatch)->resolve($request),
        ]);
    }
}
