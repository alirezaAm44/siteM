<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('content_pages', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('status', 20)->default('draft'); // draft|published
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });
        Schema::create('page_translations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('content_page_id')->constrained()->cascadeOnDelete();
            $table->string('locale', 5);
            $table->string('title');
            $table->text('body')->nullable();
            $table->string('meta_title')->nullable();
            $table->string('meta_description', 500)->nullable();
            $table->string('translation_status', 20)->default('source');
            $table->boolean('is_manual_locked')->default(false);
            $table->timestamps();
            $table->unique(['content_page_id', 'locale']);
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('page_translations');
        Schema::dropIfExists('content_pages');
    }
};
