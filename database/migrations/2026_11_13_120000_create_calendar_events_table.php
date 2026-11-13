<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Bản sao cục bộ sự kiện của lịch đã nối; mỗi lần lặp của sự kiện lặp là một dòng.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('calendar_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('calendar_id')->constrained()->cascadeOnDelete();
            $table->string('external_id');
            $table->string('recurring_event_id')->nullable();
            $table->jsonb('recurrence')->nullable();
            $table->string('etag');
            $table->string('title')->default('');
            $table->text('description')->nullable();
            $table->string('location')->nullable();
            $table->timestamp('starts_at', 6);
            $table->timestamp('ends_at', 6);
            $table->boolean('all_day')->default(false);
            $table->string('timezone', 64)->nullable();
            $table->string('status', 16)->default('confirmed');
            $table->string('color', 16)->nullable();
            $table->string('conference_url')->nullable();
            $table->string('organizer_email')->nullable();
            $table->jsonb('attendees')->default('[]');
            $table->string('self_response', 16)->nullable();
            $table->jsonb('reminders')->default('[]');
            $table->boolean('busy')->default(true);
            $table->timestamp('reminded_at', 6)->nullable();
            $table->timestamp('external_updated_at', 6)->nullable();
            $table->timestamps(6);

            $table->unique(['calendar_id', 'external_id']);
            $table->index(['calendar_id', 'starts_at']);
            $table->index(['calendar_id', 'ends_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('calendar_events');
    }
};
