<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('repair_tickets', function (Blueprint $table) {
            $table->id();
            $table->string('ticket_number', 50)->unique();
            $table->foreignId('material_id')->constrained('materials')->restrictOnDelete();
            $table->foreignId('location_id')->constrained('locations')->restrictOnDelete();
            $table->string('source_condition', 30)->default('damaged');
            $table->unsignedInteger('quantity');
            $table->unsignedInteger('repaired_qty')->default(0);
            $table->unsignedInteger('scrapped_qty')->default(0);
            $table->string('status', 30)->default('open')->index();
            $table->string('vendor_name', 255)->nullable();
            $table->decimal('estimated_cost', 14, 2)->default(0);
            $table->decimal('actual_cost', 14, 2)->default(0);
            $table->string('currency', 10)->default('RWF');
            $table->date('opened_date')->index();
            $table->date('expected_completion_date')->nullable();
            $table->date('completed_date')->nullable();
            $table->string('issue_description', 500);
            $table->text('resolution_notes')->nullable();
            $table->foreignId('opened_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('completed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->index(['material_id', 'location_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('repair_tickets');
    }
};
