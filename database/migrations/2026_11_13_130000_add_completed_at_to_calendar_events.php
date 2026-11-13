<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Người dùng đánh dấu xong một sự kiện lịch ngoài ngay trong Yona. Nhà cung cấp không có trạng thái này
// nên nó chỉ sống ở Yona; đồng bộ không ghi đè cột này.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('calendar_events', function (Blueprint $table) {
            $table->timestamp('completed_at', 6)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('calendar_events', function (Blueprint $table) {
            $table->dropColumn('completed_at');
        });
    }
};
