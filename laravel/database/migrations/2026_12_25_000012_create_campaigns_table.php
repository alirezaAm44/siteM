<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('campaigns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('series_id')->nullable()->constrained('campaign_series')->nullOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('slug')->unique();
            $table->string('status', 20)->default('draft'); // draft|published|archived
            $table->boolean('featured')->default(false);
            $table->integer('sort_order')->default(0);
            $table->bigInteger('goal_amount_minor')->nullable();
            $table->string('currency', 10)->default('IRR');
            $table->foreignId('cover_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->datetime('starts_at')->nullable();
            $table->datetime('ends_at')->nullable();
            $table->datetime('published_at')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['status', 'featured']);
            $table->index(['category_id', 'status']);
        });
        Schema::create('campaign_translations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campaign_id')->constrained()->cascadeOnDelete();
            $table->string('locale', 5);
            $table->string('title');
            $table->string('short_description', 500)->nullable();
            $table->text('description')->nullable();
            $table->string('meta_title')->nullable();
            $table->string('meta_description', 500)->nullable();
            $table->string('translation_status', 20)->default('source'); // source|machine|machine_reviewed|manual|stale
            $table->boolean('is_manual_locked')->default(false);
            $table->timestamps();
            $table->unique(['campaign_id', 'locale']);
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('campaign_translations');
        Schema::dropIfExists('campaigns');
    }
};
