<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('materials', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique();
            $table->string('name');
            $table->string('category', 80)->index();
            $table->text('specifications')->nullable();
            $table->string('unit', 40);
            $table->decimal('weight_kg', 10, 2)->nullable();
            $table->string('photo_path')->nullable();
            $table->unsignedInteger('low_stock_threshold')->default(10);
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('materials');
    }
};
