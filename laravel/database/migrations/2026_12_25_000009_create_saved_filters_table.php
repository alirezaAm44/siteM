<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('saved_filters', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('module', 50);
            $table->string('name', 120);
            $table->json('filters');
            $table->timestamps();
            $table->unique(['user_id', 'module', 'name']);
        });
    }
    public function down(): void { Schema::dropIfExists('saved_filters'); }
};
