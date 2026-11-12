<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Mốc đã nhắc ghi chú tới hạn: job nhắc chạy mỗi phút, có mốc này thì không nhắc lại.
// Đổi giờ hẹn thì mốc về rỗng để nhắc theo giờ mới.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('notes', function (Blueprint $table) {
            $table->timestamp('reminded_at', 6)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('notes', function (Blueprint $table) {
            $table->dropColumn('reminded_at');
        });
    }
};
