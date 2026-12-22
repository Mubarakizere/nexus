<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('material_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80)->unique();
            $table->string('description')->nullable();
            $table->boolean('is_active')->default(true)->index();
            $table->timestamps();
        });

        Schema::table('materials', function (Blueprint $table) {
            $table->foreignId('category_id')
                ->nullable()
                ->after('name')
                ->constrained('material_categories')
                ->nullOnDelete();
        });

        // Backfill any existing material categories into material_categories.
        $existingCategories = DB::table('materials')
            ->select('category')
            ->whereNotNull('category')
            ->distinct()
            ->pluck('category');

        $now = now();
        foreach ($existingCategories as $catName) {
            $trimmed = trim((string) $catName);
            if ($trimmed === '') {
                continue;
            }

            $categoryId = DB::table('material_categories')
                ->where('name', $trimmed)
                ->value('id');

            if (! $categoryId) {
                $categoryId = DB::table('material_categories')->insertGetId([
                    'name' => $trimmed,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            DB::table('materials')
                ->where('category', $catName)
                ->update(['category_id' => $categoryId]);
        }
    }

    public function down(): void
    {
        Schema::table('materials', function (Blueprint $table) {
            $table->dropConstrainedForeignId('category_id');
        });

        Schema::dropIfExists('material_categories');
    }
};
