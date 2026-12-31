<?php

use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\AvailabilityController;
use App\Http\Controllers\Api\V1\CompanySettingController;
use App\Http\Controllers\Api\V1\ControlCenterController;
use App\Http\Controllers\Api\V1\CreditNoteController;
use App\Http\Controllers\Api\V1\CustomerController;
use App\Http\Controllers\Api\V1\DispatchController;
use App\Http\Controllers\Api\V1\FoundationController;
use App\Http\Controllers\Api\V1\InvoiceController;
use App\Http\Controllers\Api\V1\JobSiteController;
use App\Http\Controllers\Api\V1\LocationController;
use App\Http\Controllers\Api\V1\MaterialCategoryController;
use App\Http\Controllers\Api\V1\MaterialController;
use App\Http\Controllers\Api\V1\NotificationController;
use App\Http\Controllers\Api\V1\OrderDocumentController;
use App\Http\Controllers\Api\V1\PurchaseController;
use App\Http\Controllers\Api\V1\RatePlanController;
use App\Http\Controllers\Api\V1\RentalOrderController;
use App\Http\Controllers\Api\V1\RepairTicketController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\ReturnInspectionController;
use App\Http\Controllers\Api\V1\SearchController;
use App\Http\Controllers\Api\V1\StockController;
use App\Http\Controllers\Api\V1\StockReservationController;
use App\Http\Controllers\Api\V1\SupplierController;
use App\Http\Controllers\Api\V1\SupplierPaymentController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    Route::get('/health', [FoundationController::class, 'health']);

    Route::post('/auth/login', [AuthController::class, 'login']);

    Route::get('/shared-documents/{kind}/{recordId}/pdf', [OrderDocumentController::class, 'signedPdf'])
        ->middleware('signed')
        ->whereIn('kind', ['proforma', 'packlist', 'delivery-note', 'closing-report', 'final-invoice', 'payment-receipt'])
        ->whereNumber('recordId')
        ->name('api.documents.signed-pdf');

    Route::middleware(['auth:sanctum', 'active'])->group(function () {
        Route::get('/auth/me', [AuthController::class, 'me']);
        Route::post('/auth/logout', [AuthController::class, 'logout']);

        Route::get('/roles', [FoundationController::class, 'roles']);
        Route::get('/foundation/overview', [FoundationController::class, 'overview']);
        Route::get('/search', SearchController::class);
        Route::get('/company-settings', [CompanySettingController::class, 'show']);

        Route::get('/notifications/summary', [NotificationController::class, 'summary']);
        Route::get('/notifications', [NotificationController::class, 'index']);
        Route::post('/notifications/mark-all-read', [NotificationController::class, 'markAllRead']);
        Route::patch('/notifications/{notification}/read', [NotificationController::class, 'markRead']);

        Route::middleware('role:admin')->group(function () {
            Route::put('/company-settings', [CompanySettingController::class, 'update']);
            Route::post('/company-settings/test-email', [CompanySettingController::class, 'testEmail']);
            Route::post('/company-settings/media/{type}', [CompanySettingController::class, 'uploadMedia'])
                ->whereIn('type', ['logo', 'stamp', 'signature']);
            Route::delete('/company-settings/media/{type}', [CompanySettingController::class, 'deleteMedia'])
                ->whereIn('type', ['logo', 'stamp', 'signature']);
            Route::get('/users', [UserController::class, 'index']);
            Route::post('/users', [UserController::class, 'store']);
            Route::put('/users/{user}', [UserController::class, 'update']);
            Route::delete('/users/{user}', [UserController::class, 'destroy']);
        });

        Route::middleware('role:admin,manager')->group(function () {
            Route::get('/audit-logs', [AuditLogController::class, 'index']);
            Route::post('/notifications/scan', [NotificationController::class, 'scan']);
            Route::get('/control-center', [ControlCenterController::class, 'index']);
        });

        Route::middleware('role:admin,manager,store,sales')->group(function () {
            Route::get('/locations', [LocationController::class, 'index']);
            Route::get('/suppliers', [SupplierController::class, 'index']);
            Route::get('/material-categories', [MaterialCategoryController::class, 'index']);
            Route::get('/materials', [MaterialController::class, 'index']);
            Route::get('/materials/{material}', [MaterialController::class, 'show']);
            Route::get('/stock', [StockController::class, 'index']);
            Route::get('/stock/movements', [StockController::class, 'movements']);
            Route::get('/repair-tickets', [RepairTicketController::class, 'index']);
        });

        Route::middleware('role:admin,manager,store,finance')->group(function () {
            Route::get('/purchases', [PurchaseController::class, 'index']);
            Route::get('/supplier-payments', [SupplierPaymentController::class, 'index']);
            Route::get('/supplier-payments/payables', [SupplierPaymentController::class, 'payables']);
            Route::get('/supplier-payments/{supplierPayment}/voucher/pdf', [SupplierPaymentController::class, 'voucherPdf']);
        });

        Route::middleware('role:admin,manager,store')->group(function () {
            Route::post('/locations', [LocationController::class, 'store']);
            Route::put('/locations/{location}', [LocationController::class, 'update']);
            Route::delete('/locations/{location}', [LocationController::class, 'destroy']);

            Route::post('/suppliers', [SupplierController::class, 'store']);
            Route::put('/suppliers/{supplier}', [SupplierController::class, 'update']);
            Route::delete('/suppliers/{supplier}', [SupplierController::class, 'destroy']);

            Route::post('/material-categories', [MaterialCategoryController::class, 'store']);
            Route::put('/material-categories/{materialCategory}', [MaterialCategoryController::class, 'update']);
            Route::delete('/material-categories/{materialCategory}', [MaterialCategoryController::class, 'destroy']);

            Route::post('/materials', [MaterialController::class, 'store']);
            Route::put('/materials/{material}', [MaterialController::class, 'update']);
            Route::delete('/materials/{material}', [MaterialController::class, 'destroy']);
            Route::post('/materials/{material}/photo', [MaterialController::class, 'uploadPhoto']);

            Route::post('/stock/opening', [StockController::class, 'recordOpening']);
            Route::post('/stock/adjust', [StockController::class, 'adjust']);
            Route::post('/stock/transfer', [StockController::class, 'transfer']);

            Route::post('/purchases', [PurchaseController::class, 'store']);
            Route::post('/repair-tickets', [RepairTicketController::class, 'store']);
            Route::post('/repair-tickets/{repairTicket}/complete', [RepairTicketController::class, 'complete']);
        });

        Route::middleware('role:admin,manager,sales,store,finance')->group(function () {
            Route::get('/customers', [CustomerController::class, 'index']);
            Route::get('/customers/{customer}', [CustomerController::class, 'show']);
            Route::get('/job-sites', [JobSiteController::class, 'index']);
            Route::get('/rate-plans', [RatePlanController::class, 'index']);
            Route::get('/availability', [AvailabilityController::class, 'index']);
            Route::get('/stock-reservations', [StockReservationController::class, 'index']);
            Route::get('/rental-orders', [RentalOrderController::class, 'index']);
            Route::get('/rental-orders/{rentalOrder}', [RentalOrderController::class, 'show']);
            Route::get('/rental-orders/{rentalOrder}/documents/packlist', [OrderDocumentController::class, 'packlist']);
            Route::get('/rental-orders/{rentalOrder}/documents/packlist/pdf', [OrderDocumentController::class, 'packlistPdf']);
            Route::get('/dispatches', [DispatchController::class, 'index']);
            Route::get('/dispatches/{dispatch}', [DispatchController::class, 'show']);
            Route::get('/dispatches/{dispatch}/delivery-note', [OrderDocumentController::class, 'deliveryNote']);
            Route::get('/dispatches/{dispatch}/delivery-note/pdf', [OrderDocumentController::class, 'deliveryNotePdf']);
            Route::post('/dispatches/{dispatch}/delivery-note/email', [OrderDocumentController::class, 'deliveryNoteEmail']);
            Route::post('/dispatches/{dispatch}/delivery-note/whatsapp', [OrderDocumentController::class, 'deliveryNoteWhatsapp']);

            Route::get('/return-inspections', [ReturnInspectionController::class, 'index']);
            Route::get('/return-inspections/{returnInspection}', [ReturnInspectionController::class, 'show']);
            Route::get('/supplier-returns', [ReturnInspectionController::class, 'supplierReturns']);
            Route::get('/rental-orders/{rentalOrder}/documents/closing-report', [OrderDocumentController::class, 'closingReport']);
            Route::get('/rental-orders/{rentalOrder}/documents/closing-report/pdf', [OrderDocumentController::class, 'closingReportPdf']);
            Route::post('/rental-orders/{rentalOrder}/documents/closing-report/email', [OrderDocumentController::class, 'closingReportEmail']);
            Route::post('/rental-orders/{rentalOrder}/documents/closing-report/whatsapp', [OrderDocumentController::class, 'closingReportWhatsapp']);
        });

        Route::middleware('role:admin,manager,sales,finance')->group(function () {
            Route::get('/rental-orders/{rentalOrder}/documents/proforma', [OrderDocumentController::class, 'proforma']);
            Route::post('/rental-orders/{rentalOrder}/proforma', [OrderDocumentController::class, 'issueProforma']);
            Route::get('/rental-orders/{rentalOrder}/documents/proforma/pdf', [OrderDocumentController::class, 'proformaPdf']);
            Route::post('/rental-orders/{rentalOrder}/documents/proforma/email', [OrderDocumentController::class, 'proformaEmail']);
            Route::post('/rental-orders/{rentalOrder}/documents/proforma/whatsapp', [OrderDocumentController::class, 'proformaWhatsapp']);
        });

        Route::middleware('role:admin,manager,sales,store')->group(function () {
            Route::post('/rental-orders/{rentalOrder}/packlist', [OrderDocumentController::class, 'issuePacklist']);
            Route::post('/rental-orders/{rentalOrder}/documents/packlist/email', [OrderDocumentController::class, 'packlistEmail']);
            Route::post('/rental-orders/{rentalOrder}/documents/packlist/whatsapp', [OrderDocumentController::class, 'packlistWhatsapp']);
        });

        Route::middleware('role:admin,manager,store')->group(function () {
            Route::post('/rental-orders/{rentalOrder}/dispatch', [DispatchController::class, 'storeForOrder']);
            Route::post('/dispatches/{dispatch}/receiver-signature', [DispatchController::class, 'uploadReceiverSignature']);
            Route::post('/rental-orders/{rentalOrder}/returns', [ReturnInspectionController::class, 'storeForOrder']);
            Route::post('/order-allocations/{orderAllocation}/supplier-return', [ReturnInspectionController::class, 'recordSupplierReturn']);
        });

        Route::middleware('role:admin,manager,sales')->group(function () {
            Route::post('/customers', [CustomerController::class, 'store']);
            Route::put('/customers/{customer}', [CustomerController::class, 'update']);
            Route::delete('/customers/{customer}', [CustomerController::class, 'destroy']);

            Route::post('/customers/{customer}/job-sites', [JobSiteController::class, 'store']);
            Route::post('/job-sites', [JobSiteController::class, 'store']);
            Route::put('/job-sites/{jobSite}', [JobSiteController::class, 'update']);
            Route::delete('/job-sites/{jobSite}', [JobSiteController::class, 'destroy']);

            Route::post('/stock-reservations', [StockReservationController::class, 'store']);

            Route::post('/rental-orders', [RentalOrderController::class, 'store']);
            Route::put('/rental-orders/{rentalOrder}', [RentalOrderController::class, 'update']);
            Route::post('/rental-orders/{rentalOrder}/confirm', [RentalOrderController::class, 'confirm']);
            Route::post('/rental-orders/{rentalOrder}/cancel', [RentalOrderController::class, 'cancel']);
            Route::delete('/rental-orders/{rentalOrder}', [RentalOrderController::class, 'destroy']);
        });

        Route::middleware('role:admin,manager,sales,store')->group(function () {
            Route::patch('/stock-reservations/{stockReservation}', [StockReservationController::class, 'update']);
        });

        Route::middleware('role:admin,manager')->group(function () {
            Route::post('/rate-plans', [RatePlanController::class, 'store']);
            Route::put('/rate-plans/{ratePlan}', [RatePlanController::class, 'update']);
            Route::delete('/rate-plans/{ratePlan}', [RatePlanController::class, 'destroy']);
        });

        Route::middleware('role:admin,manager,finance')->group(function () {
            Route::get('/invoices', [InvoiceController::class, 'index']);
            Route::get('/invoices/{invoice}', [InvoiceController::class, 'show']);
            Route::get('/rental-orders/{rentalOrder}/invoice-preview', [InvoiceController::class, 'previewForOrder']);
            Route::post('/rental-orders/{rentalOrder}/invoices', [InvoiceController::class, 'storeForOrder']);

            Route::get('/payments', [InvoiceController::class, 'payments']);
            Route::post('/invoices/{invoice}/payments', [InvoiceController::class, 'recordPayment']);
            Route::get('/credit-notes', [CreditNoteController::class, 'index']);
            Route::post('/credit-notes', [CreditNoteController::class, 'store']);
            Route::post('/supplier-payments', [SupplierPaymentController::class, 'store']);

            Route::get('/invoices/{invoice}/document', [OrderDocumentController::class, 'finalInvoice']);
            Route::get('/invoices/{invoice}/document/pdf', [OrderDocumentController::class, 'finalInvoicePdf']);
            Route::post('/invoices/{invoice}/document/email', [OrderDocumentController::class, 'finalInvoiceEmail']);
            Route::post('/invoices/{invoice}/document/whatsapp', [OrderDocumentController::class, 'finalInvoiceWhatsapp']);

            Route::get('/payments/{payment}/receipt', [OrderDocumentController::class, 'paymentReceipt']);
            Route::get('/payments/{payment}/receipt/pdf', [OrderDocumentController::class, 'paymentReceiptPdf']);
            Route::post('/payments/{payment}/receipt/email', [OrderDocumentController::class, 'paymentReceiptEmail']);
            Route::post('/payments/{payment}/receipt/whatsapp', [OrderDocumentController::class, 'paymentReceiptWhatsapp']);
        });

        Route::middleware('role:admin,manager,sales,finance')->group(function () {
            Route::get('/reports/{reportKey}', [ReportController::class, 'show'])
                ->whereIn('reportKey', [
                    'rentals-revenue',
                    'customer-balances',
                    'customer-returns',
                    'stock-status',
                    'owned-vs-supplier',
                    'invoice-ageing',
                    'damage-loss',
                ]);
            Route::get('/reports/{reportKey}/csv', [ReportController::class, 'exportCsv'])
                ->whereIn('reportKey', [
                    'rentals-revenue',
                    'customer-balances',
                    'customer-returns',
                    'stock-status',
                    'owned-vs-supplier',
                    'invoice-ageing',
                    'damage-loss',
                ]);
        });
    });
});
