<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Ghi chú thành sổ tay của người dùng: lưu được từ một tin (giữ đường về tin gốc), có hẹn,
// đánh dấu xong và ghim trong hội thoại. Ghi chú tự viết không gắn người nên contact_id rỗng được.
// Bảng messages chia partition với khoá chính (id, created_at), nên tin gốc trỏ bằng cặp cột.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('notes', function (Blueprint $table) {
            $table->unsignedBigInteger('contact_id')->nullable()->change();
            $table->foreignId('conversation_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedBigInteger('message_id')->nullable();
            $table->timestamp('message_created_at', 6)->nullable();
            $table->timestamp('due_at', 6)->nullable();
            $table->boolean('all_day')->default(false);
            $table->timestamp('completed_at', 6)->nullable();
            $table->timestamp('pinned_at', 6)->nullable();

            $table->index(['account_id', 'user_id', 'due_at']);
            $table->index(['conversation_id', 'pinned_at']);
        });

        DB::statement('ALTER TABLE notes ADD CONSTRAINT notes_message_id_foreign'
            .' FOREIGN KEY (message_id, message_created_at) REFERENCES messages (id, created_at)'
            .' ON UPDATE CASCADE ON DELETE SET NULL');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE notes DROP CONSTRAINT IF EXISTS notes_message_id_foreign');

        Schema::table('notes', function (Blueprint $table) {
            $table->dropIndex(['account_id', 'user_id', 'due_at']);
            $table->dropIndex(['conversation_id', 'pinned_at']);
            $table->dropConstrainedForeignId('conversation_id');
            $table->dropColumn(['message_id', 'message_created_at', 'due_at', 'all_day', 'completed_at', 'pinned_at']);
        });
    }
};
