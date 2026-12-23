<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stock_balances', function (Blueprint $table) {
            $table->unsignedInteger('out_qty')->default(0)->after('available_qty');
        });

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->unsignedBigInteger('location_id')->nullable()->change();
        });

        Schema::table('rental_orders', function (Blueprint $table) {
            $table->string('proforma_number', 50)->nullable()->unique()->after('order_number');
            $table->timestamp('proforma_issued_at')->nullable()->after('proforma_number');
            $table->string('packlist_number', 50)->nullable()->unique()->after('proforma_issued_at');
            $table->timestamp('packlist_issued_at')->nullable()->after('packlist_number');
        });

        Schema::create('dispatches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('rental_order_id')->constrained('rental_orders')->cascadeOnDelete();
            $table->string('dispatch_number', 50)->unique();
            $table->string('delivery_note_number', 50)->unique();
            $table->date('dispatch_date')->index();
            $table->string('destination');
            $table->string('driver_name', 120);
            $table->string('driver_phone', 40)->nullable();
            $table->string('vehicle_plate', 40)->nullable();
            $table->string('receiver_name', 120)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('dispatched_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
        });

        Schema::create('dispatch_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('dispatch_id')->constrained('dispatches')->cascadeOnDelete();
            $table->foreignId('rental_order_item_id')->constrained('rental_order_items')->cascadeOnDelete();
            $table->foreignId('order_allocation_id')->constrained('order_allocations')->cascadeOnDelete();
            $table->foreignId('material_id')->constrained('materials')->restrictOnDelete();
            $table->string('source_type', 20)->index();
            $table->foreignId('location_id')->nullable()->constrained('locations')->nullOnDelete();
            $table->foreignId('supplier_id')->nullable()->constrained('suppliers')->nullOnDelete();
            $table->unsignedInteger('quantity');
            $table->text('notes')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('dispatch_items');
        Schema::dropIfExists('dispatches');

        Schema::table('rental_orders', function (Blueprint $table) {
            $table->dropUnique(['proforma_number']);
            $table->dropUnique(['packlist_number']);
            $table->dropColumn([
                'proforma_number',
                'proforma_issued_at',
                'packlist_number',
                'packlist_issued_at',
            ]);
        });

        Schema::table('stock_balances', function (Blueprint $table) {
            $table->dropColumn('out_qty');
        });
    }
};
