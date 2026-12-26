<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('translation_jobs', function (Blueprint $table) {
            $table->id();
            $table->string('entity_type', 30); // campaign|news|page|public_report
            $table->unsignedBigInteger('entity_id');
            $table->string('source_locale', 5)->default('fa');
            $table->string('target_locale', 5);
            $table->string('source_hash', 64);
            $table->json('translated_payload')->nullable();
            $table->string('status', 20)->default('pending'); // pending|draft|approved|rejected|failed|applied
            $table->string('provider', 50)->nullable();
            $table->text('error')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->datetime('reviewed_at')->nullable();
            $table->timestamps();
            $table->index(['entity_type', 'entity_id', 'target_locale']);
        });
    }
    public function down(): void { Schema::dropIfExists('translation_jobs'); }
};
