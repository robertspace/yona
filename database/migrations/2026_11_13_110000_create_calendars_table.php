<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Một lịch trong tài khoản lịch đã nối, kèm trạng thái đồng bộ và kênh nhận báo thay đổi.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('calendars', function (Blueprint $table) {
            $table->id();
            $table->foreignId('calendar_account_id')->constrained()->cascadeOnDelete();
            $table->string('external_id');
            $table->string('name');
            $table->string('timezone', 64)->nullable();
            $table->string('color', 16)->nullable();
            $table->string('access_role', 16);
            $table->boolean('is_primary')->default(false);
            $table->boolean('is_visible')->default(true);
            $table->text('sync_token')->nullable();
            $table->string('watch_channel_id')->nullable();
            $table->string('watch_resource_id')->nullable();
            $table->timestamp('watch_expires_at', 6)->nullable();
            $table->timestamp('synced_at', 6)->nullable();
            $table->timestamps(6);

            $table->unique(['calendar_account_id', 'external_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calendars');
    }
};
