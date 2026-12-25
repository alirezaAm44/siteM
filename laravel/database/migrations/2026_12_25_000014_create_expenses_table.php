<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campaign_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->bigInteger('amount_minor');
            $table->string('currency', 10)->default('IRR');
            $table->text('description')->nullable();
            $table->string('status', 20)->default('draft'); // draft|pending_approval|approved|rejected
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->datetime('submitted_at')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->datetime('approved_at')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->foreignId('document_media_id')->nullable()->constrained('media_assets')->nullOnDelete();
            $table->timestamps();
            $table->index(['campaign_id', 'status']);
        });
    }
    public function down(): void { Schema::dropIfExists('expenses'); }
};
