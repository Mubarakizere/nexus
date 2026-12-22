<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class GlobalSearchTest extends TestCase
{
    use RefreshDatabase;

    public function test_global_search_returns_matching_groups_and_respects_rbac(): void
    {
        $admin = User::factory()->role(UserRole::Admin)->create([
            'name' => 'Kigali Admin',
            'email' => 'kigali-admin@nexus.test',
        ]);
        $sales = User::factory()->role(UserRole::Sales)->create([
            'name' => 'Sales Rep',
        ]);

        $category = MaterialCategory::query()->create(['name' => 'Kigali Scaffolding']);
        $location = Location::query()->create(['code' => 'KGL-01', 'name' => 'Kigali Main Yard']);
        $supplier = Supplier::query()->create(['name' => 'Kigali Steel Supply']);
        $material = Material::query()->create([
            'code' => 'KGL-FRM',
            'name' => 'Kigali H-Frame',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Set',
        ]);

        AuditLog::query()->create([
            'user_id' => $admin->id,
            'action' => 'material.created',
            'summary' => 'Created Kigali H-Frame in catalogue',
            'created_at' => now(),
        ]);

        // Admin receives all matching groups including users & audit_logs
        Sanctum::actingAs($admin);
        $adminRes = $this->getJson('/api/v1/search?q=Kigali');
        $adminRes->assertOk();

        $adminGroupKeys = collect($adminRes->json('groups'))->pluck('key')->all();
        $this->assertContains('materials', $adminGroupKeys);
        $this->assertContains('categories', $adminGroupKeys);
        $this->assertContains('suppliers', $adminGroupKeys);
        $this->assertContains('locations', $adminGroupKeys);
        $this->assertContains('users', $adminGroupKeys);
        $this->assertContains('audit_logs', $adminGroupKeys);

        // Sales receives inventory groups, NOT users or audit_logs
        Sanctum::actingAs($sales);
        $salesRes = $this->getJson('/api/v1/search?q=Kigali');
        $salesRes->assertOk();

        $salesGroupKeys = collect($salesRes->json('groups'))->pluck('key')->all();
        $this->assertContains('materials', $salesGroupKeys);
        $this->assertContains('suppliers', $salesGroupKeys);
        $this->assertNotContains('users', $salesGroupKeys);
        $this->assertNotContains('audit_logs', $salesGroupKeys);

        // Empty query returns empty result cleanly
        $this->getJson('/api/v1/search?q=')
            ->assertOk()
            ->assertJsonPath('total', 0)
            ->assertJsonCount(0, 'groups');

        $this->assertNotNull($material->id);
        $this->assertNotNull($location->id);
        $this->assertNotNull($supplier->id);
    }
}
