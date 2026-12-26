<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('media_assets', function (Blueprint $table) {
            $table->id();
            $table->char('uuid', 36)->unique();
            $table->string('visibility', 10)->default('public'); // public|private
            $table->string('disk', 30)->default('public_media');
            $table->string('path');
            $table->string('original_name')->nullable();
            $table->string('mime', 100);
            $table->unsignedBigInteger('size_bytes');
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();
            $table->string('alt_fa')->nullable();
            $table->string('alt_en')->nullable();
            $table->string('alt_ar')->nullable();
            $table->unsignedBigInteger('campaign_id')->nullable(); // indexed link, no FK (created before campaigns; integrity enforced in app layer)
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['visibility', 'campaign_id']);
        });
    }
    public function down(): void { Schema::dropIfExists('media_assets'); }
};
