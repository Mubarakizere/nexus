<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rental_orders', function (Blueprint $table) {
            $table->index(['status', 'start_date', 'expected_return_date'], 'ro_status_dates_idx');
            $table->index(['customer_id', 'status', 'start_date'], 'ro_customer_status_start_idx');
        });

        Schema::table('order_allocations', function (Blueprint $table) {
            $table->index(['source_type', 'supplier_id', 'supplier_status'], 'oa_source_supplier_status_idx');
            $table->index(['rental_order_item_id', 'source_type'], 'oa_item_source_idx');
        });

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->index(['material_id', 'location_id', 'moved_at'], 'sm_mat_loc_moved_idx');
            $table->index(['movement_type', 'moved_at'], 'sm_type_moved_idx');
            $table->index(['reference_type', 'reference_id'], 'sm_ref_idx');
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->index(['customer_id', 'status', 'due_date'], 'inv_cust_status_due_idx');
            $table->index(['status', 'due_date', 'balance_due'], 'inv_status_due_bal_idx');
            $table->index(['rental_order_id', 'status'], 'inv_order_status_idx');
        });

        Schema::table('payments', function (Blueprint $table) {
            $table->index(['customer_id', 'payment_date'], 'pay_cust_date_idx');
            $table->index(['invoice_id', 'payment_date'], 'pay_inv_date_idx');
        });

        Schema::table('return_inspections', function (Blueprint $table) {
            $table->index(['rental_order_id', 'return_date'], 'ri_order_date_idx');
        });
    }

    public function down(): void
    {
        Schema::table('return_inspections', function (Blueprint $table) {
            $table->dropIndex('ri_order_date_idx');
        });

        Schema::table('payments', function (Blueprint $table) {
            $table->dropIndex('pay_inv_date_idx');
            $table->dropIndex('pay_cust_date_idx');
        });

        Schema::table('invoices', function (Blueprint $table) {
            $table->dropIndex('inv_order_status_idx');
            $table->dropIndex('inv_status_due_bal_idx');
            $table->dropIndex('inv_cust_status_due_idx');
        });

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->dropIndex('sm_ref_idx');
            $table->dropIndex('sm_type_moved_idx');
            $table->dropIndex('sm_mat_loc_moved_idx');
        });

        Schema::table('order_allocations', function (Blueprint $table) {
            $table->dropIndex('oa_item_source_idx');
            $table->dropIndex('oa_source_supplier_status_idx');
        });

        Schema::table('rental_orders', function (Blueprint $table) {
            $table->dropIndex('ro_customer_status_start_idx');
            $table->dropIndex('ro_status_dates_idx');
        });
    }
};
