<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Ba index không truy vấn nào dùng tới: tìm tin chỉ đi qua search_fold(content)
// (index_messages_on_folded_content), campaign_id chỉ được hỏi `IS NULL` mà GIN
// không phục vụ, và (sender_type, sender_id) đã có index riêng. Bỏ index trên bảng
// cha partitioned là bỏ ở mọi partition; tháng mới tạo sau cũng không có.
return new class extends Migration
{
    private const INDEXES = [
        'index_messages_on_content' => 'USING gin (content gin_trgm_ops)',
        'index_messages_on_additional_attributes_campaign_id' => "USING gin ((additional_attributes -> 'campaign_id'))",
        'index_messages_on_sender_and_created' => 'USING btree (sender_type, sender_id, created_at)',
    ];

    public function up(): void
    {
        foreach (array_keys(self::INDEXES) as $name) {
            DB::statement("DROP INDEX IF EXISTS {$name}");
        }
    }

    public function down(): void
    {
        foreach (self::INDEXES as $name => $definition) {
            DB::statement("CREATE INDEX IF NOT EXISTS {$name} ON messages {$definition}");
        }
    }
};
