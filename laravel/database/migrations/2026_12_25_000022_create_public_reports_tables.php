<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('public_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campaign_id')->nullable()->constrained()->nullOnDelete();
            $table->string('slug')->unique();
            $table->string('status', 20)->default('draft'); // draft|pending_approval|approved|published|rejected
            $table->date('period_start');
            $table->date('period_end');
            $table->json('totals')->nullable(); // snapshot at publish time
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->datetime('approved_at')->nullable();
            $table->foreignId('published_by')->nullable()->constrained('users')->nullOnDelete();
            $table->datetime('published_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'published_at']);
        });
        Schema::create('public_report_translations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('public_report_id')->constrained()->cascadeOnDelete();
            $table->string('locale', 5);
            $table->string('title');
            $table->text('summary')->nullable();
            $table->string('translation_status', 20)->default('source');
            $table->boolean('is_manual_locked')->default(false);
            $table->timestamps();
            $table->unique(['public_report_id', 'locale']);
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('public_report_translations');
        Schema::dropIfExists('public_reports');
    }
};
