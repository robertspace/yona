<?php

namespace App\Console\Commands;

use App\Models\Attachment;
use App\Models\Concerns\Avatarable;
use Illuminate\Console\Command;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Chuyển tệp đính kèm đang nằm trên đĩa server (disk `public`) sang kho ngoài,
 * đặt theo nội dung như tệp mới: tệp trùng nội dung chỉ đẩy lên một lần. Bản ghi
 * trỏ sang đường dẫn mới; tệp local GIỮ NGUYÊN và được ghi vào tệp kê để
 * `attachments:prune-local` xoá sau thời gian giữ. Ghi thẳng cột, không qua model:
 * không bắn hook dựng ảnh thu nhỏ hay xoá tệp. Chạy lại chỉ đụng bản ghi còn ở `public`.
 */
class MoveAttachmentsToObjectStorage extends Command
{
    public const SOURCE_DISK = 'public';

    // Tệp local đã chuyển (disk `local`): mỗi dòng là tệp gốc, cách bằng tab với ảnh thu nhỏ của nó.
    public const MANIFEST_PATH = 'object-storage/moved-local-files.txt';

    public const MANIFEST_SEPARATOR = "\t";

    private const CHUNK_SIZE = 200;

    private const SHOWN_MISSING_IDS = 20;

    protected $signature = 'attachments:move-to-object-storage
        {--to=objects : Disk đích}
        {--dry-run : Chỉ đếm số tệp, dung lượng, tệp trùng và tệp thiếu, không ghi gì}';

    protected $description = 'Chuyển tệp đính kèm từ đĩa server sang kho ngoài, đặt theo nội dung';

    private int $movedCount = 0;

    private int $uploadedBytes = 0;

    private int $sharedCount = 0;

    /** @var list<int> */
    private array $missingIds = [];

    /** @var array<string, true> */
    private array $plannedPaths = [];

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $source = Storage::disk(self::SOURCE_DISK);
        $target = Storage::disk((string) $this->option('to'));

        Attachment::query()
            ->where('disk', self::SOURCE_DISK)
            ->whereNotNull('path')
            ->chunkById(self::CHUNK_SIZE, function ($attachments) use ($source, $target, $dryRun) {
                foreach ($attachments as $attachment) {
                    $this->move($attachment, $source, $target, $dryRun);
                }
            });

        if ($this->missingIds !== []) {
            $shownIds = array_slice($this->missingIds, 0, self::SHOWN_MISSING_IDS);
            $this->components->warn(sprintf(
                'Bỏ qua %d bản ghi vì tệp không còn trên đĩa: #%s%s',
                count($this->missingIds),
                implode(', #', $shownIds),
                count($this->missingIds) > count($shownIds) ? '…' : '',
            ));
        }

        $uploadedSize = number_format($this->uploadedBytes / 1048576, 1);
        $this->components->info(($dryRun ? 'Thử chạy: ' : '')
            ."{$this->movedCount} bản ghi chuyển sang `{$this->option('to')}`, đẩy lên {$uploadedSize} MB, "
            ."{$this->sharedCount} bản ghi dùng chung tệp đã có.");

        return self::SUCCESS;
    }

    private function move(Attachment $attachment, Filesystem $source, Filesystem $target, bool $dryRun): void
    {
        $localPath = (string) $attachment->path;

        if (! $source->exists($localPath)) {
            $this->missingIds[] = $attachment->id;

            return;
        }

        $newPath = Attachment::storagePathFor((string) hash_file('sha256', $source->path($localPath)), basename($localPath));
        $alreadyStored = isset($this->plannedPaths[$newPath]) || $target->exists($newPath);
        $this->plannedPaths[$newPath] = true;
        $this->movedCount++;

        if ($alreadyStored) {
            $this->sharedCount++;
        } else {
            $this->uploadedBytes += (int) $source->size($localPath);
        }

        if ($dryRun) {
            return;
        }

        $movedLocalPaths = [$localPath];

        if (! $alreadyStored) {
            $this->copy($source, $target, $localPath, $newPath);
        }

        $localThumbnail = Attachment::thumbnailPathFor($localPath);
        if ($attachment->hasThumbnail() && $source->exists($localThumbnail)) {
            $newThumbnail = Attachment::thumbnailPathFor($newPath);
            if (! $target->exists($newThumbnail)) {
                $this->copy($source, $target, $localThumbnail, $newThumbnail);
            }
            $movedLocalPaths[] = $localThumbnail;
        }

        DB::table('attachments')->where('id', $attachment->id)->update([
            'disk' => (string) $this->option('to'),
            'path' => $newPath,
        ]);
        $this->announceMovedAvatar($attachment);

        Storage::disk('local')->append(self::MANIFEST_PATH, implode(self::MANIFEST_SEPARATOR, $movedLocalPaths));
    }

    // Ảnh đại diện đổi URL khi đổi chỗ: chủ ảnh báo đổi ảnh để nơi đang trỏ link cũ tới nó cập nhật.
    private function announceMovedAvatar(Attachment $attachment): void
    {
        $owner = $attachment->attachable;

        if ($owner !== null && in_array(Avatarable::class, class_uses_recursive($owner), true) && $owner->avatar()->whereKey($attachment->id)->exists()) {
            $owner->announceAvatarChanged();
        }
    }

    private function copy(Filesystem $source, Filesystem $target, string $from, string $to): void
    {
        $stream = $source->readStream($from);

        try {
            if (! $target->writeStream($to, $stream)) {
                throw new \RuntimeException("Không đẩy được {$from} lên {$to}");
            }
        } finally {
            if (is_resource($stream)) {
                fclose($stream);
            }
        }
    }
}
