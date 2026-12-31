<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Models\CompanySetting;
use App\Models\SupplierPayment;
use App\Services\DocumentService;
use App\Services\SupplierPaymentService;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

class SupplierPaymentController extends Controller
{
    public function __construct(
        private readonly SupplierPaymentService $service,
        private readonly DocumentService $documentService,
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $query = SupplierPayment::query()
            ->with([
                'supplier:id,name',
                'rentalOrder:id,order_number',
                'purchase:id,reference_no',
                'orderAllocation.orderItem.material:id,code,name',
                'recorder:id,name',
            ])
            ->orderByDesc('payment_date')
            ->orderByDesc('id');

        if ($request->filled('supplier_id')) {
            $query->where('supplier_id', (int) $request->integer('supplier_id'));
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('payment_number', 'like', "%{$search}%")
                    ->orWhere('reference', 'like', "%{$search}%")
                    ->orWhereHas('supplier', fn ($sq) => $sq->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('rentalOrder', fn ($oq) => $oq->where('order_number', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 30), 1), 100);
        $paginator = $query->paginate($perPage);

        $rows = collect($paginator->items())->map(fn (SupplierPayment $p) => [
            'id' => $p->id,
            'payment_number' => $p->payment_number,
            'supplier_id' => $p->supplier_id,
            'supplier_name' => $p->supplier?->name ?? '',
            'order_allocation_id' => $p->order_allocation_id,
            'rental_order_id' => $p->rental_order_id,
            'order_number' => $p->rentalOrder?->order_number,
            'purchase_id' => $p->purchase_id,
            'purchase_reference_no' => $p->purchase?->reference_no,
            'material_name' => $p->orderAllocation?->orderItem?->material?->name,
            'amount' => (float) $p->amount,
            'currency' => $p->currency,
            'payment_date' => $p->payment_date?->format('Y-m-d'),
            'payment_method' => $p->payment_method->value,
            'payment_method_label' => $p->payment_method->label(),
            'reference' => $p->reference,
            'notes' => $p->notes,
            'recorded_by_name' => $p->recorder?->name,
            'created_at' => $p->created_at?->toISOString(),
        ])->all();

        return response()->json([
            'data' => $rows,
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function payables(Request $request): JsonResponse
    {
        $data = $this->service->payables([
            'supplier_id' => $request->input('supplier_id'),
            'search' => $request->input('search'),
        ]);

        return response()->json(['data' => $data]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'supplier_id' => ['required', 'integer', 'exists:suppliers,id'],
            'order_allocation_id' => ['nullable', 'integer', 'exists:order_allocations,id'],
            'purchase_id' => ['nullable', 'integer', 'exists:purchases,id'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'currency' => ['nullable', 'string', 'max:10'],
            'payment_date' => ['required', 'date'],
            'payment_method' => ['required', 'string', Rule::in(array_column(PaymentMethod::cases(), 'value'))],
            'reference' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $payment = $this->service->recordPayment($validated, $request->user(), $request);

        return response()->json([
            'message' => sprintf('Supplier payment %s recorded.', $payment->payment_number),
            'payment' => [
                'id' => $payment->id,
                'payment_number' => $payment->payment_number,
                'supplier_id' => $payment->supplier_id,
                'supplier_name' => $payment->supplier?->name ?? '',
                'order_allocation_id' => $payment->order_allocation_id,
                'rental_order_id' => $payment->rental_order_id,
                'order_number' => $payment->rentalOrder?->order_number,
                'purchase_id' => $payment->purchase_id,
                'purchase_reference_no' => $payment->purchase?->reference_no,
                'amount' => (float) $payment->amount,
                'currency' => $payment->currency,
                'payment_date' => $payment->payment_date?->format('Y-m-d'),
                'payment_method' => $payment->payment_method->value,
                'payment_method_label' => $payment->payment_method->label(),
                'reference' => $payment->reference,
                'notes' => $payment->notes,
                'recorded_by_name' => $payment->recorder?->name,
            ],
        ], 201);
    }

    public function voucherPdf(SupplierPayment $supplierPayment): Response
    {
        $doc = $this->documentService->supplierPaymentVoucherPayload($supplierPayment);
        $settings = CompanySetting::current();

        $toDataUri = static function (?string $path): ?string {
            if (! $path || ! Storage::disk('public')->exists($path)) {
                return null;
            }
            $mime = Storage::disk('public')->mimeType($path) ?: 'image/png';
            $bytes = Storage::disk('public')->get($path);

            return sprintf('data:%s;base64,%s', $mime, base64_encode($bytes));
        };

        $media = [
            'logo_data_uri' => $toDataUri($settings->logo_path),
            'stamp_data_uri' => $toDataUri($settings->stamp_path),
            'signature_data_uri' => $toDataUri($settings->signature_path),
        ];

        $pdf = Pdf::loadView('documents.supplier-payment-voucher', [
            'doc' => $doc,
            'media' => $media,
        ])->setPaper('a4', 'portrait');

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => sprintf('inline; filename="%s.pdf"', $doc['document_number']),
        ]);
    }
}
