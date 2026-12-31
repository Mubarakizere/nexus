<?php

namespace Tests\Feature;

use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\StockBalance;
use App\Models\User;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RepairTicketTest extends TestCase
{
    use RefreshDatabase;

    public function test_store_can_open_and_complete_repair_tickets_updating_stock_balances(): void
    {
        $store = User::factory()->role(UserRole::Store)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();

        $location = Location::query()->create(['code' => 'YARD-1', 'name' => 'Main Yard']);
        $category = MaterialCategory::query()->create(['name' => 'Frames']);
        $material = Material::query()->create([
            'code' => 'FRM-170',
            'name' => 'H-Frame 1.7m',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Set',
            'is_active' => true,
        ]);

        // Seed 20 available units and move 6 to damaged
        $stockService = app(StockService::class);
        $stockService->recordOpeningStock($material, $location, StockCondition::Available, 20, 'Initial stock', $store);
        $stockService->adjustCondition(
            $material,
            $location,
            StockCondition::Available,
            StockCondition::Damaged,
            6,
            'Returned damaged',
            $store,
        );

        // Sales cannot open repair tickets
        Sanctum::actingAs($sales);
        $this->postJson('/api/v1/repair-tickets', [
            'material_id' => $material->id,
            'location_id' => $location->id,
            'source_condition' => 'damaged',
            'quantity' => 4,
            'issue_description' => 'Bent legs',
        ])->assertForbidden();

        // Store cannot open a ticket for more damaged units than exist (6)
        Sanctum::actingAs($store);
        $this->postJson('/api/v1/repair-tickets', [
            'material_id' => $material->id,
            'location_id' => $location->id,
            'source_condition' => 'damaged',
            'quantity' => 8,
            'issue_description' => 'Too many',
        ])->assertUnprocessable();

        // Store opens repair ticket for 5 damaged units -> moves 5 from damaged to under_repair
        $openRes = $this->postJson('/api/v1/repair-tickets', [
            'material_id' => $material->id,
            'location_id' => $location->id,
            'source_condition' => 'damaged',
            'quantity' => 5,
            'vendor_name' => 'Kigali Welding Workshop',
            'estimated_cost' => 25000,
            'expected_completion_date' => now()->addDays(3)->format('Y-m-d'),
            'issue_description' => 'Bent base plates and broken pins',
        ])->assertCreated()
            ->assertJsonPath('ticket.ticket_number', 'RPR-0001')
            ->assertJsonPath('ticket.status', 'in_progress')
            ->assertJsonPath('ticket.remaining_qty', 5);

        $ticketId = (int) $openRes->json('ticket.id');

        $balance = StockBalance::query()
            ->where('material_id', $material->id)
            ->where('location_id', $location->id)
            ->firstOrFail();

        $this->assertSame(14, (int) $balance->available_qty);
        $this->assertSame(1, (int) $balance->damaged_qty);
        $this->assertSame(5, (int) $balance->under_repair_qty);

        // Complete ticket: 4 repaired -> available, 1 scrapped -> lost
        $this->postJson("/api/v1/repair-tickets/{$ticketId}/complete", [
            'repaired_qty' => 4,
            'scrapped_qty' => 1,
            'actual_cost' => 22000,
            'resolution_notes' => '4 welded and repainted; 1 frame unrepairable.',
        ])->assertOk()
            ->assertJsonPath('ticket.status', 'completed')
            ->assertJsonPath('ticket.repaired_qty', 4)
            ->assertJsonPath('ticket.scrapped_qty', 1)
            ->assertJsonPath('ticket.remaining_qty', 0);

        $balance->refresh();
        $this->assertSame(18, (int) $balance->available_qty);
        $this->assertSame(1, (int) $balance->damaged_qty);
        $this->assertSame(0, (int) $balance->under_repair_qty);
        $this->assertSame(1, (int) $balance->lost_qty);

        $this->getJson('/api/v1/repair-tickets')
            ->assertOk()
            ->assertJsonPath('summary.open_tickets_count', 0)
            ->assertJsonPath('summary.repaired_units', 4)
            ->assertJsonPath('summary.total_actual_cost', 22000);
    }
}
