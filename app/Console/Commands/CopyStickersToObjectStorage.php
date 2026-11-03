<?php

namespace App\Console\Commands;

use App\Models\Sticker;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/**
 * Chép nguyên cây tệp kho sticker từ đĩa lên kho ngoài (disk `stickers_objects`),
 * giữ đúng đường dẫn `{2 ký tự}/{hash}/…` mà tin đã gửi đang lưu. Chạy khi disk
 * `stickers` còn trên đĩa; chép xong mới đặt STICKERS_DISK_DRIVER=s3. Tệp đã có
 * trên kho thì bỏ qua, nên chạy lại để chép nốt phần dựng thêm trong lúc chuyển.
 */
class CopyStickersToObjectStorage extends Command
{
    private const TARGET_DISK = 'stickers_objects';

    protected $signature = 'stickers:copy-to-object-storage
        {--dry-run : Chỉ đếm số tệp và dung lượng sẽ chép}';

    protected $description = 'Chép tệp kho sticker từ đĩa server lên kho ngoài';

    public function handle(): int
    {
        if (config('filesystems.disks.'.Sticker::DISK.'.driver') !== 'local') {
            $this->components->error('Disk sticker đã không còn trên đĩa: không có gì để chép.');

            return self::FAILURE;
        }

        $dryRun = (bool) $this->option('dry-run');
        $source = Storage::disk(Sticker::DISK);
        $target = Storage::disk(self::TARGET_DISK);
        $copiedCount = 0;
        $copiedBytes = 0;
        $skippedCount = 0;

        foreach ($source->allFiles() as $path) {
            if ($target->exists($path)) {
                $skippedCount++;

                continue;
            }

            $copiedCount++;
            $copiedBytes += (int) $source->size($path);

            if ($dryRun) {
                continue;
            }

            $stream = $source->readStream($path);

            try {
                if (! $target->writeStream($path, $stream)) {
                    throw new \RuntimeException("Không chép được {$path}");
                }
            } finally {
                if (is_resource($stream)) {
                    fclose($stream);
                }
            }
        }

        $copiedSize = number_format($copiedBytes / 1048576, 1);
        $this->components->info(($dryRun ? 'Thử chạy: ' : '')."chép {$copiedCount} tệp ({$copiedSize} MB), {$skippedCount} tệp đã có sẵn trên kho.");

        return self::SUCCESS;
    }
}
