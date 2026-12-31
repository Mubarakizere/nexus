<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('supplier_payments', function (Blueprint $table) {
            $table->id();
            $table->string('payment_number', 50)->unique();
            $table->foreignId('supplier_id')->constrained('suppliers')->cascadeOnDelete();
            $table->foreignId('order_allocation_id')->nullable()->constrained('order_allocations')->nullOnDelete();
            $table->foreignId('rental_order_id')->nullable()->constrained('rental_orders')->nullOnDelete();
            $table->decimal('amount', 14, 2);
            $table->string('currency', 10)->default('RWF');
            $table->date('payment_date');
            $table->string('payment_method', 40)->default('bank_transfer');
            $table->string('reference', 120)->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['supplier_id', 'payment_date']);
            $table->index('order_allocation_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('supplier_payments');
    }
};
