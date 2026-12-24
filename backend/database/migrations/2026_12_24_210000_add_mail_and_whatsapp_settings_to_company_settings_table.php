<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('company_settings', function (Blueprint $table) {
            $table->text('mail_settings')->nullable()->after('agreement_clauses');
            $table->text('whatsapp_settings')->nullable()->after('mail_settings');
        });
    }

    public function down(): void
    {
        Schema::table('company_settings', function (Blueprint $table) {
            $table->dropColumn(['mail_settings', 'whatsapp_settings']);
        });
    }
};
