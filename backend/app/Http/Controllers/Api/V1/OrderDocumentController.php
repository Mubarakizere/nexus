<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Dispatch;
use App\Models\RentalOrder;
use App\Services\DocumentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OrderDocumentController extends Controller
{
    public function __construct(private readonly DocumentService $documentService)
    {
    }

    public function proforma(RentalOrder $rentalOrder): JsonResponse
    {
        return response()->json([
            'document' => $this->documentService->proformaPayload($rentalOrder),
        ]);
    }

    public function issueProforma(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        return response()->json([
            'message' => 'Proforma invoice issued.',
            'document' => $this->documentService->issueProforma($rentalOrder, $request->user(), $request),
        ]);
    }

    public function packlist(RentalOrder $rentalOrder): JsonResponse
    {
        return response()->json([
            'document' => $this->documentService->packlistPayload($rentalOrder),
        ]);
    }

    public function issuePacklist(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        return response()->json([
            'message' => 'Consolidated packlist issued.',
            'document' => $this->documentService->issuePacklist($rentalOrder, $request->user(), $request),
        ]);
    }

    public function deliveryNote(Dispatch $dispatch): JsonResponse
    {
        return response()->json([
            'document' => $this->documentService->deliveryNotePayload($dispatch),
        ]);
    }
}
