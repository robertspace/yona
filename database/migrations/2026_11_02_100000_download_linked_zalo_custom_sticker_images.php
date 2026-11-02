<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;

// Sticker tự tạo của Zalo từng được lưu chỉ bằng liên kết tới CDN của Zalo (trình duyệt không mở được); tải lại ảnh về.
return new class extends Migration
{
    public function up(): void
    {
        Artisan::call('messages:repair-zalo-custom-stickers');
    }

    public function down(): void {}
};
