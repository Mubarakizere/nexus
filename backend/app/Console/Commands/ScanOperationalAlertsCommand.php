<?php

namespace App\Console\Commands;

use App\Services\NotificationService;
use Illuminate\Console\Command;

class ScanOperationalAlertsCommand extends Command
{
    protected $signature = 'nexus:scan-alerts';

    protected $description = 'Scan returns, supplier deadlines, overdue invoices, low stock, and damage/loss logs to emit in-app alerts.';

    public function handle(NotificationService $notificationService): int
    {
        $counts = $notificationService->scanAndDispatch();

        $this->info(sprintf(
            'Alert scan complete: %d notification(s) dispatched (returns=%d, supplier=%d, invoices=%d, low_stock=%d, damage_loss=%d, payables=%d).',
            $counts['total'],
            $counts['customer_return'],
            $counts['supplier_return'],
            $counts['invoice_due'],
            $counts['low_stock'],
            $counts['damage_loss'],
            $counts['supplier_payable'] ?? 0,
        ));

        return self::SUCCESS;
    }
}
