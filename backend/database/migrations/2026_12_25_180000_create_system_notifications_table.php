<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('system_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('target_role', 40)->nullable()->index();
            $table->string('category', 40)->index();
            $table->string('severity', 20)->default('warning')->index();
            $table->string('title');
            $table->text('message');
            $table->string('entity_type', 60)->nullable()->index();
            $table->unsignedBigInteger('entity_id')->nullable()->index();
            $table->string('action_href', 255)->nullable();
            $table->string('dedupe_key', 190)->index();
            $table->timestamp('read_at')->nullable()->index();
            $table->json('metadata')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'dedupe_key'], 'sys_notif_user_dedupe_unique');
            $table->index(['user_id', 'read_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('system_notifications');
    }
};
