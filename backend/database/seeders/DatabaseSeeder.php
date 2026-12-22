<?php

namespace Database\Seeders;

use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Models\CompanySetting;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\Supplier;
use App\Models\User;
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
    }
}
