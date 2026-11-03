<?php

namespace App\Console\Commands;

use App\Models\Attachment;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Xoá tệp local mà `attachments:move-to-object-storage` đã chuyển lên kho ngoài,
 * sau thời gian giữ (link cũ đã nằm trong cache trình duyệt vẫn mở được trong lúc
 * giữ). Chỉ xoá tệp có trong tệp kê và không còn bản ghi nào trên disk `public`
 * trỏ tới; tệp đã xoá được bỏ khỏi tệp kê, nên chạy lại an toàn.
 */
class PruneMovedLocalAttachments extends Command
{
    protected $signature = 'attachments:prune-local
        {--dry-run : Chỉ đếm số tệp và dung lượng sẽ xoá}';

    protected $description = 'Xoá tệp local đã chuyển lên kho ngoài và không còn bản ghi nào dùng';

    public function handle(): int
    {
        $manifest = Storage::disk('local');

        if (! $manifest->exists(MoveAttachmentsToObjectStorage::MANIFEST_PATH)) {
            $this->components->info('Chưa có tệp nào được chuyển lên kho ngoài.');

            return self::SUCCESS;
        }

        $dryRun = (bool) $this->option('dry-run');
        $source = Storage::disk(MoveAttachmentsToObjectStorage::SOURCE_DISK);
        $lines = array_values(array_unique(array_filter(explode(PHP_EOL, (string) $manifest->get(MoveAttachmentsToObjectStorage::MANIFEST_PATH)))));
        $keptLines = [];
        $prunedCount = 0;
        $prunedBytes = 0;

        foreach ($lines as $line) {
            $paths = explode(MoveAttachmentsToObjectStorage::MANIFEST_SEPARATOR, $line);
            $isReferenced = Attachment::query()
                ->where('disk', MoveAttachmentsToObjectStorage::SOURCE_DISK)
                ->where('path', $paths[0])
                ->exists();

            if ($isReferenced) {
                $keptLines[] = $line;

                continue;
            }

            $existingPaths = array_values(array_filter($paths, fn (string $path) => $source->exists($path)));
            $prunedCount += count($existingPaths);
            $prunedBytes += array_sum(array_map(fn (string $path) => (int) $source->size($path), $existingPaths));

            if (! $dryRun) {
                $source->delete($existingPaths);
            }
        }

        if (! $dryRun) {
            $manifest->put(MoveAttachmentsToObjectStorage::MANIFEST_PATH, implode(PHP_EOL, $keptLines));
        }

        $prunedSize = number_format($prunedBytes / 1048576, 1);
        $this->components->info(($dryRun ? 'Thử chạy: ' : '')."xoá {$prunedCount} tệp local, {$prunedSize} MB.");

        return self::SUCCESS;
    }
}
