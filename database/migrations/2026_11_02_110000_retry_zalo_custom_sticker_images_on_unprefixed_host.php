<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;

// Ảnh sticker tự tạo đang chờ tải lại được thử thêm host CDN của Zalo không có tiền tố `b-`.
return new class extends Migration
{
    public function up(): void
    {
        Artisan::call('messages:repair-zalo-custom-stickers');
    }

    public function down(): void {}
};
