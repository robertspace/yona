<?php

namespace App\Console\Commands;

use App\Casts\MessageContentAttributes;
use App\Models\Message;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Viết lại tin cũ theo cách lưu gọn hiện tại: thân thư trùng trong
 * `content_attributes.email` chỉ giữ một bản (MessageContentAttributes), và
 * `processed_message_content` bằng `content` thì để NULL (accessor đọc ra `content`).
 * Ghi thẳng cột, không qua model: không đổi `updated_at`, không bắn sự kiện tin.
 * Tin đã gọn thì không đổi gì, nên chạy lại bao nhiêu lần cũng được.
 */
class CompactMessageStorage extends Command
{
    private const CHUNK_SIZE = 500;

    protected $signature = 'messages:compact-storage
        {--dry-run : Chỉ đếm số tin và số byte gọn được, không ghi gì}';

    protected $description = 'Bỏ thân thư trùng và processed_message_content trùng content ở các tin đã lưu';

    public function handle(MessageContentAttributes $contentAttributesCast): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $compactedCount = 0;
        $savedBytes = 0;
        $model = new Message;

        Message::query()
            ->withoutGlobalScopes()
            ->select(['id', 'created_at', 'content', 'processed_message_content', 'content_attributes'])
            ->where(fn ($query) => $query
                ->whereNotNull('processed_message_content')
                ->orWhereRaw("content_attributes::text LIKE '%\"email\"%'"))
            ->chunkById(self::CHUNK_SIZE, function ($messages) use ($contentAttributesCast, $model, $dryRun, &$compactedCount, &$savedBytes) {
                foreach ($messages as $message) {
                    $raw = $message->getRawOriginal();
                    $rawAttributes = $raw['content_attributes'];
                    $compactAttributes = $rawAttributes === null ? null : $contentAttributesCast->set(
                        $model,
                        'content_attributes',
                        $contentAttributesCast->get($model, 'content_attributes', $rawAttributes, $raw),
                        $raw,
                    )['content_attributes'];
                    $changes = [];

                    if ($compactAttributes !== $rawAttributes) {
                        $changes['content_attributes'] = $compactAttributes;
                        $savedBytes += strlen((string) $rawAttributes) - strlen((string) $compactAttributes);
                    }

                    if ($raw['processed_message_content'] !== null && $raw['processed_message_content'] === $raw['content']) {
                        $changes['processed_message_content'] = null;
                        $savedBytes += strlen($raw['processed_message_content']);
                    }

                    if ($changes === []) {
                        continue;
                    }

                    $compactedCount++;

                    if (! $dryRun) {
                        DB::table('messages')
                            ->where('id', $raw['id'])
                            ->where('created_at', $raw['created_at'])
                            ->update($changes);
                    }
                }
            });

        $savedSize = number_format($savedBytes / 1048576, 1);
        $this->components->info($dryRun
            ? "Thử chạy: {$compactedCount} tin sẽ được viết gọn, bớt khoảng {$savedSize} MB chưa nén."
            : "Đã viết gọn {$compactedCount} tin, bớt khoảng {$savedSize} MB chưa nén.");

        return self::SUCCESS;
    }
}
