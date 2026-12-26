<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('permission_grants', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('resource', 50);
            $table->string('action', 50);
            $table->string('scope_type', 20)->default('global'); // global|category|series|campaign
            $table->unsignedBigInteger('scope_id')->nullable();
            $table->foreignId('granted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->unique(['user_id', 'resource', 'action', 'scope_type', 'scope_id'], 'uq_grant_tuple');
            $table->index(['user_id', 'resource', 'action']);
        });
    }
    public function down(): void { Schema::dropIfExists('permission_grants'); }
};
