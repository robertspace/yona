<?php

namespace App\Console\Commands;

use App\Jobs\Attachments\RetryAttachmentDownloadJob;
use App\Models\Attachment;
use App\Models\Message;
use App\Services\Channels\RemoteAttachmentDownloader;
use App\Services\Zalo\ZaloCustomSticker;
use App\Services\Zalo\ZaloPhotoUrl;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;

/**
 * Tin sticker tự tạo nhận từ Zalo trước khi driver nhận diện được đã lưu thành
 * ảnh (`content_type` text + đính kèm ảnh). Lệnh chuyển chúng về contract sticker
 * theo đúng luật nhận diện của driver (ZaloCustomSticker); đính kèm ảnh đã tải về
 * giữ nguyên làm ảnh hiển thị. Sticker có ảnh chỉ là liên kết tới CDN của Zalo (không
 * phải WebP) thì được tải lại về như ảnh thường. Chạy lại nhiều lần không đổi gì thêm.
 */
class RepairZaloCustomStickers extends Command
{
    private const CHUNK_SIZE = 200;

    protected $signature = 'messages:repair-zalo-custom-stickers
        {--dry-run : Chỉ in số đếm và id sẽ đổi, không ghi gì}';

    protected $description = 'Chuyển tin sticker tự tạo của Zalo đang lưu nhầm thành ảnh về tin sticker';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $repaired = 0;

        $this->candidates()->chunkById(self::CHUNK_SIZE, function ($messages) use ($dryRun, &$repaired) {
            foreach ($messages as $message) {
                $sticker = ZaloCustomSticker::fromZcaMessage($message->content_attributes['zca_message'] ?? null);

                if ($sticker === null) {
                    continue;
                }

                if (! $dryRun) {
                    $message->updateQuietly([
                        'content' => null,
                        'content_type' => Message::CONTENT_TYPES['sticker'],
                        'content_attributes' => [...$message->content_attributes, 'sticker' => $sticker->payload()],
                    ]);
                }

                $repaired++;
                $this->line(sprintf('  #%d  account %d', $message->id, $message->account_id));
            }
        });

        $this->components->info($dryRun
            ? "Thử chạy: {$repaired} tin sẽ chuyển thành sticker."
            : "Đã chuyển {$repaired} tin thành sticker.");

        $requeued = $this->downloadLinkedImages($dryRun);

        $this->components->info($dryRun
            ? "Thử chạy: {$requeued} ảnh sticker sẽ được tải về."
            : "Đã xếp {$requeued} ảnh sticker vào hàng tải về.");

        return self::SUCCESS;
    }

    private function downloadLinkedImages(bool $dryRun): int
    {
        $requeued = 0;

        $this->linkedStickers()->with('attachments')->chunkById(self::CHUNK_SIZE, function ($messages) use ($dryRun, &$requeued) {
            foreach ($messages as $message) {
                $sticker = ZaloCustomSticker::fromZcaMessage($message->content_attributes['zca_message'] ?? null);

                if ($sticker === null || $sticker->webpUrl !== null) {
                    continue;
                }

                foreach ($message->attachments as $attachment) {
                    if (filled($attachment->path) || blank($attachment->external_url)) {
                        continue;
                    }

                    if (! $dryRun) {
                        $attachment->update(RemoteAttachmentDownloader::fallbackAttributes(
                            accountId: $attachment->account_id,
                            filename: basename((string) parse_url($attachment->external_url, PHP_URL_PATH)),
                            externalUrl: $attachment->external_url,
                            reportedFileType: Attachment::FILE_TYPE_IMAGE,
                            alternativeUrls: ZaloPhotoUrl::alternativesFor($attachment->external_url),
                        ));
                        RetryAttachmentDownloadJob::schedule($attachment);
                    }

                    $requeued++;
                    $this->line(sprintf('  #%d  attachment %d', $message->id, $attachment->id));
                }
            }
        });

        return $requeued;
    }

    private function linkedStickers(): Builder
    {
        return Message::query()
            ->where('content_type', Message::CONTENT_TYPES['sticker'])
            ->whereRaw("(content_attributes)::jsonb #>> '{sticker,source}' = ?", [ZaloCustomSticker::SOURCE])
            ->whereHas('attachments', fn (Builder $query) => $query->whereNull('path')->whereNotNull('external_url'));
    }

    /** Lọc thô ở SQL cho đỡ quét; quyết định cuối là ZaloCustomSticker. */
    private function candidates(): Builder
    {
        return Message::query()
            ->where('content_type', '!=', Message::CONTENT_TYPES['sticker'])
            ->whereRaw("(content_attributes)::jsonb #>> '{zca_message,msgType}' = 'chat.photo'")
            ->whereRaw("(content_attributes)::jsonb #>> '{zca_message,content,params}' LIKE '%pStickerType%'");
    }
}
