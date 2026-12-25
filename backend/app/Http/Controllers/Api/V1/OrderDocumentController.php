<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Dispatch;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\RentalOrder;
use App\Services\AuditLogger;
use App\Services\DocumentDeliveryService;
use App\Services\DocumentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class OrderDocumentController extends Controller
{
    public function __construct(
        private readonly DocumentService $documentService,
        private readonly DocumentDeliveryService $deliveryService,
        private readonly AuditLogger $auditLogger,
    ) {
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

    public function proformaPdf(Request $request, RentalOrder $rentalOrder): Response
    {
        return $this->downloadPdfResponse('proforma', $rentalOrder->id, $request);
    }

    public function proformaEmail(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        return $this->sendEmailResponse($request, 'proforma', $rentalOrder->id);
    }

    public function proformaWhatsapp(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        return $this->sendWhatsappResponse($request, 'proforma', $rentalOrder->id);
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

    public function packlistPdf(Request $request, RentalOrder $rentalOrder): Response
    {
        return $this->downloadPdfResponse('packlist', $rentalOrder->id, $request);
    }

    public function packlistEmail(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        return $this->sendEmailResponse($request, 'packlist', $rentalOrder->id);
    }

    public function packlistWhatsapp(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        return $this->sendWhatsappResponse($request, 'packlist', $rentalOrder->id);
    }

    public function deliveryNote(Dispatch $dispatch): JsonResponse
    {
        return response()->json([
            'document' => $this->documentService->deliveryNotePayload($dispatch),
        ]);
    }

    public function deliveryNotePdf(Request $request, Dispatch $dispatch): Response
    {
        return $this->downloadPdfResponse('delivery-note', $dispatch->id, $request);
    }

    public function deliveryNoteEmail(Request $request, Dispatch $dispatch): JsonResponse
    {
        return $this->sendEmailResponse($request, 'delivery-note', $dispatch->id);
    }

    public function deliveryNoteWhatsapp(Request $request, Dispatch $dispatch): JsonResponse
    {
        return $this->sendWhatsappResponse($request, 'delivery-note', $dispatch->id);
    }

    public function closingReport(RentalOrder $rentalOrder): JsonResponse
    {
        return response()->json([
            'document' => $this->documentService->closingReportPayload($rentalOrder),
        ]);
    }

    public function closingReportPdf(Request $request, RentalOrder $rentalOrder): Response
    {
        return $this->downloadPdfResponse('closing-report', $rentalOrder->id, $request);
    }

    public function closingReportEmail(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        return $this->sendEmailResponse($request, 'closing-report', $rentalOrder->id);
    }

    public function closingReportWhatsapp(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        return $this->sendWhatsappResponse($request, 'closing-report', $rentalOrder->id);
    }

    public function finalInvoice(Invoice $invoice): JsonResponse
    {
        return response()->json([
            'document' => $this->documentService->finalInvoicePayload($invoice),
        ]);
    }

    public function finalInvoicePdf(Request $request, Invoice $invoice): Response
    {
        return $this->downloadPdfResponse('final-invoice', $invoice->id, $request);
    }

    public function finalInvoiceEmail(Request $request, Invoice $invoice): JsonResponse
    {
        return $this->sendEmailResponse($request, 'final-invoice', $invoice->id);
    }

    public function finalInvoiceWhatsapp(Request $request, Invoice $invoice): JsonResponse
    {
        return $this->sendWhatsappResponse($request, 'final-invoice', $invoice->id);
    }

    public function paymentReceipt(Payment $payment): JsonResponse
    {
        return response()->json([
            'document' => $this->documentService->paymentReceiptPayload($payment),
        ]);
    }

    public function paymentReceiptPdf(Request $request, Payment $payment): Response
    {
        return $this->downloadPdfResponse('payment-receipt', $payment->id, $request);
    }

    public function paymentReceiptEmail(Request $request, Payment $payment): JsonResponse
    {
        return $this->sendEmailResponse($request, 'payment-receipt', $payment->id);
    }

    public function paymentReceiptWhatsapp(Request $request, Payment $payment): JsonResponse
    {
        return $this->sendWhatsappResponse($request, 'payment-receipt', $payment->id);
    }

    public function signedPdf(string $kind, int $recordId): Response
    {
        $rendered = $this->deliveryService->renderPdf($kind, $recordId);

        return response($rendered['binary'], 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => sprintf('inline; filename="%s"', $rendered['filename']),
        ]);
    }

    private function downloadPdfResponse(string $kind, int $recordId, Request $request): Response
    {
        $rendered = $this->deliveryService->renderPdf($kind, $recordId);

        $this->auditLogger->log(
            action: 'document.pdf_downloaded',
            summary: sprintf('Downloaded PDF %s (%s).', $rendered['doc']['document_number'], $rendered['label']),
            auditable: $rendered['auditable'],
            newValues: [
                'document_type' => $kind,
                'document_number' => $rendered['doc']['document_number'],
                'filename' => $rendered['filename'],
            ],
            actor: $request->user(),
            request: $request,
        );

        return response($rendered['binary'], 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => sprintf('attachment; filename="%s"', $rendered['filename']),
        ]);
    }

    private function sendEmailResponse(Request $request, string $kind, int $recordId): JsonResponse
    {
        $validated = $request->validate([
            'recipient_email' => ['required', 'email', 'max:255'],
            'subject' => ['nullable', 'string', 'max:200'],
            'message' => ['nullable', 'string', 'max:4000'],
        ]);

        return response()->json(
            $this->deliveryService->sendDocumentEmail($kind, $recordId, $validated, $request->user(), $request)
        );
    }

    private function sendWhatsappResponse(Request $request, string $kind, int $recordId): JsonResponse
    {
        $validated = $request->validate([
            'phone' => ['nullable', 'string', 'max:40'],
            'message' => ['nullable', 'string', 'max:4000'],
            'include_pdf_link' => ['nullable', 'boolean'],
            'send_via_api' => ['nullable', 'boolean'],
        ]);

        return response()->json(
            $this->deliveryService->shareWhatsapp($kind, $recordId, $validated, $request->user(), $request)
        );
    }
}
