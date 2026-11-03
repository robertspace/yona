<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Tệp đính kèm đặt theo nội dung nên nhiều bản ghi dùng chung một tệp; trước khi
// xoá tệp, ReleaseStoredFileJob hỏi còn bản ghi nào cùng disk + path. CONCURRENTLY
// để không khoá ghi attachments khi deploy, nên không chạy trong transaction.
return new class extends Migration
{
    public $withinTransaction = false;

    private const INDEX = 'index_attachments_on_disk_and_path';

    public function up(): void
    {
        $this->dropIfInvalid();
        DB::statement('CREATE INDEX CONCURRENTLY IF NOT EXISTS '.self::INDEX.' ON attachments (disk, path)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX CONCURRENTLY IF EXISTS '.self::INDEX);
    }

    // Lần build CONCURRENTLY trước chết giữa chừng để lại index INVALID, và
    // `IF NOT EXISTS` sẽ bỏ qua nó — phải xoá đi để dựng lại.
    private function dropIfInvalid(): void
    {
        $invalid = DB::selectOne(
            'SELECT 1 AS invalid FROM pg_index JOIN pg_class ON pg_class.oid = pg_index.indexrelid'
            .' WHERE pg_class.relname = ? AND pg_class.relnamespace = current_schema()::regnamespace'
            .' AND NOT pg_index.indisvalid',
            [self::INDEX],
        );

        if ($invalid !== null) {
            DB::statement('DROP INDEX CONCURRENTLY IF EXISTS '.self::INDEX);
        }
    }
};
