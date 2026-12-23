<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('company_settings', function (Blueprint $table) {
            $table->string('authorized_signatory_name', 120)->nullable()->after('address');
            $table->string('authorized_signatory_phone', 40)->nullable()->after('authorized_signatory_name');
            $table->json('payment_accounts')->nullable()->after('default_payment_terms_days');
            $table->json('agreement_clauses')->nullable()->after('payment_accounts');
            $table->string('company_logo_path')->nullable()->after('document_footer_notes');
            $table->string('company_stamp_path')->nullable()->after('company_logo_path');
            $table->string('authorized_signature_path')->nullable()->after('company_stamp_path');
        });

        Schema::table('materials', function (Blueprint $table) {
            $table->decimal('replacement_value', 14, 2)->nullable()->after('low_stock_threshold');
        });

        Schema::table('rental_orders', function (Blueprint $table) {
            $table->boolean('is_extension')->default(false)->after('status');
            $table->foreignId('parent_order_id')->nullable()->after('is_extension')->constrained('rental_orders')->nullOnDelete();
            $table->date('return_due_date')->nullable()->after('expected_return_date');
        });

        Schema::table('dispatches', function (Blueprint $table) {
            $table->string('receiver_signature_path')->nullable()->after('receiver_name');
        });
    }

    public function down(): void
    {
        Schema::table('dispatches', function (Blueprint $table) {
            $table->dropColumn('receiver_signature_path');
        });

        Schema::table('rental_orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('parent_order_id');
            $table->dropColumn(['is_extension', 'return_due_date']);
        });

        Schema::table('materials', function (Blueprint $table) {
            $table->dropColumn('replacement_value');
        });

        Schema::table('company_settings', function (Blueprint $table) {
            $table->dropColumn([
                'authorized_signatory_name',
                'authorized_signatory_phone',
                'payment_accounts',
                'agreement_clauses',
                'company_logo_path',
                'company_stamp_path',
                'authorized_signature_path',
            ]);
        });
    }
};
