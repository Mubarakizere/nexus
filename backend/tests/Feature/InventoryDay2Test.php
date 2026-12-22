<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InventoryDay2Test extends TestCase
{
    use RefreshDatabase;

    public function test_catalogue_crud_unique_code_and_photo_upload(): void
    {
        Storage::fake('public');

        $store = User::factory()->role(UserRole::Store)->create();
        Sanctum::actingAs($store);

        $createRes = $this->postJson('/api/v1/materials', [
            'code' => 'frm-200',
            'name' => 'Steel Scaffolding Frame 2m',
            'category' => 'Scaffolding',
            'specifications' => 'Galvanized 2.0m x 1.2m',
            'unit' => 'Set',
            'weight_kg' => 26.5,
            'low_stock_threshold' => 15,
        ]);

        $createRes
            ->assertCreated()
            ->assertJsonPath('material.code', 'FRM-200')
            ->assertJsonPath('material.stock_summary.is_low_stock', true);

        $materialId = $createRes->json('material.id');

        // Duplicate code rejected
        $this->postJson('/api/v1/materials', [
            'code' => 'FRM-200',
            'name' => 'Duplicate',
            'category' => 'Scaffolding',
            'unit' => 'Set',
        ])->assertStatus(422);

        // Photo upload & replacement
        $firstPhoto = UploadedFile::fake()->image('frame1.jpg', 300, 300);
        $photoRes = $this->post("/api/v1/materials/{$materialId}/photo", [
            'photo' => $firstPhoto,
        ], ['Accept' => 'application/json']);

        $photoRes->assertOk();
        $firstPath = $photoRes->json('material.photo_path');
        $this->assertNotNull($firstPath);
        Storage::disk('public')->assertExists($firstPath);

        $secondPhoto = UploadedFile::fake()->image('frame2.png', 300, 300);
        $replaceRes = $this->post("/api/v1/materials/{$materialId}/photo", [
            'photo' => $secondPhoto,
        ], ['Accept' => 'application/json']);

        $replaceRes->assertOk();
        $secondPath = $replaceRes->json('material.photo_path');
        Storage::disk('public')->assertMissing($firstPath);
        Storage::disk('public')->assertExists($secondPath);

        // Update & deactivate
        $this->putJson("/api/v1/materials/{$materialId}", [
            'code' => 'FRM-200',
            'name' => 'Steel Frame 2.0m Heavy',
            'category' => 'Scaffolding',
            'specifications' => 'Updated spec',
            'unit' => 'Set',
            'weight_kg' => 28,
            'low_stock_threshold' => 10,
            'is_active' => false,
        ])->assertOk()
            ->assertJsonPath('material.name', 'Steel Frame 2.0m Heavy')
            ->assertJsonPath('material.is_active', false);
    }

    public function test_purchase_receiving_updates_stock_movements_and_audit_trail(): void
    {
        $store = User::factory()->role(UserRole::Store)->create();
        Sanctum::actingAs($store);

        $location = Location::query()->create(['code' => 'YRD-1', 'name' => 'Main Yard']);
        $supplier = Supplier::query()->create(['name' => 'Kigali Steel Ltd']);
        $material = Material::query()->create([
            'code' => 'PRP-350',
            'name' => 'Steel Prop 3.5m',
            'category' => 'Props & Shoring',
            'unit' => 'Piece',
            'low_stock_threshold' => 20,
        ]);

        $res = $this->postJson('/api/v1/purchases', [
            'reference_no' => 'PUR-2026-001',
            'supplier_id' => $supplier->id,
            'location_id' => $location->id,
            'purchase_date' => '2026-12-22',
            'items' => [
                [
                    'material_id' => $material->id,
                    'quantity' => 50,
                    'unit_cost' => 18500,
                ],
            ],
        ]);

        $res->assertCreated()
            ->assertJsonPath('purchase.currency', 'RWF')
            ->assertJsonPath('purchase.total_cost', 925000);

        $this->assertDatabaseHas('stock_balances', [
            'material_id' => $material->id,
            'location_id' => $location->id,
            'available_qty' => 50,
        ]);

        $this->assertDatabaseHas('stock_movements', [
            'material_id' => $material->id,
            'location_id' => $location->id,
            'movement_type' => 'purchase_in',
            'quantity' => 50,
            'to_condition' => 'available',
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'purchase.received',
            'user_id' => $store->id,
        ]);
    }

    public function test_condition_adjustments_negative_guard_and_yard_transfers(): void
    {
        $manager = User::factory()->role(UserRole::Manager)->create();
        Sanctum::actingAs($manager);

        $yardA = Location::query()->create(['code' => 'YRD-A', 'name' => 'Yard A']);
        $yardB = Location::query()->create(['code' => 'YRD-B', 'name' => 'Yard B']);
        $material = Material::query()->create([
            'code' => 'H20-390',
            'name' => 'H20 Beam 3.9m',
            'category' => 'Formwork',
            'unit' => 'Piece',
            'low_stock_threshold' => 15,
        ]);

        $this->postJson('/api/v1/stock/opening', [
            'material_id' => $material->id,
            'location_id' => $yardA->id,
            'condition' => 'available',
            'quantity' => 30,
            'reason' => 'Opening yard count',
        ])->assertCreated();

        // Move 5 to damaged, then 3 of those to under_repair
        $this->postJson('/api/v1/stock/adjust', [
            'material_id' => $material->id,
            'location_id' => $yardA->id,
            'from_condition' => 'available',
            'to_condition' => 'damaged',
            'quantity' => 5,
            'reason' => 'Bent end flanges',
        ])->assertOk()
            ->assertJsonPath('balance.available_qty', 25)
            ->assertJsonPath('balance.damaged_qty', 5);

        $this->postJson('/api/v1/stock/adjust', [
            'material_id' => $material->id,
            'location_id' => $yardA->id,
            'from_condition' => 'damaged',
            'to_condition' => 'under_repair',
            'quantity' => 3,
            'reason' => 'Sent to welding bay',
        ])->assertOk()
            ->assertJsonPath('balance.damaged_qty', 2)
            ->assertJsonPath('balance.under_repair_qty', 3);

        // Guard against moving more than exists
        $this->postJson('/api/v1/stock/adjust', [
            'material_id' => $material->id,
            'location_id' => $yardA->id,
            'from_condition' => 'damaged',
            'to_condition' => 'lost',
            'quantity' => 10,
            'reason' => 'Exceeds damaged count',
        ])->assertStatus(422);

        // Transfer 12 from Yard A to Yard B -> Yard A drops to 13 (<= threshold 15 = low stock)
        $this->postJson('/api/v1/stock/transfer', [
            'material_id' => $material->id,
            'from_location_id' => $yardA->id,
            'to_location_id' => $yardB->id,
            'quantity' => 12,
            'reason' => 'Rebalance yard inventory',
        ])->assertOk()
            ->assertJsonPath('from_balance.available_qty', 13)
            ->assertJsonPath('to_balance.available_qty', 12);

        $this->getJson('/api/v1/stock?low_stock_only=1')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->getJson('/api/v1/stock/movements')
            ->assertOk()
            ->assertJsonPath('meta.total', 5);
    }

    public function test_day_2_rbac_permissions_are_enforced(): void
    {
        $sales = User::factory()->role(UserRole::Sales)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();

        Sanctum::actingAs($sales);
        $this->getJson('/api/v1/materials')->assertOk();
        $this->getJson('/api/v1/stock')->assertOk();
        $this->getJson('/api/v1/suppliers')->assertOk();
        $this->getJson('/api/v1/locations')->assertOk();
        $this->getJson('/api/v1/purchases')->assertStatus(403);
        $this->postJson('/api/v1/materials', ['code' => 'X', 'name' => 'X', 'category' => 'X', 'unit' => 'Pc'])->assertStatus(403);
        $this->postJson('/api/v1/stock/adjust', [])->assertStatus(403);

        Sanctum::actingAs($finance);
        $this->getJson('/api/v1/purchases')->assertOk();
        $this->postJson('/api/v1/purchases', [])->assertStatus(403);
        $this->postJson('/api/v1/suppliers', ['name' => 'Blocked'])->assertStatus(403);
    }

    public function test_delete_endpoints_enforce_history_guards_and_remove_unused_records(): void
    {
        Storage::fake('public');

        $store = User::factory()->role(UserRole::Store)->create();
        Sanctum::actingAs($store);

        $unusedYard = Location::query()->create(['code' => 'TMP-Y', 'name' => 'Temp Yard']);
        $usedYard = Location::query()->create(['code' => 'USE-Y', 'name' => 'Used Yard']);
        $unusedSupplier = Supplier::query()->create(['name' => 'Temp Supplier']);
        $usedSupplier = Supplier::query()->create(['name' => 'Used Supplier']);
        $unusedMaterial = Material::query()->create([
            'code' => 'TMP-M',
            'name' => 'Temp Material',
            'category' => 'Accessories',
            'unit' => 'Piece',
        ]);
        $usedMaterial = Material::query()->create([
            'code' => 'USE-M',
            'name' => 'Used Material',
            'category' => 'Accessories',
            'unit' => 'Piece',
        ]);

        // Receive purchase for the "used" entities
        $this->postJson('/api/v1/purchases', [
            'supplier_id' => $usedSupplier->id,
            'location_id' => $usedYard->id,
            'purchase_date' => '2026-12-22',
            'items' => [
                ['material_id' => $usedMaterial->id, 'quantity' => 5, 'unit_cost' => 1000],
            ],
        ])->assertCreated();

        // History guards reject deletes with 422
        $this->deleteJson("/api/v1/materials/{$usedMaterial->id}")->assertStatus(422);
        $this->deleteJson("/api/v1/suppliers/{$usedSupplier->id}")->assertStatus(422);
        $this->deleteJson("/api/v1/locations/{$usedYard->id}")->assertStatus(422);

        // Unused records delete cleanly with audit logs
        $this->deleteJson("/api/v1/materials/{$unusedMaterial->id}")->assertOk();
        $this->deleteJson("/api/v1/suppliers/{$unusedSupplier->id}")->assertOk();
        $this->deleteJson("/api/v1/locations/{$unusedYard->id}")->assertOk();

        $this->assertDatabaseMissing('materials', ['id' => $unusedMaterial->id]);
        $this->assertDatabaseMissing('suppliers', ['id' => $unusedSupplier->id]);
        $this->assertDatabaseMissing('locations', ['id' => $unusedYard->id]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'material.deleted']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'supplier.deleted']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'location.deleted']);
    }

    public function test_material_categories_drive_materials_and_block_used_delete(): void
    {
        $store = User::factory()->role(UserRole::Store)->create();
        Sanctum::actingAs($store);

        $catRes = $this->postJson('/api/v1/material-categories', [
            'name' => 'Tower Cranes',
            'description' => 'Lifting frames',
        ])->assertCreated();

        $catId = $catRes->json('category.id');

        $matRes = $this->postJson('/api/v1/materials', [
            'code' => 'CRN-01',
            'name' => 'Mast Section',
            'category_id' => $catId,
            'unit' => 'Piece',
        ])->assertCreated()
            ->assertJsonPath('material.category_id', $catId)
            ->assertJsonPath('material.category', 'Tower Cranes');

        // Cannot delete category assigned to a material
        $this->deleteJson("/api/v1/material-categories/{$catId}")->assertStatus(422);

        // Renaming category syncs assigned materials
        $this->putJson("/api/v1/material-categories/{$catId}", [
            'name' => 'Crane & Hoist',
            'description' => 'Updated',
            'is_active' => true,
        ])->assertOk();

        $this->assertDatabaseHas('materials', [
            'id' => $matRes->json('material.id'),
            'category' => 'Crane & Hoist',
        ]);

        // Unused category can be deleted
        $unused = MaterialCategory::query()->create(['name' => 'Temp Cat']);
        $this->deleteJson("/api/v1/material-categories/{$unused->id}")->assertOk();
    }
}
