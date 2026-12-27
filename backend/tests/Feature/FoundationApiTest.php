<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FoundationApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_endpoint_returns_ok(): void
    {
        $this->getJson('/api/v1/health')
            ->assertOk()
            ->assertJsonPath('status', 'ok')
            ->assertJsonPath('service', 'nexus-api');
    }

    public function test_user_can_login_fetch_profile_and_logout(): void
    {
        $admin = User::factory()->role(UserRole::Admin)->create([
            'email' => 'admin@nexus.test',
            'password' => 'SecretPass123',
        ]);

        $loginResponse = $this->postJson('/api/v1/auth/login', [
            'email' => 'admin@nexus.test',
            'password' => 'SecretPass123',
        ]);

        $loginResponse
            ->assertOk()
            ->assertJsonPath('user.email', 'admin@nexus.test')
            ->assertJsonPath('user.role', 'admin')
            ->assertJsonStructure([
                'token',
                'user' => ['id', 'name', 'email', 'role', 'role_label', 'permissions'],
                'company_settings' => ['company_name', 'currency', 'order_prefix'],
                'roles',
            ]);

        $token = $loginResponse->json('token');

        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $admin->id,
            'action' => 'auth.login',
        ]);

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('user.id', $admin->id);

        $this->withToken($token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_inactive_user_cannot_login_or_use_existing_token(): void
    {
        $inactive = User::factory()->role(UserRole::Store)->inactive()->create([
            'email' => 'store@nexus.test',
            'password' => 'SecretPass123',
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'store@nexus.test',
            'password' => 'SecretPass123',
        ])->assertStatus(403);

        $activeUser = User::factory()->role(UserRole::Sales)->create();
        $token = $activeUser->createToken('test')->plainTextToken;

        $activeUser->update(['is_active' => false]);

        $this->withToken($token)
            ->getJson('/api/v1/auth/me')
            ->assertStatus(403);
    }

    public function test_rbac_restricts_admin_and_manager_endpoints(): void
    {
        $sales = User::factory()->role(UserRole::Sales)->create();
        $manager = User::factory()->role(UserRole::Manager)->create();

        Sanctum::actingAs($sales);
        $this->getJson('/api/v1/company-settings')->assertOk();
        $this->putJson('/api/v1/company-settings', ['company_name' => 'Hack'])->assertStatus(403);
        $this->getJson('/api/v1/users')->assertStatus(403);
        $this->getJson('/api/v1/audit-logs')->assertStatus(403);

        Sanctum::actingAs($manager);
        $this->getJson('/api/v1/audit-logs')->assertOk();
        $this->getJson('/api/v1/users')->assertStatus(403);
        $this->putJson('/api/v1/company-settings', ['company_name' => 'Blocked'])->assertStatus(403);
    }

    public function test_admin_can_manage_users_and_company_settings_with_audit_trail(): void
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        Sanctum::actingAs($admin);

        $createResponse = $this->postJson('/api/v1/users', [
            'name' => 'Yard Lead',
            'email' => 'yard@nexus.test',
            'password' => 'StrongPass99',
            'role' => 'store',
            'phone' => '+250788111222',
        ]);

        $createResponse
            ->assertCreated()
            ->assertJsonPath('user.role', 'store')
            ->assertJsonPath('user.is_active', true);

        $createdId = $createResponse->json('user.id');

        $this->putJson("/api/v1/users/{$createdId}", [
            'name' => 'Yard Supervisor',
            'email' => 'yard@nexus.test',
            'role' => 'manager',
            'phone' => '+250788111222',
            'is_active' => true,
        ])->assertOk()->assertJsonPath('user.role', 'manager');

        // Cannot deactivate sole active admin
        $this->putJson("/api/v1/users/{$admin->id}", [
            'name' => $admin->name,
            'email' => $admin->email,
            'role' => 'admin',
            'is_active' => false,
        ])->assertStatus(422);

        $this->putJson('/api/v1/company-settings', [
            'company_name' => 'NEXUS Construction Rentals',
            'legal_name' => 'NEXUS Ltd',
            'email' => 'ops@nexus.test',
            'phone' => '+250788000000',
            'address' => 'Kigali Industrial Zone',
            'tax_id' => 'TIN-998877',
            'currency' => 'usd',
            'tax_rate' => 18,
            'order_prefix' => 'ORD-',
            'proforma_prefix' => 'PF-',
            'packlist_prefix' => 'PK-',
            'delivery_note_prefix' => 'DN-',
            'return_prefix' => 'RET-',
            'invoice_prefix' => 'INV-',
            'receipt_prefix' => 'REC-',
            'reservation_trigger' => 'confirmed',
            'custom_rate_mode' => 'both',
            'allow_direct_supplier_delivery' => true,
            'default_payment_terms_days' => 15,
            'document_footer_notes' => 'Thank you for renting with NEXUS.',
        ])->assertOk()->assertJsonPath('company_settings.currency', 'USD');

        $settingsLog = AuditLog::query()->where('action', 'company_settings.updated')->first();
        $this->assertNotNull($settingsLog);
        $this->assertSame('RWF', $settingsLog->old_values['currency']);
        $this->assertSame('USD', $settingsLog->new_values['currency']);

        // Admin cannot delete self, can delete another user without purchase history
        $this->deleteJson("/api/v1/users/{$admin->id}")->assertStatus(422);
        $this->deleteJson("/api/v1/users/{$createdId}")->assertOk();
        $this->assertDatabaseMissing('users', ['id' => $createdId]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'user.deleted']);
    }

    public function test_overview_returns_live_analytics_and_respects_finance_visibility(): void
    {
        $this->seed(\Database\Seeders\DatabaseSeeder::class);

        $admin = User::query()->where('email', 'admin@nexus.local')->firstOrFail();
        Sanctum::actingAs($admin);

        $adminRes = $this->getJson('/api/v1/foundation/overview')->assertOk();
        $adminAnalytics = $adminRes->json('analytics');

        $this->assertTrue($adminAnalytics['can_see_finance']);
        $this->assertCount(6, $adminAnalytics['revenue_trend']);
        $this->assertArrayHasKey('stock_health', $adminAnalytics);
        $this->assertGreaterThan(0, $adminAnalytics['stock_health']['total']);
        $this->assertArrayHasKey('sourcing_mix', $adminAnalytics);
        $this->assertIsArray($adminAnalytics['invoice_ageing']);
        $this->assertArrayHasKey('days_31_60', $adminAnalytics['invoice_ageing']);
        $this->assertNotEmpty($adminAnalytics['order_pipeline']);
        $this->assertNotEmpty($adminAnalytics['top_materials']);
        $this->assertNotEmpty($adminAnalytics['due_returns_preview']);
        $this->assertNotEmpty($adminAnalytics['alerts_preview']);

        // Store role cannot receive private financial charts
        $store = User::query()->where('email', 'store@nexus.local')->firstOrFail();
        Sanctum::actingAs($store);

        $storeRes = $this->getJson('/api/v1/foundation/overview')->assertOk();
        $storeAnalytics = $storeRes->json('analytics');

        $this->assertFalse($storeAnalytics['can_see_finance']);
        $this->assertNull($storeAnalytics['invoice_ageing']);
        $this->assertNull($storeAnalytics['revenue_trend'][0]['billed']);
        $this->assertNotNull($storeAnalytics['stock_health']);
    }
}
