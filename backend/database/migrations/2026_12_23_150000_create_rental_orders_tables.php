<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('rental_orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_number', 50)->unique();
            $table->foreignId('customer_id')->constrained('customers')->restrictOnDelete();
            $table->foreignId('job_site_id')->nullable()->constrained('job_sites')->nullOnDelete();
            $table->date('start_date')->index();
            $table->date('expected_return_date')->index();
            $table->string('status', 30)->default('draft')->index();
            $table->string('rate_period_type', 20)->default('daily');
            $table->unsignedInteger('custom_days')->nullable();
            $table->decimal('fixed_rate_override', 14, 2)->nullable();
            $table->string('currency', 10)->default('RWF');
            $table->decimal('delivery_charge', 14, 2)->default(0);
            $table->decimal('deposit_amount', 14, 2)->default(0);
            $table->decimal('discount_amount', 14, 2)->default(0);
            $table->decimal('tax_rate', 5, 2)->default(0);
            $table->decimal('subtotal', 14, 2)->default(0);
            $table->decimal('tax_amount', 14, 2)->default(0);
            $table->decimal('total_amount', 14, 2)->default(0);
            $table->boolean('is_mixed_source')->default(false)->index();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('confirmed_at')->nullable();
            $table->foreignId('cancelled_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();
        });

        Schema::create('rental_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rental_order_id')->constrained('rental_orders')->cascadeOnDelete();
            $table->foreignId('material_id')->constrained('materials')->restrictOnDelete();
            $table->unsignedInteger('requested_qty');
            $table->foreignId('rate_plan_id')->nullable()->constrained('rate_plans')->nullOnDelete();
            $table->string('rate_period_type', 20)->default('daily');
            $table->decimal('unit_rate', 14, 2)->default(0);
            $table->unsignedInteger('duration_days')->default(1);
            $table->decimal('billing_units', 10, 4)->default(1);
            $table->string('calculation_summary')->nullable();
            $table->decimal('line_subtotal', 14, 2)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();
        });

        Schema::create('order_allocations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rental_order_item_id')->constrained('rental_order_items')->cascadeOnDelete();
            $table->string('source_type', 20)->index();
            $table->foreignId('location_id')->nullable()->constrained('locations')->restrictOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->restrictOnDelete();
            $table->unsignedInteger('allocated_qty');
            $table->unsignedInteger('dispatched_qty')->default(0);
            $table->unsignedInteger('returned_qty')->default(0);
            $table->decimal('supplier_unit_cost', 14, 2)->nullable();
            $table->decimal('supplier_total_cost', 14, 2)->nullable();
            $table->date('supplier_return_due_date')->nullable()->index();
            $table->string('delivery_mode', 25)->nullable();
            $table->string('supplier_status', 30)->default('pending');
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_allocations');
        Schema::dropIfExists('rental_order_items');
        Schema::dropIfExists('rental_orders');
    }
};
