<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->decimal('credit_amount', 14, 2)->default(0)->after('paid_amount');
        });

        Schema::create('credit_notes', function (Blueprint $table) {
            $table->id();
            $table->string('credit_note_number', 50)->unique();
            $table->string('type', 30)->default('credit_note')->index(); // credit_note | deposit_refund
            $table->foreignId('invoice_id')->nullable()->constrained('invoices')->nullOnDelete();
            $table->foreignId('rental_order_id')->nullable()->constrained('rental_orders')->nullOnDelete();
            $table->foreignId('customer_id')->constrained('customers')->restrictOnDelete();
            $table->date('issue_date')->index();
            $table->decimal('amount', 14, 2);
            $table->string('currency', 10)->default('RWF');
            $table->string('refund_method', 30)->nullable();
            $table->string('reference_no', 120)->nullable();
            $table->string('reason', 255);
            $table->text('notes')->nullable();
            $table->foreignId('issued_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->index(['customer_id', 'issue_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('credit_notes');

        Schema::table('invoices', function (Blueprint $table) {
            $table->dropColumn('credit_amount');
        });
    }
};
