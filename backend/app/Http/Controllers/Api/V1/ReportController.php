<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ReportController extends Controller
{
    public function __construct(
        private readonly ReportService $reportService,
        private readonly AuditLogger $auditLogger,
    ) {
    }

    public function show(Request $request, string $reportKey): JsonResponse|Response
    {
        $validated = $request->validate([
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'customer_id' => ['nullable', 'integer', 'min:1'],
            'supplier_id' => ['nullable', 'integer', 'min:1'],
            'location_id' => ['nullable', 'integer', 'min:1'],
            'material_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', 'string', 'max:40'],
            'urgency' => ['nullable', 'string', 'max:40'],
            'group_by' => ['nullable', 'in:month,day'],
            'search' => ['nullable', 'string', 'max:120'],
            'only_with_balance' => ['nullable', 'boolean'],
            'export' => ['nullable', 'in:json,csv'],
        ]);

        $report = $this->reportService->generate($reportKey, $validated);

        if (($validated['export'] ?? 'json') === 'csv') {
            return $this->csvResponse($request, $report);
        }

        return response()->json([
            'report' => $report,
        ]);
    }

    public function exportCsv(Request $request, string $reportKey): Response
    {
        $validated = $request->validate([
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'customer_id' => ['nullable', 'integer', 'min:1'],
            'supplier_id' => ['nullable', 'integer', 'min:1'],
            'location_id' => ['nullable', 'integer', 'min:1'],
            'material_id' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', 'string', 'max:40'],
            'urgency' => ['nullable', 'string', 'max:40'],
            'group_by' => ['nullable', 'in:month,day'],
            'search' => ['nullable', 'string', 'max:120'],
            'only_with_balance' => ['nullable', 'boolean'],
        ]);

        $report = $this->reportService->generate($reportKey, $validated);

        return $this->csvResponse($request, $report);
    }

    /**
     * @param  array<string, mixed>  $report
     */
    private function csvResponse(Request $request, array $report): Response
    {
        $csv = $this->reportService->toCsv($report);
        $filename = sprintf('nexus-%s-%s.csv', $report['report_key'], now()->format('Y-m-d'));

        $this->auditLogger->log(
            action: 'report.exported',
            summary: sprintf('Exported CSV report: %s (%d rows).', $report['title'], count($report['rows'])),
            newValues: [
                'report_key' => $report['report_key'],
                'rows_count' => count($report['rows']),
                'filters' => $report['filters'] ?? [],
            ],
            actor: $request->user(),
            request: $request,
        );

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => sprintf('attachment; filename="%s"', $filename),
        ]);
    }
}
