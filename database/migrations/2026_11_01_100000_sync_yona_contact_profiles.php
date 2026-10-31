<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;

// Chỉ dữ liệu, không đổi schema: liên hệ kênh Yona tạo trước khi có đồng bộ hồ sơ được đưa về
// tên, @username hiện tại của người dùng và đổi bản sao ảnh thành link.
return new class extends Migration
{
    public function up(): void
    {
        Artisan::call('yona:sync-contact-profiles');
    }

    public function down(): void {}
};
