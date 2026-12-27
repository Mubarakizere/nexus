<?php

namespace Database\Seeders;

use App\Enums\PaymentMethod;
use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\Purchase;
use App\Models\RatePlan;
use App\Models\ReturnInspection;
use App\Models\Supplier;
use App\Models\User;
use App\Services\DispatchService;
use App\Services\DocumentService;
use App\Services\InvoiceService;
use App\Services\NotificationService;
use App\Services\RentalOrderService;
use App\Services\ReturnInspectionService;
use App\Services\StockService;
use Illuminate\Database\Seeder;

class PilotSeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::query()->where('role', UserRole::Admin->value)->first();
        $sales = User::query()->where('role', UserRole::Sales->value)->first() ?? $admin;
        $store = User::query()->where('role', UserRole::Store->value)->first() ?? $admin;
        $finance = User::query()->where('role', UserRole::Finance->value)->first() ?? $admin;

        if (! $admin || ! $sales || ! $store || ! $finance) {
            return;
        }

        $mainYard = Location::query()->where('code', 'KGL-MAIN')->first();
        $storeB = Location::query()->where('code', 'KGL-STORE')->first() ?? $mainYard;
        $steelSupplier = Supplier::query()->where('name', 'Kigali Steel Scaffolding Ltd')->first();
        $formworkSupplier = Supplier::query()->where('name', 'Rwanda Formwork Supply Co.')->first() ?? $steelSupplier;

        if (! $mainYard || ! $steelSupplier) {
            return;
        }

        $stockService = app(StockService::class);
        $orderService = app(RentalOrderService::class);
        $docService = app(DocumentService::class);
        $dispatchService = app(DispatchService::class);
        $returnService = app(ReturnInspectionService::class);
        $invoiceService = app(InvoiceService::class);

        // 1. Sample Purchase Receiving across both yards
        if (Purchase::query()->count() === 0) {
            $prop350 = Material::query()->where('code', 'PRP-350')->first();
            $clamp = Material::query()->where('code', 'ACC-CLMP')->first();
            $frame = Material::query()->where('code', 'FRM-H170')->first();
            $beam = Material::query()->where('code', 'FWK-H20')->first();

            if ($prop350 && $clamp) {
                $stockService->receivePurchase([
                    'reference_no' => 'PUR-2026-001',
                    'supplier_id' => $steelSupplier->id,
                    'location_id' => $mainYard->id,
                    'purchase_date' => now()->subDays(25)->toDateString(),
                    'notes' => 'Restock batch for high-demand props & couplers',
                    'items' => [
                        ['material_id' => $prop350->id, 'quantity' => 20, 'unit_cost' => 28000],
                        ['material_id' => $clamp->id, 'quantity' => 40, 'unit_cost' => 4500],
                    ],
                ], $admin);
            }

            if ($frame && $beam && $storeB && $formworkSupplier) {
                $stockService->receivePurchase([
                    'reference_no' => 'PUR-2026-002',
                    'supplier_id' => $formworkSupplier->id,
                    'location_id' => $storeB->id,
                    'purchase_date' => now()->subDays(21)->toDateString(),
                    'notes' => 'Overflow Store B expansion stock',
                    'items' => [
                        ['material_id' => $frame->id, 'quantity' => 25, 'unit_cost' => 52000],
                        ['material_id' => $beam->id, 'quantity' => 30, 'unit_cost' => 21000],
                    ],
                ], $admin);
            }
        }

        // 2. Low-stock threshold item to demonstrate Q1 / alert scanner cleanly
        if (! Material::query()->where('code', 'ACC-JACK')->exists()) {
            $accessoriesCat = MaterialCategory::query()->where('name', 'Accessories')->first();
            $jack = Material::query()->create([
                'code' => 'ACC-JACK',
                'name' => 'Galvanized Hollow Jack Base',
                'category_id' => $accessoriesCat?->id,
                'category' => 'Accessories',
                'specifications' => '500mm height · 38mm screw rod · 150x150x6mm base plate',
                'unit' => 'Piece',
                'weight_kg' => 3.8,
                'low_stock_threshold' => 30,
                'replacement_value' => 15000,
                'is_active' => true,
            ]);

            $stockService->recordOpeningStock(
                material: $jack,
                location: $mainYard,
                condition: StockCondition::Available,
                quantity: 18,
                reason: 'Pilot low-stock demo item',
                actor: $admin,
            );

            foreach ([
                [RatePeriodType::Daily, 'Standard Daily', 400],
                [RatePeriodType::Weekly, 'Standard Weekly', 2200],
                [RatePeriodType::Monthly, 'Standard Monthly', 8000],
            ] as [$period, $label, $amount]) {
                RatePlan::query()->create([
                    'material_id' => $jack->id,
                    'name' => $label,
                    'period_type' => $period,
                    'rate_amount' => $amount,
                    'currency' => 'RWF',
                    'applicable_unit' => $jack->unit,
                    'is_active' => true,
                ]);
            }
        }

        // 3. Third pilot customer & job site
        $skyline = Customer::query()->firstOrCreate(
            ['name' => 'Kigali Skyline Construction Ltd'],
            [
                'contact_person' => 'Jean Bosco Nkingiyinka',
                'phone' => '+250 785 478 658',
                'email' => 'projects@kigaliskyline.rw',
                'billing_address' => 'KG 14 Ave, Kimironko, Gasabo',
                'tax_id' => '108843219',
                'notes' => 'Commercial multi-storey contractor',
                'is_active' => true,
            ],
        );

        $skylineSite = JobSite::query()->firstOrCreate(
            ['customer_id' => $skyline->id, 'site_name' => 'Gasabo Commercial Plaza'],
            [
                'address' => 'KG 18 St, Gasabo',
                'site_contact' => 'Jean Bosco',
                'phone' => '+250 785 478 658',
                'is_active' => true,
            ],
        );

        // 4. Full lifecycle pilot orders (returns, damage/loss, invoices, receipts, overdue ageing)
        if (Invoice::query()->count() === 0 && ReturnInspection::query()->count() === 0) {
            $frame = Material::query()->where('code', 'FRM-H170')->first();
            $clamp = Material::query()->where('code', 'ACC-CLMP')->first();
            $prop350 = Material::query()->where('code', 'PRP-350')->first();
            $prop450 = Material::query()->where('code', 'PRP-450')->first();

            $silverback = Customer::query()->where('name', 'Silverback Engineering Rwanda')->first();
            $silverbackSite = $silverback?->jobSites()->first();
            $horizon = Customer::query()->where('name', 'Horizon Civil Builders Ltd')->first();
            $horizonSite = $horizon?->jobSites()->skip(1)->first() ?? $horizon?->jobSites()->first();

            // Scenario A: Closed & Paid order with partial damage & lost item recovery
            if ($frame && $clamp && $silverback) {
                $ordClosed = $orderService->createOrder([
                    'customer_id' => $silverback->id,
                    'job_site_id' => $silverbackSite?->id,
                    'start_date' => now()->subDays(18)->toDateString(),
                    'expected_return_date' => now()->subDays(9)->toDateString(),
                    'rate_period_type' => 'daily',
                    'delivery_charge' => 30000,
                    'deposit_amount' => 150000,
                    'notes' => 'Completed facade bay hire with end-of-job inspection',
                    'items' => [
                        [
                            'material_id' => $frame->id,
                            'requested_qty' => 30,
                            'allocations' => [[
                                'source_type' => 'owned',
                                'location_id' => $mainYard->id,
                                'allocated_qty' => 30,
                            ]],
                        ],
                        [
                            'material_id' => $clamp->id,
                            'requested_qty' => 60,
                            'allocations' => [[
                                'source_type' => 'owned',
                                'location_id' => $mainYard->id,
                                'allocated_qty' => 60,
                            ]],
                        ],
                    ],
                ], $sales, null, true);

                $docService->issueProforma($ordClosed, $sales);
                $docService->issuePacklist($ordClosed, $store);

                $ordClosed->load('items.allocations');
                $allocFrame = $ordClosed->items[0]->allocations[0];
                $allocClamp = $ordClosed->items[1]->allocations[0];

                $dispatchService->createDispatch($ordClosed, [
                    'dispatch_date' => now()->subDays(18)->toDateString(),
                    'destination' => 'Kicukiro Commercial Hub',
                    'driver_name' => 'Mugabo Patrick',
                    'driver_phone' => '+250 783 460 925',
                    'vehicle_plate' => 'RAG 345 K',
                    'receiver_name' => 'Bosco Karemera',
                    'items' => [
                        ['order_allocation_id' => $allocFrame->id, 'quantity' => 30],
                        ['order_allocation_id' => $allocClamp->id, 'quantity' => 60],
                    ],
                ], $store);

                $returnService->recordInspection($ordClosed->fresh(), [
                    'return_date' => now()->subDays(9)->toDateString(),
                    'notes' => '2 H-frames bent and 1 lost on site',
                    'items' => [
                        [
                            'order_allocation_id' => $allocFrame->id,
                            'returned_good_qty' => 27,
                            'damaged_qty' => 2,
                            'under_repair_qty' => 0,
                            'lost_qty' => 1,
                            'repair_fee' => 18000,
                            'lost_fee' => 85000,
                        ],
                        [
                            'order_allocation_id' => $allocClamp->id,
                            'returned_good_qty' => 60,
                            'damaged_qty' => 0,
                            'under_repair_qty' => 0,
                            'lost_qty' => 0,
                        ],
                    ],
                ], $store);

                $inv1 = $invoiceService->issueForOrder($ordClosed->fresh(), [
                    'issue_date' => now()->subDays(8)->toDateString(),
                    'due_date' => now()->addDay()->toDateString(),
                    'notes' => 'Settled after site closeout',
                ], $finance);

                $firstHalf = min(300000.0, (float) $inv1->balance_due);
                if ($firstHalf > 0) {
                    $invoiceService->recordPayment($inv1, [
                        'payment_date' => now()->subDays(6)->toDateString(),
                        'amount' => $firstHalf,
                        'payment_method' => PaymentMethod::MobileMoney->value,
                        'payment_account_label' => 'Mobile Money · 0789 741 770',
                        'reference_no' => 'MOMO-44102',
                    ], $finance);
                }

                $remaining1 = (float) $inv1->fresh()->balance_due;
                if ($remaining1 > 0) {
                    $invoiceService->recordPayment($inv1->fresh(), [
                        'payment_date' => now()->subDays(2)->toDateString(),
                        'amount' => $remaining1,
                        'payment_method' => PaymentMethod::BankTransfer->value,
                        'payment_account_label' => 'Equity Bank · Kigali Corporate',
                        'reference_no' => 'EQ-77821',
                    ], $finance);
                }
            }

            // Scenario B: Mixed-source order with overdue customer return, overdue supplier return & 1-30d overdue partial invoice
            if ($prop350) {
                $ordOverdue = $orderService->createOrder([
                    'customer_id' => $skyline->id,
                    'job_site_id' => $skylineSite->id,
                    'start_date' => now()->subDays(22)->toDateString(),
                    'expected_return_date' => now()->subDays(5)->toDateString(),
                    'rate_period_type' => 'daily',
                    'delivery_charge' => 35000,
                    'notes' => 'Active slab props (mixed owned + supplier)',
                    'items' => [[
                        'material_id' => $prop350->id,
                        'requested_qty' => 65,
                        'allocations' => [
                            [
                                'source_type' => 'owned',
                                'location_id' => $mainYard->id,
                                'allocated_qty' => 40,
                            ],
                            [
                                'source_type' => 'supplier',
                                'supplier_id' => $steelSupplier->id,
                                'allocated_qty' => 25,
                                'supplier_unit_cost' => 450,
                                'supplier_return_due_date' => now()->subDays(4)->toDateString(),
                                'delivery_mode' => 'via_nexus',
                            ],
                        ],
                    ]],
                ], $sales, null, true);

                $docService->issueProforma($ordOverdue, $sales);
                $docService->issuePacklist($ordOverdue, $store);

                $ordOverdue->load('items.allocations');
                $ownAlloc = $ordOverdue->items[0]->allocations[0];
                $supAlloc = $ordOverdue->items[0]->allocations[1];

                $dispatchService->createDispatch($ordOverdue, [
                    'dispatch_date' => now()->subDays(22)->toDateString(),
                    'destination' => 'Gasabo Commercial Plaza',
                    'driver_name' => 'Samuel Habimana',
                    'driver_phone' => '+250 788 551 200',
                    'vehicle_plate' => 'RAF 428 C',
                    'receiver_name' => 'Jean Bosco',
                    'items' => [
                        ['order_allocation_id' => $ownAlloc->id, 'quantity' => 40],
                        ['order_allocation_id' => $supAlloc->id, 'quantity' => 25],
                    ],
                ], $store);

                $returnService->recordInspection($ordOverdue->fresh(), [
                    'return_date' => now()->subDays(3)->toDateString(),
                    'notes' => 'First partial return truck; remaining props still holding Level 3',
                    'items' => [
                        [
                            'order_allocation_id' => $ownAlloc->id,
                            'returned_good_qty' => 25,
                            'damaged_qty' => 0,
                            'under_repair_qty' => 3,
                            'lost_qty' => 0,
                            'repair_fee' => 15000,
                        ],
                        [
                            'order_allocation_id' => $supAlloc->id,
                            'returned_good_qty' => 10,
                            'damaged_qty' => 0,
                            'under_repair_qty' => 0,
                            'lost_qty' => 0,
                        ],
                    ],
                ], $store);

                $returnService->recordSupplierReturn($supAlloc->fresh(), [
                    'quantity' => 10,
                    'returned_at' => now()->subDays(2)->toDateString(),
                    'notes' => 'Returned first 10 supplier props to Kigali Steel',
                ], $store);

                $inv2 = $invoiceService->issueForOrder($ordOverdue->fresh(), [
                    'issue_date' => now()->subDays(20)->toDateString(),
                    'due_date' => now()->subDays(6)->toDateString(), // 1-30 Days Overdue bucket
                    'notes' => 'Interim billing pending remaining return',
                ], $finance);

                $invoiceService->recordPayment($inv2, [
                    'payment_date' => now()->subDays(4)->toDateString(),
                    'amount' => min(250000.0, (float) $inv2->balance_due),
                    'payment_method' => PaymentMethod::MobileMoney->value,
                    'payment_account_label' => 'Mobile Money · 0789 741 770',
                    'reference_no' => 'MOMO-65018',
                ], $finance);
            }

            // Scenario C: 31-60 Days Overdue unpaid invoice for Ageing report
            if ($prop450 && $horizon) {
                $ordAged = $orderService->createOrder([
                    'customer_id' => $horizon->id,
                    'job_site_id' => $horizonSite?->id,
                    'start_date' => now()->subDays(55)->toDateString(),
                    'expected_return_date' => now()->subDays(46)->toDateString(),
                    'rate_period_type' => 'daily',
                    'delivery_charge' => 20000,
                    'notes' => 'Phase 0 foundation shoring (prior month)',
                    'items' => [[
                        'material_id' => $prop450->id,
                        'requested_qty' => 15,
                        'allocations' => [[
                            'source_type' => 'owned',
                            'location_id' => $mainYard->id,
                            'allocated_qty' => 15,
                        ]],
                    ]],
                ], $sales, null, true);

                $docService->issueProforma($ordAged, $sales);
                $docService->issuePacklist($ordAged, $store);

                $ordAged->load('items.allocations');
                $allocAged = $ordAged->items[0]->allocations[0];

                $dispatchService->createDispatch($ordAged, [
                    'dispatch_date' => now()->subDays(55)->toDateString(),
                    'destination' => 'Nyarutarama Civic Center',
                    'driver_name' => 'Samuel Habimana',
                    'vehicle_plate' => 'RAF 428 C',
                    'items' => [
                        ['order_allocation_id' => $allocAged->id, 'quantity' => 15],
                    ],
                ], $store);

                $returnService->recordInspection($ordAged->fresh(), [
                    'return_date' => now()->subDays(46)->toDateString(),
                    'notes' => 'Returned clean on schedule',
                    'items' => [[
                        'order_allocation_id' => $allocAged->id,
                        'returned_good_qty' => 15,
                    ]],
                ], $store);

                $invoiceService->issueForOrder($ordAged->fresh(), [
                    'issue_date' => now()->subDays(52)->toDateString(),
                    'due_date' => now()->subDays(38)->toDateString(), // 31-60 Days Overdue bucket
                    'notes' => 'Awaiting corporate payment clearance',
                ], $finance);
            }
        }

        // 5. Generate live deduplicated operational notifications across roles
        app(NotificationService::class)->scanAndDispatch();
    }
}
