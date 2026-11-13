<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Tài khoản lịch bên ngoài một người đã nối (Google...). `credentials` do driver tự quản, lưu mã hoá.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('calendar_accounts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('account_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('provider', 32);
            $table->string('external_id');
            $table->string('email');
            $table->string('display_name')->nullable();
            $table->text('credentials');
            $table->string('status', 16)->default('active');
            $table->text('last_error')->nullable();
            $table->timestamps(6);

            $table->unique(['user_id', 'provider', 'external_id']);
            $table->index(['account_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calendar_accounts');
    }
};
