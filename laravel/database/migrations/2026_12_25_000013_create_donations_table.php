<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('donations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('campaign_id')->constrained()->cascadeOnDelete();
            $table->string('donor_name')->nullable();
            $table->string('donor_phone', 30)->nullable();
            $table->string('donor_email')->nullable();
            $table->bigInteger('amount_minor');
            $table->string('currency', 10)->default('IRR');
            $table->string('method', 20)->default('manual'); // manual|gateway
            $table->string('status', 20)->default('pending'); // pending|successful|failed
            $table->string('reference_code', 40)->unique();
            $table->string('gateway_ref')->nullable();
            $table->string('idempotency_key', 80)->nullable()->unique();
            $table->boolean('is_anonymous')->default(false);
            $table->text('note')->nullable();
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->datetime('confirmed_at')->nullable();
            $table->timestamps();
            $table->index(['campaign_id', 'status']);
            $table->index('created_at');
        });
    }
    public function down(): void { Schema::dropIfExists('donations'); }
};
