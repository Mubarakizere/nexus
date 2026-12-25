<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('order_allocations', function (Blueprint $table) {
            $table->unsignedInteger('supplier_returned_qty')->default(0)->after('returned_qty');
            $table->timestamp('supplier_returned_at')->nullable()->after('supplier_status');
            $table->text('supplier_return_notes')->nullable()->after('supplier_returned_at');
        });

        Schema::create('return_inspections', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rental_order_id')->constrained('rental_orders')->cascadeOnDelete();
            $table->string('return_number', 50)->unique();
            $table->date('return_date')->index();
            $table->decimal('total_repair_fee', 14, 2)->default(0);
            $table->decimal('total_replacement_fee', 14, 2)->default(0);
            $table->text('notes')->nullable();
            $table->foreignId('inspected_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });

        Schema::create('return_inspection_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('return_inspection_id')->constrained('return_inspections')->cascadeOnDelete();
            $table->foreignId('rental_order_item_id')->constrained('rental_order_items')->cascadeOnDelete();
            $table->foreignId('order_allocation_id')->constrained('order_allocations')->cascadeOnDelete();
            $table->foreignId('material_id')->constrained('materials')->restrictOnDelete();
            $table->string('source_type', 20)->index();
            $table->foreignId('location_id')->nullable()->constrained('locations')->nullOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            $table->unsignedInteger('returned_good_qty')->default(0);
            $table->unsignedInteger('damaged_qty')->default(0);
            $table->unsignedInteger('under_repair_qty')->default(0);
            $table->unsignedInteger('lost_qty')->default(0);
            $table->decimal('repair_fee', 14, 2)->default(0);
            $table->decimal('replacement_fee', 14, 2)->default(0);
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('return_inspection_items');
        Schema::dropIfExists('return_inspections');

        Schema::table('order_allocations', function (Blueprint $table) {
            $table->dropColumn([
                'supplier_returned_qty',
                'supplier_returned_at',
                'supplier_return_notes',
            ]);
        });
    }
};
