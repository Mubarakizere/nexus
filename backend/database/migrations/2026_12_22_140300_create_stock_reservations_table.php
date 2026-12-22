<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_reservations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('material_id')->constrained('materials')->restrictOnDelete();
            $table->foreignId('location_id')->nullable()->constrained('locations')->nullOnDelete();
            $table->foreignId('customer_id')->nullable()->constrained('customers')->nullOnDelete();
            $table->foreignId('job_site_id')->nullable()->constrained('job_sites')->nullOnDelete();
            $table->unsignedBigInteger('rental_order_id')->nullable()->index();
            $table->string('reference_code', 60)->nullable()->index();
            $table->date('start_date')->index();
            $table->date('end_date')->index();
            $table->unsignedInteger('allocated_qty');
            $table->unsignedInteger('returned_qty')->default(0);
            $table->string('status', 30)->default('confirmed')->index();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['material_id', 'status', 'start_date', 'end_date'], 'stock_res_mat_status_dates_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_reservations');
    }
};
