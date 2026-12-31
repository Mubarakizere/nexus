<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchases', function (Blueprint $table) {
            $table->decimal('paid_amount', 14, 2)->default(0)->after('total_cost');
            $table->string('payment_status', 20)->default('unpaid')->after('paid_amount');
        });

        Schema::table('supplier_payments', function (Blueprint $table) {
            $table->foreignId('purchase_id')
                ->nullable()
                ->after('rental_order_id')
                ->constrained('purchases')
                ->nullOnDelete();
            $table->index('purchase_id');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_payments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('purchase_id');
        });

        Schema::table('purchases', function (Blueprint $table) {
            $table->dropColumn(['paid_amount', 'payment_status']);
        });
    }
};
