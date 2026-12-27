<?php

namespace Database\Seeders;

use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Models\CompanySetting;
use App\Models\Customer;
use App\Models\Dispatch;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\RatePlan;
use App\Models\RentalOrder;
use App\Models\StockReservation;
use App\Models\Supplier;
use App\Models\User;
use App\Services\DispatchService;
use App\Services\DocumentService;
use App\Services\RentalOrderService;
use App\Services\StockService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $settings = CompanySetting::current();

        if (empty($settings->agreement_clauses)) {
            $settings->update(['agreement_clauses' => CompanySetting::defaultAgreementClauses()]);
        }

        if (empty($settings->payment_accounts)) {
            $settings->update([
                'authorized_signatory_name' => $settings->authorized_signatory_name ?: 'NEXUS Operations Manager',
                'authorized_signatory_phone' => $settings->authorized_signatory_phone ?: '+250 789 741 770',
                'payment_accounts' => [
                    [
                        'id' => 'momo-default',
                        'channel' => 'Mobile Money',
                        'account_number' => '0789 741 770',
                        'account_name' => $settings->company_name,
                    ],
                ],
            ]);
        }

        $staffAccounts = [
            [
                'name' => 'NEXUS Administrator',
                'email' => 'admin@nexus.local',
                'role' => UserRole::Admin,
                'phone' => '+250 788 000 001',
            ],
            [
                'name' => 'Operations Manager',
                'email' => 'manager@nexus.local',
                'role' => UserRole::Manager,
                'phone' => '+250 788 000 002',
            ],
            [
                'name' => 'Rental & Sales Officer',
                'email' => 'sales@nexus.local',
                'role' => UserRole::Sales,
                'phone' => '+250 788 000 003',
            ],
            [
                'name' => 'Yard & Store Keeper',
                'email' => 'store@nexus.local',
                'role' => UserRole::Store,
                'phone' => '+250 788 000 004',
            ],
            [
                'name' => 'Finance Controller',
                'email' => 'finance@nexus.local',
                'role' => UserRole::Finance,
                'phone' => '+250 788 000 005',
            ],
        ];

        $admin = null;

        foreach ($staffAccounts as $account) {
            $user = User::query()->updateOrCreate(
                ['email' => $account['email']],
                [
                    'name' => $account['name'],
                    'password' => Hash::make('Nexus@2026'),
                    'role' => $account['role'],
                    'phone' => $account['phone'],
                    'is_active' => true,
                    'email_verified_at' => now(),
                ]
            );

            if ($account['role'] === UserRole::Admin) {
                $admin = $user;
            }
        }

        if ($admin && ! $settings->updated_by) {
            $settings->update(['updated_by' => $admin->id]);
        }

        $mainYard = Location::query()->firstOrCreate(
            ['code' => 'KGL-MAIN'],
            [
                'name' => 'Main Kigali Yard',
                'address' => 'Kigali Industrial Zone, Plot 14',
                'notes' => 'Primary dispatch and inspection yard',
                'is_active' => true,
            ],
        );

        Location::query()->firstOrCreate(
            ['code' => 'KGL-STORE'],
            [
                'name' => 'Overflow Store B',
                'address' => 'Masoro Logistics Annex',
                'notes' => 'Reserve stock and maintenance bay',
                'is_active' => true,
            ],
        );

        Supplier::query()->firstOrCreate(
            ['name' => 'Kigali Steel Scaffolding Ltd'],
            [
                'contact_person' => 'Jean Claude Mugisha',
                'phone' => '+250 788 220 110',
                'email' => 'supply@kigalisteel.rw',
                'address' => 'Gikondo Industrial Park',
                'default_terms' => 'Net 14 days · pickup or site delivery',
                'is_active' => true,
            ],
        );

        Supplier::query()->firstOrCreate(
            ['name' => 'Rwanda Formwork Supply Co.'],
            [
                'contact_person' => 'Diane Uwase',
                'phone' => '+250 788 330 220',
                'email' => 'rentals@rwformwork.rw',
                'address' => 'Nyabugogo Depot',
                'default_terms' => 'Weekly supplier settlement',
                'is_active' => true,
            ],
        );

        $starterCategories = [
            ['name' => 'Scaffolding', 'description' => 'H-frames, cuplock standards, ledgers, and braces'],
            ['name' => 'Props & Shoring', 'description' => 'Adjustable steel props and heavy-duty shoring'],
            ['name' => 'Formwork', 'description' => 'H20 timber beams and film-faced plywood panels'],
            ['name' => 'Accessories', 'description' => 'Couplers, clamps, U-heads, and base jacks'],
        ];

        $categoryMap = [];
        foreach ($starterCategories as $cat) {
            $record = MaterialCategory::query()->firstOrCreate(
                ['name' => $cat['name']],
                ['description' => $cat['description'], 'is_active' => true],
            );
            $categoryMap[$record->name] = $record->id;
        }

        if (Material::query()->count() === 0 && $admin) {
            $stockService = app(StockService::class);

            $starterMaterials = [
                [
                    'code' => 'FRM-H170',
                    'name' => 'H-Frame Scaffolding Set',
                    'category' => 'Scaffolding',
                    'specifications' => '1.7m x 1.2m galvanized steel frame · 22 kN/leg',
                    'unit' => 'Set',
                    'weight_kg' => 24.5,
                    'low_stock_threshold' => 25,
                    'replacement_value' => 85000,
                    'opening_qty' => 140,
                ],
                [
                    'code' => 'FRM-CUPL',
                    'name' => 'Cuplock Vertical Standard',
                    'category' => 'Scaffolding',
                    'specifications' => '3.0m · 48.3mm OD high-grade galvanized tube',
                    'unit' => 'Piece',
                    'weight_kg' => 14.2,
                    'low_stock_threshold' => 40,
                    'replacement_value' => 35000,
                    'opening_qty' => 220,
                ],
                [
                    'code' => 'PRP-350',
                    'name' => 'Adjustable Steel Prop (3.5m)',
                    'category' => 'Props & Shoring',
                    'specifications' => '2.0m–3.5m telescopic extension · 20 kN capacity',
                    'unit' => 'Piece',
                    'weight_kg' => 12.8,
                    'low_stock_threshold' => 50,
                    'replacement_value' => 50000,
                    'opening_qty' => 310,
                ],
                [
                    'code' => 'PRP-450',
                    'name' => 'Heavy-Duty Shoring Prop (4.5m)',
                    'category' => 'Props & Shoring',
                    'specifications' => '2.6m–4.5m telescopic extension · 28 kN capacity',
                    'unit' => 'Piece',
                    'weight_kg' => 18.4,
                    'low_stock_threshold' => 30,
                    'replacement_value' => 65000,
                    'opening_qty' => 95,
                ],
                [
                    'code' => 'FWK-H20',
                    'name' => 'H20 Timber Formwork Beam',
                    'category' => 'Formwork',
                    'specifications' => '3.9m length · reinforced plastic end caps',
                    'unit' => 'Piece',
                    'weight_kg' => 19.5,
                    'low_stock_threshold' => 30,
                    'replacement_value' => 35000,
                    'opening_qty' => 160,
                ],
                [
                    'code' => 'ACC-CLMP',
                    'name' => 'Right-Angle Steel Coupler',
                    'category' => 'Accessories',
                    'specifications' => '48.3mm drop-forged scaffold clamp',
                    'unit' => 'Piece',
                    'weight_kg' => 1.1,
                    'low_stock_threshold' => 100,
                    'replacement_value' => 10000,
                    'opening_qty' => 480,
                ],
            ];

            foreach ($starterMaterials as $item) {
                $openingQty = $item['opening_qty'];
                unset($item['opening_qty']);
                $item['category_id'] = $categoryMap[$item['category']] ?? null;

                $material = Material::query()->create($item);

                $stockService->recordOpeningStock(
                    material: $material,
                    location: $mainYard,
                    condition: StockCondition::Available,
                    quantity: $openingQty,
                    reason: 'Initial yard inventory count',
                    actor: $admin,
                );
            }
        }

        foreach ([
            'FRM-H170' => 85000,
            'FRM-CUPL' => 35000,
            'PRP-350' => 50000,
            'PRP-450' => 65000,
            'FWK-H20' => 35000,
            'ACC-CLMP' => 10000,
        ] as $matCode => $repValue) {
            Material::query()
                ->where('code', $matCode)
                ->whereNull('replacement_value')
                ->update(['replacement_value' => $repValue]);
        }

        $horizon = Customer::query()->firstOrCreate(
            ['name' => 'Horizon Civil Builders Ltd'],
            [
                'contact_person' => 'Patrick Habimana',
                'phone' => '+250 788 410 510',
                'email' => 'procurement@horizoncivil.rw',
                'billing_address' => 'KN 4 Ave, Nyarugenge, Kigali',
                'tax_id' => '102938475',
                'notes' => 'Commercial building & bridge formwork contractor',
                'is_active' => true,
            ],
        );

        $horizonSite = JobSite::query()->firstOrCreate(
            ['customer_id' => $horizon->id, 'site_name' => 'Kigali Heights Annex'],
            [
                'address' => 'KG 7 Ave, Kimihurura',
                'site_contact' => 'Eric Niyonzima',
                'phone' => '+250 788 410 512',
                'delivery_notes' => 'Gate 2 unloading between 07:00 and 16:00',
                'is_active' => true,
            ],
        );

        JobSite::query()->firstOrCreate(
            ['customer_id' => $horizon->id, 'site_name' => 'Nyarutarama Civic Center'],
            [
                'address' => 'KG 9 Ave, Nyarutarama',
                'site_contact' => 'Claudine Mukamana',
                'phone' => '+250 788 410 519',
                'is_active' => true,
            ],
        );

        $silverback = Customer::query()->firstOrCreate(
            ['name' => 'Silverback Engineering Rwanda'],
            [
                'contact_person' => 'Emmanuel Nshuti',
                'phone' => '+250 788 612 900',
                'email' => 'siteops@silverbackeng.rw',
                'billing_address' => 'KK 15 Rd, Kicukiro',
                'tax_id' => '104512908',
                'is_active' => true,
            ],
        );

        $silverbackSite = JobSite::query()->firstOrCreate(
            ['customer_id' => $silverback->id, 'site_name' => 'Kicukiro Commercial Hub'],
            [
                'address' => 'KK 18 Ave, Kicukiro',
                'site_contact' => 'Bosco Karemera',
                'phone' => '+250 788 612 905',
                'is_active' => true,
            ],
        );

        if (RatePlan::query()->count() === 0) {
            $starterRates = [
                'FRM-H170' => [1800, 10500, 38000],
                'FRM-CUPL' => [900, 5200, 18500],
                'PRP-350' => [700, 4000, 14000],
                'PRP-450' => [950, 5500, 19500],
                'FWK-H20' => [1200, 7000, 25000],
                'ACC-CLMP' => [250, 1400, 5000],
            ];

            foreach ($starterRates as $code => [$daily, $weekly, $monthly]) {
                $material = Material::query()->where('code', $code)->first();
                if (! $material) {
                    continue;
                }

                foreach ([
                    [RatePeriodType::Daily, 'Standard Daily', $daily],
                    [RatePeriodType::Weekly, 'Standard Weekly', $weekly],
                    [RatePeriodType::Monthly, 'Standard Monthly', $monthly],
                ] as [$period, $label, $amount]) {
                    RatePlan::query()->create([
                        'material_id' => $material->id,
                        'name' => $label,
                        'period_type' => $period,
                        'rate_amount' => $amount,
                        'currency' => 'RWF',
                        'applicable_unit' => $material->unit,
                        'is_active' => true,
                    ]);
                }
            }
        }

        if (StockReservation::query()->count() === 0 && $admin) {
            $frame = Material::query()->where('code', 'FRM-H170')->first();
            $prop = Material::query()->where('code', 'PRP-350')->first();

            if ($frame) {
                StockReservation::query()->create([
                    'material_id' => $frame->id,
                    'location_id' => $mainYard->id,
                    'customer_id' => $horizon->id,
                    'job_site_id' => $horizonSite->id,
                    'reference_code' => 'HOLD-001',
                    'start_date' => now()->toDateString(),
                    'end_date' => now()->addDays(5)->toDateString(),
                    'allocated_qty' => 45,
                    'returned_qty' => 15,
                    'status' => 'partially_returned',
                    'notes' => 'Phase 1 facade bay — 15 sets returned early',
                    'created_by' => $admin->id,
                ]);
            }

            if ($prop) {
                StockReservation::query()->create([
                    'material_id' => $prop->id,
                    'location_id' => $mainYard->id,
                    'customer_id' => $silverback->id,
                    'job_site_id' => $silverbackSite->id,
                    'reference_code' => 'HOLD-002',
                    'start_date' => now()->addDay()->toDateString(),
                    'end_date' => now()->addDays(10)->toDateString(),
                    'allocated_qty' => 80,
                    'returned_qty' => 0,
                    'status' => 'confirmed',
                    'notes' => 'Slab shoring schedule',
                    'created_by' => $admin->id,
                ]);
            }
        }

        if (RentalOrder::query()->count() === 0 && $admin) {
            $beam = Material::query()->where('code', 'FWK-H20')->first();
            $cuplock = Material::query()->where('code', 'FRM-CUPL')->first();
            $prop = Material::query()->where('code', 'PRP-350')->first();
            $formworkSupplier = Supplier::query()->where('name', 'Rwanda Formwork Supply Co.')->first();

            if ($beam && $cuplock && $prop && $formworkSupplier) {
                $orderService = app(RentalOrderService::class);

                $orderService->createOrder(
                    data: [
                        'customer_id' => $horizon->id,
                        'job_site_id' => $horizonSite->id,
                        'start_date' => now()->toDateString(),
                        'expected_return_date' => now()->addDays(6)->toDateString(),
                        'rate_period_type' => 'weekly',
                        'delivery_charge' => 45000,
                        'deposit_amount' => 250000,
                        'notes' => 'Mixed-source slab formwork & cuplock mobilization',
                        'items' => [
                            [
                                'material_id' => $beam->id,
                                'requested_qty' => 185,
                                'allocations' => [
                                    [
                                        'source_type' => 'owned',
                                        'location_id' => $mainYard->id,
                                        'allocated_qty' => 140,
                                    ],
                                    [
                                        'source_type' => 'supplier',
                                        'supplier_id' => $formworkSupplier->id,
                                        'allocated_qty' => 45,
                                        'supplier_unit_cost' => 5200,
                                        'supplier_return_due_date' => now()->addDays(6)->toDateString(),
                                        'delivery_mode' => 'via_nexus',
                                    ],
                                ],
                            ],
                            [
                                'material_id' => $cuplock->id,
                                'requested_qty' => 100,
                                'allocations' => [
                                    [
                                        'source_type' => 'owned',
                                        'location_id' => $mainYard->id,
                                        'allocated_qty' => 100,
                                    ],
                                ],
                            ],
                        ],
                    ],
                    actor: $admin,
                    confirmImmediately: true,
                );

                $orderService->createOrder(
                    data: [
                        'customer_id' => $silverback->id,
                        'job_site_id' => $silverbackSite->id,
                        'start_date' => now()->addDays(2)->toDateString(),
                        'expected_return_date' => now()->addDays(15)->toDateString(),
                        'rate_period_type' => 'daily',
                        'delivery_charge' => 20000,
                        'notes' => 'Pending confirmation for Level 2 slab props',
                        'items' => [
                            [
                                'material_id' => $prop->id,
                                'requested_qty' => 60,
                                'allocations' => [
                                    [
                                        'source_type' => 'owned',
                                        'location_id' => $mainYard->id,
                                        'allocated_qty' => 60,
                                    ],
                                ],
                            ],
                        ],
                    ],
                    actor: $admin,
                    confirmImmediately: false,
                );
            }
        }

        if ($admin && Dispatch::query()->count() === 0) {
            $firstOrder = RentalOrder::query()
                ->with(['items.material', 'items.allocations'])
                ->whereIn('status', ['confirmed', 'dispatched'])
                ->orderBy('id')
                ->first();

            if ($firstOrder) {
                $docService = app(DocumentService::class);
                $docService->issueProforma($firstOrder, $admin);
                $docService->issuePacklist($firstOrder, $admin);

                $dispatchItems = [];
                foreach ($firstOrder->items as $item) {
                    foreach ($item->allocations as $alloc) {
                        if ($item->material->code === 'FWK-H20' && $alloc->remainingToDispatchQty() > 0) {
                            $partial = $alloc->source_type->value === 'owned' ? 100 : 25;
                            $dispatchItems[] = [
                                'order_allocation_id' => $alloc->id,
                                'quantity' => min($partial, $alloc->remainingToDispatchQty()),
                            ];
                        }
                    }
                }

                if ($dispatchItems !== []) {
                    app(DispatchService::class)->createDispatch(
                        order: $firstOrder,
                        data: [
                            'dispatch_date' => now()->toDateString(),
                            'destination' => 'Kigali Heights Annex — KG 7 Ave, Kimihurura',
                            'driver_name' => 'Samuel Habimana',
                            'driver_phone' => '+250 788 551 200',
                            'vehicle_plate' => 'RAF 428 C',
                            'receiver_name' => 'Eric Niyonzima',
                            'notes' => 'Batch 1 morning truck mobilization',
                            'items' => $dispatchItems,
                        ],
                        actor: $admin,
                    );
                }
            }
        }

        $this->call(PilotSeeder::class);
    }
}
