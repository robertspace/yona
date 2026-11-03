<?php

namespace App\Jobs\Attachments;

use App\Jobs\ApplicationJob;
use App\Models\Attachment;
use Illuminate\Support\Facades\Storage;

/**
 * Xoá tệp đã lưu khi không còn đính kèm nào trỏ tới. Tệp đặt theo nội dung nên
 * nhiều bản ghi dùng chung một tệp; job chạy trễ để một bản ghi mới đang mượn
 * đúng tệp này (chưa kịp commit) không bị mất tệp.
 */
class ReleaseStoredFileJob extends ApplicationJob
{
    public const DELAY_SECONDS = 600;

    /** @param  list<string>  $derivedPaths  tệp suy từ tệp chính (ảnh thu nhỏ), xoá cùng */
    public function __construct(
        public readonly string $disk,
        public readonly string $path,
        public readonly array $derivedPaths = [],
    ) {
        $this->onQueue('media');
    }

    public static function schedule(string $disk, string $path, array $derivedPaths = []): void
    {
        self::dispatch($disk, $path, $derivedPaths)->delay(self::DELAY_SECONDS)->afterCommit();
    }

    public function handle(): void
    {
        if (Attachment::query()->where('disk', $this->disk)->where('path', $this->path)->exists()) {
            return;
        }

        Storage::disk($this->disk)->delete([$this->path, ...$this->derivedPaths]);
    }
}
