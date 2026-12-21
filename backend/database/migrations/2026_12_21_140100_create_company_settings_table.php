<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('company_settings', function (Blueprint $table) {
            $table->id();
            $table->string('company_name')->default('NEXUS Frame Management');
            $table->string('legal_name')->nullable();
            $table->string('email')->nullable();
            $table->string('phone', 40)->nullable();
            $table->text('address')->nullable();
            $table->string('tax_id', 60)->nullable();
            $table->string('currency', 10)->default('USD');
            $table->decimal('tax_rate', 5, 2)->default(0);
            $table->string('order_prefix', 20)->default('ORD-');
            $table->string('proforma_prefix', 20)->default('PF-');
            $table->string('packlist_prefix', 20)->default('PK-');
            $table->string('delivery_note_prefix', 20)->default('DN-');
            $table->string('return_prefix', 20)->default('RET-');
            $table->string('invoice_prefix', 20)->default('INV-');
            $table->string('receipt_prefix', 20)->default('REC-');
            $table->string('reservation_trigger', 30)->default('confirmed');
            $table->string('custom_rate_mode', 30)->default('both');
            $table->boolean('allow_direct_supplier_delivery')->default(true);
            $table->unsignedSmallInteger('default_payment_terms_days')->default(14);
            $table->text('document_footer_notes')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('company_settings');
    }
};
