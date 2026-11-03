<?php

namespace App\Models;

use App\Exceptions\MessageValidationException;
use App\Jobs\Attachments\GenerateAttachmentThumbnailJob;
use App\Jobs\Attachments\ReleaseStoredFileJob;
use App\Jobs\Attachments\RetryAttachmentDownloadJob;
use App\Models\Concerns\IndexedForSearch;
use App\Support\FileUploadLimit;
use App\Support\ImageCompressor;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Storage;

// ActiveStorage thay bằng cột disk/path/filename/content_type/byte_size (quyết định #9)
// và attachable morph thay `belongs_to :message` (bảng dùng chung với avatar A4).
class Attachment extends Model
{
    use IndexedForSearch;

    public const FILE_TYPE_IMAGE = 0;

    public const FILE_TYPE_AUDIO = 1;

    public const FILE_TYPE_VIDEO = 2;

    public const FILE_TYPE_FILE = 3;

    public const FILE_TYPE_LOCATION = 4;

    public const FILE_TYPE_FALLBACK = 5;

    public const FILE_TYPE_SHARE = 6;

    public const FILE_TYPE_STORY_MENTION = 7;

    public const FILE_TYPE_CONTACT = 8;

    public const FILE_TYPE_IG_REEL = 9;

    public const FILE_TYPE_IG_POST = 10;

    public const FILE_TYPE_IG_STORY = 11;

    public const FILE_TYPE_EMBED = 12;

    public const FILE_TYPES = [
        'image' => self::FILE_TYPE_IMAGE,
        'audio' => self::FILE_TYPE_AUDIO,
        'video' => self::FILE_TYPE_VIDEO,
        'file' => self::FILE_TYPE_FILE,
        'location' => self::FILE_TYPE_LOCATION,
        'fallback' => self::FILE_TYPE_FALLBACK,
        'share' => self::FILE_TYPE_SHARE,
        'story_mention' => self::FILE_TYPE_STORY_MENTION,
        'contact' => self::FILE_TYPE_CONTACT,
        'ig_reel' => self::FILE_TYPE_IG_REEL,
        'ig_post' => self::FILE_TYPE_IG_POST,
        'ig_story' => self::FILE_TYPE_IG_STORY,
        'embed' => self::FILE_TYPE_EMBED,
    ];

    public const ACCEPTABLE_FILE_TYPES = [
        'text/csv', 'text/plain', 'text/rtf', 'text/xml',
        'application/json', 'application/pdf',
        'application/xml',
        'application/zip', 'application/x-7z-compressed', 'application/vnd.rar', 'application/x-tar',
        'application/msword', 'application/vnd.ms-excel', 'application/vnd.ms-powerpoint', 'application/rtf',
        'application/vnd.oasis.opendocument.text',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/x-pkcs12', 'application/pkcs12',
    ];

    public const ACCEPTABLE_FILE_EXTENSIONS = ['pfx', 'xml'];

    public const GENERIC_FILE_CONTENT_TYPES = ['application/octet-stream'];

    private const CONTENT_HASH_ALGORITHM = 'sha256';

    private const STORAGE_DIRECTORY = 'attachments';

    // ActiveStorage::Service.url_expires_in mặc định của gốc = 5 phút.
    private const DOWNLOAD_URL_TTL_SECONDS = 300;

    // FileTypeHelper#image_file? / #video_file? — danh sách loại xem trước được.
    private const IMAGE_CONTENT_TYPES = [
        'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/bmp', 'image/webp', 'image',
    ];

    private const VIDEO_CONTENT_TYPES = [
        'video/ogg', 'video/mp4', 'video/webm', 'video/quicktime', 'video',
    ];

    // with_attached_file? — các loại thực sự mang tệp trên đĩa.
    public const FILE_BEARING_TYPES = [
        self::FILE_TYPE_IMAGE, self::FILE_TYPE_AUDIO, self::FILE_TYPE_VIDEO, self::FILE_TYPE_FILE,
    ];

    // Loại tìm được theo tên tệp: loại mang tệp, cộng tệp chưa tải về được (tên
    // nằm ở fallback_title). Location/contact card cũng dùng fallback_title cho
    // chữ khác nên không nằm trong danh sách này.
    public const SEARCHABLE_FILE_TYPES = [...self::FILE_BEARING_TYPES, self::FILE_TYPE_FALLBACK];

    // Nhóm của khối "Ảnh/video · Tệp" ở panel hội thoại — cùng cách chia với
    // SHARED_MEDIA_TYPES của giao diện (components-next/message/constants.ts): âm thanh
    // không có hình để xếp lưới nên nằm ở Tệp.
    public const SHARED_KIND_FILE_TYPES = [
        'media' => [self::FILE_TYPE_IMAGE, self::FILE_TYPE_VIDEO, self::FILE_TYPE_IG_REEL],
        'files' => [self::FILE_TYPE_FILE, self::FILE_TYPE_AUDIO],
    ];

    // Đánh dấu bản ghi âm nhân viên thu ngay ở ô soạn (khác một tệp âm thanh tải lên).
    public const META_VOICE_MESSAGE = 'is_voice_message';

    // Đính kèm `fallback` do tải hỏng tạm thời, URL gốc tải lại được không cần bí
    // mật của kênh. Giữ loại kênh báo về để lượt tải lại suy loại như đường gốc.
    public const META_DOWNLOAD_RETRY = 'download_retry';

    // Ảnh đã qua bước dựng ảnh thu nhỏ: true = có tệp thu nhỏ, false = không cần/không dựng được.
    public const META_THUMBNAIL = 'thumb';

    // displayName() viết bằng SQL, trùng biểu thức index index_attachments_on_folded_display_name.
    public const DISPLAY_NAME_SQL = "COALESCE(NULLIF(attachments.filename, ''), attachments.fallback_title)";

    protected $fillable = [
        'account_id',
        'role',
        'file_type',
        'extension',
        'external_url',
        'coordinates_lat',
        'coordinates_long',
        'fallback_title',
        'meta',
        'disk',
        'path',
        'filename',
        'content_type',
        'byte_size',
    ];

    protected $attributes = [
        'disk' => 'public',
        'file_type' => self::FILE_TYPE_IMAGE,
    ];

    protected function casts(): array
    {
        return [
            'meta' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::saving(function (Attachment $attachment) {
            $attachment->setExtension();
            $attachment->validateExternalUrlLength();
            $attachment->validateFile();
        });

        static::created(function (Attachment $attachment) {
            if ($attachment->awaitsDownloadRetry()) {
                RetryAttachmentDownloadJob::schedule($attachment);
            }
        });

        // Tạo mới hoặc gắn tệp mới (fallback tải lại được thành ảnh).
        static::saved(function (Attachment $attachment) {
            if (($attachment->wasRecentlyCreated || $attachment->wasChanged('path')) && $attachment->needsThumbnail()) {
                GenerateAttachmentThumbnailJob::dispatch($attachment)->afterCommit();
            }
        });

        static::deleted(fn (Attachment $attachment) => $attachment->discardStoredFile());
    }

    public function attachable(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * Xoá hội thoại/tin nhắn bằng ràng buộc cascade của DB bỏ qua hook của Message, nên
     * hàng cha (hộp thư, liên hệ) gọi hàm này trước khi tự xoá để tệp trên đĩa được dọn theo.
     *
     * @param  Builder<Message>  $messages
     */
    public static function purgeForMessages(Builder $messages): void
    {
        static::query()
            ->whereMorphedTo('attachable', Message::class)
            ->whereIn('attachable_id', $messages->select('messages.id'))
            ->chunkById(200, fn ($attachments) => $attachments->each->delete());
    }

    // Tài liệu tìm kiếm "tệp": tệp đính kèm tin nhắn thuộc loại tìm được theo tên.
    /**
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeSearchDocuments(Builder $query): Builder
    {
        return $query->whereMorphedTo('attachable', Message::class)
            ->whereIn('attachments.file_type', self::SEARCHABLE_FILE_TYPES);
    }

    // Sticker mang một đính kèm ảnh (kể cả sticker kho Yona mượn static.png) nhưng
    // không phải ảnh/tệp khách chia sẻ: lọc theo loại của TIN, không theo loại đính kèm.
    /**
     * @param  Builder<self>  $query
     * @return Builder<self>
     */
    public function scopeExcludingStickers(Builder $query): Builder
    {
        return $query->whereNotIn(
            'attachments.attachable_id',
            Message::query()->select('messages.id')->where('messages.content_type', Message::CONTENT_TYPES['sticker']),
        );
    }

    public function isSearchDocument(): bool
    {
        return $this->attachable_type === (new Message)->getMorphClass()
            && in_array($this->file_type, self::SEARCHABLE_FILE_TYPES);
    }

    // FileTypeHelper#file_type — suy loại xem trước từ content-type.
    public static function fileTypeFor(?string $contentType): int
    {
        if (in_array($contentType, self::IMAGE_CONTENT_TYPES, true)) {
            return self::FILE_TYPE_IMAGE;
        }

        if (in_array($contentType, self::VIDEO_CONTENT_TYPES, true)) {
            return self::FILE_TYPE_VIDEO;
        }

        if ($contentType !== null && str_contains($contentType, 'audio/')) {
            return self::FILE_TYPE_AUDIO;
        }

        return self::FILE_TYPE_FILE;
    }

    /**
     * Loại của tệp kênh gửi về. Kênh báo loại cụ thể (ảnh, video, âm thanh…)
     * thì theo kênh. Kênh chỉ báo "tệp" hoặc không báo gì thì đó không phải lời
     * khẳng định loại, nên suy theo MIME đã dò từ nội dung.
     */
    public static function fileTypeFromChannel(?int $reportedFileType, ?string $contentType): int
    {
        if ($reportedFileType === null || $reportedFileType === self::FILE_TYPE_FILE) {
            return self::fileTypeFor($contentType);
        }

        return $reportedFileType;
    }

    /**
     * Lưu tệp tải lên vào đĩa và trả về thuộc tính dựng bản ghi — nguồn duy nhất
     * cho cả đường multipart (MessageBuilder) lẫn đường upload trực tiếp.
     *
     * @return array<string, mixed>
     */
    public static function storeUpload(UploadedFile $file, ?int $accountId): array
    {
        return self::storeLocalFile(
            (string) $file->getRealPath(),
            $file->getClientOriginalName(),
            $file->getClientMimeType() ?: $file->getMimeType(),
            $accountId,
        );
    }

    /**
     * Lưu tệp đã ở dạng chuỗi bytes (tệp đính kèm bóc từ thư đến) — cùng đường
     * lưu với storeUpload, chỉ khác nguồn dữ liệu.
     *
     * @return array<string, mixed>
     */
    public static function storeContents(string $contents, string $filename, ?string $contentType, ?int $accountId): array
    {
        $compressed = app(ImageCompressor::class)->compress($contents, $contentType);

        return $compressed === null
            ? self::storeBytes($contents, $filename, $contentType, $accountId)
            : self::storeCompressedImage($compressed, $filename, $accountId);
    }

    /**
     * @param  array{contents: string, content_type: string, extension: string}  $compressed
     * @return array<string, mixed>
     */
    private static function storeCompressedImage(array $compressed, string $filename, ?int $accountId): array
    {
        $compressedFilename = pathinfo($filename, PATHINFO_FILENAME).'.'.$compressed['extension'];

        return self::storeBytes($compressed['contents'], $compressedFilename, $compressed['content_type'], $accountId);
    }

    /** @return array<string, mixed> */
    private static function storeBytes(string $contents, string $filename, ?string $contentType, ?int $accountId): array
    {
        $path = self::storagePathFor(hash(self::CONTENT_HASH_ALGORITHM, $contents), $filename);
        $disk = Storage::disk(self::storageDisk());

        if (! $disk->exists($path)) {
            $disk->put($path, $contents);
        }

        return self::storedAttributes(
            $path,
            $filename,
            $contentType,
            $accountId,
            strlen($contents),
            @getimagesizefromstring($contents),
        );
    }

    /**
     * Cùng đường lưu với storeContents nhưng nguồn là một tệp có sẵn trên đĩa và
     * dữ liệu chảy thẳng từ tệp sang kho — đường tải đính kèm của kênh dùng cái
     * này để một tệp 40MB không bao giờ nằm nguyên trong RAM của worker.
     *
     * @return array<string, mixed>
     */
    public static function storeLocalFile(string $localPath, string $filename, ?string $contentType, ?int $accountId): array
    {
        // Chỉ ảnh mới đọc cả tệp vào RAM để nén; tệp khác vẫn chảy thẳng sang kho.
        $compressed = ImageCompressor::accepts($contentType) && is_file($localPath)
            ? app(ImageCompressor::class)->compress((string) file_get_contents($localPath), $contentType)
            : null;

        if ($compressed !== null) {
            return self::storeCompressedImage($compressed, $filename, $accountId);
        }

        $path = self::storeLocalFileAt($localPath, $filename);

        return self::storedAttributes(
            $path,
            $filename,
            $contentType,
            $accountId,
            (int) filesize($localPath),
            @getimagesize($localPath),
        );
    }

    // Disk nhận tệp mới; bản ghi đã lưu đọc theo cột `disk` của chính nó.
    public static function storageDisk(): string
    {
        return (string) config('yona.attachments.disk', 'public');
    }

    // Đẩy tệp trên đĩa sang kho dạng luồng (tệp 40 MB không nằm nguyên trong RAM);
    // nội dung đã có trong kho thì không đẩy lại.
    private static function storeLocalFileAt(string $localPath, string $filename): string
    {
        $contentHash = is_file($localPath) ? hash_file(self::CONTENT_HASH_ALGORITHM, $localPath) : false;

        if ($contentHash === false) {
            throw new MessageValidationException("Không đọc được tệp {$localPath}");
        }

        $path = self::storagePathFor($contentHash, $filename);
        $disk = Storage::disk(self::storageDisk());

        if ($disk->exists($path)) {
            return $path;
        }

        $handle = fopen($localPath, 'rb');

        if ($handle === false) {
            throw new MessageValidationException("Không đọc được tệp {$localPath}");
        }

        try {
            $disk->writeStream($path, $handle);
        } finally {
            if (is_resource($handle)) {
                fclose($handle);
            }
        }

        return $path;
    }

    // Tệp đặt theo nội dung: cùng nội dung là cùng một tệp, mọi bản ghi mượn chung.
    public static function storagePathFor(string $contentHash, string $filename): string
    {
        $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));

        return self::STORAGE_DIRECTORY.'/'.substr($contentHash, 0, 2).'/'.$contentHash.($extension !== '' ? ".{$extension}" : '');
    }

    /**
     * @param  array<int, mixed>|false  $dimensions  kết quả getimagesize*
     * @return array<string, mixed>
     */
    private static function storedAttributes(
        string $path,
        string $filename,
        ?string $contentType,
        ?int $accountId,
        int $byteSize,
        array|false $dimensions,
    ): array {
        return [
            'account_id' => $accountId,
            'file_type' => self::fileTypeFor($contentType),
            'disk' => self::storageDisk(),
            'path' => $path,
            'filename' => $filename,
            'content_type' => $contentType,
            'byte_size' => $byteSize,
            'meta' => $dimensions === false ? [] : ['width' => $dimensions[0], 'height' => $dimensions[1]],
        ];
    }

    /**
     * Tương đương signed_id của ActiveStorage — tham chiếu tệp đã lưu, ký kèm
     * account để không dùng chéo tài khoản.
     *
     * @param  array<string, mixed>  $attributes
     */
    public static function signUpload(array $attributes): string
    {
        return Crypt::encryptString(json_encode($attributes));
    }

    /**
     * Thuộc tính cho một bản ghi đính kèm độc lập mượn chung tệp này, không sao
     * tệp: tệp chỉ bị xoá khi không còn bản ghi nào trỏ tới (discardStoredFile).
     * Null khi không còn tệp.
     *
     * @return array<string, mixed>|null
     */
    public function copyStoredFile(): ?array
    {
        if (! $this->hasFile() || ! Storage::disk($this->disk)->exists((string) $this->path)) {
            return null;
        }

        return $this->storedFileAttributes();
    }

    /**
     * Dọn bản sao từ copyStoredFile() chưa gắn vào đính kèm nào (tin không được
     * tạo, hoặc lỗi nổ sau khi tin đã lưu): tệp còn bản ghi nào trỏ tới thì giữ.
     *
     * @param  list<array<string, mixed>>  $copies
     */
    public static function discardUnattachedCopies(array $copies): void
    {
        if ($copies === []) {
            return;
        }

        foreach ($copies as $copy) {
            (new self($copy))->discardStoredFile();
        }
    }

    /**
     * Bản ghi sở hữu tệp của nó, trừ khi tệp nằm trên disk dùng chung (tệp mượn):
     * tệp mượn thuộc về nơi khác nên xoá, sao chép hay dọn bản ghi không đụng tới.
     */
    public function ownsStoredFile(): bool
    {
        return ! in_array($this->disk, (array) config('yona.attachment_borrowed_disks', []), true);
    }

    // Nguồn duy nhất của việc xoá tệp đính kèm khỏi đĩa; tệp còn bản ghi khác mượn thì giữ.
    public function discardStoredFile(): void
    {
        if ($this->hasFile() && $this->ownsStoredFile()) {
            ReleaseStoredFileJob::schedule($this->disk, (string) $this->path, $this->hasThumbnail() ? [$this->thumbnailPath()] : []);
        }
    }

    /** @return array<string, mixed> */
    private function storedFileAttributes(): array
    {
        return [
            'account_id' => $this->account_id,
            'file_type' => $this->file_type,
            'disk' => $this->disk,
            'path' => $this->path,
            'filename' => $this->filename,
            'content_type' => $this->content_type,
            'byte_size' => $this->byte_size,
            // Cùng đường dẫn nên dùng chung luôn ảnh thu nhỏ đã dựng.
            'meta' => $this->meta ?? [],
        ];
    }

    /** @return array<string, mixed> */
    public static function resolveSignedUpload(string $signedId, ?int $accountId): array
    {
        try {
            $attributes = json_decode(Crypt::decryptString($signedId), true);
        } catch (DecryptException) {
            $attributes = null;
        }

        if (! is_array($attributes) || ($attributes['account_id'] ?? null) !== $accountId) {
            throw new MessageValidationException('Attachment reference is invalid');
        }

        return $attributes;
    }

    public function fileTypeName(): string
    {
        return array_flip(self::FILE_TYPES)[$this->file_type];
    }

    public function isImage(): bool
    {
        return $this->file_type === self::FILE_TYPE_IMAGE;
    }

    public function isVoiceMessage(): bool
    {
        return $this->file_type === self::FILE_TYPE_AUDIO && ($this->meta[self::META_VOICE_MESSAGE] ?? false) === true;
    }

    public function awaitsDownloadRetry(): bool
    {
        return $this->file_type === self::FILE_TYPE_FALLBACK
            && filled($this->external_url)
            && is_array($this->meta[self::META_DOWNLOAD_RETRY] ?? null);
    }

    public function reportedFileTypeForRetry(): ?int
    {
        $reportedFileType = $this->meta[self::META_DOWNLOAD_RETRY]['reported_file_type'] ?? null;

        return is_int($reportedFileType) ? $reportedFileType : null;
    }

    /**
     * URL lượt tải lại thử theo thứ tự: liên kết gốc rồi các bản thay thế kênh đã khai.
     *
     * @return list<string>
     */
    public function downloadRetryUrls(): array
    {
        $alternativeUrls = $this->meta[self::META_DOWNLOAD_RETRY]['alternative_urls'] ?? [];

        return [(string) $this->external_url, ...array_values(array_filter((array) $alternativeUrls, 'is_string'))];
    }

    public function withAttachedFile(): bool
    {
        return in_array($this->file_type, self::FILE_BEARING_TYPES, true) && $this->hasFile();
    }

    public function hasFile(): bool
    {
        return filled($this->path);
    }

    // file_url gốc trả '' khi chưa gắn tệp.
    public function fileUrl(): string
    {
        // URL kết thúc bằng tên tệp gốc như ActiveStorage — giao diện lấy tên
        // hiển thị từ chính URL này.
        return $this->hasFile() ? $this->signedFileUrl(null) : '';
    }

    // Link ký trên chính site cho mọi đính kèm tải được, kể cả chỉ trỏ ra URL ngoài
    // (sticker kênh, kho sticker trên kho ngoài): bên nhận chỉ tin một host rồi đi theo chuyển hướng.
    public function linkUrl(): string
    {
        return $this->hasFile() || filled($this->external_url) ? $this->signedFileUrl(null) : '';
    }

    public function linkFilename(): string
    {
        return $this->filename
            ?: (rawurldecode(basename((string) ($this->path ?: parse_url((string) $this->external_url, PHP_URL_PATH)))) ?: 'attachment');
    }

    // Nơi link ký chuyển tới: tệp đã lưu, không có thì URL ngoài của chính bản ghi.
    public function linkTarget(): ?string
    {
        if ($this->hasFile()) {
            return Storage::disk($this->disk)->url((string) $this->path);
        }

        return filled($this->external_url) ? (string) $this->external_url : null;
    }

    // `blob.url` của gốc: URL dịch vụ đĩa ký HẠN 5 phút, dành cho bên thứ ba tải
    // về (redirect không đi qua được ở nhiều nền tảng).
    public function downloadUrl(): string
    {
        return $this->hasFile() ? $this->signedFileUrl(self::downloadUrlExpiry()) : '';
    }

    private function signedFileUrl(?int $expiresAt): string
    {
        return route('attachments.show', [
            'attachment' => $this->id,
            'token' => self::fileToken((int) $this->id, $expiresAt, $this->storedFileVersion()),
            // Mã hoá trước: bộ dựng URL của Laravel để nguyên `%`, `#`, `?` trong tham số, nên tên tệp như
            // "giảm giá 20%.xlsx" ra link hỏng. Mã hoá hai lần rồi bộ dựng gỡ một lần thành đúng một lần.
            'filename' => rawurlencode($this->linkFilename()),
        ]);
    }

    /**
     * Hạn của URL tải về rơi vào mốc cố định thay vì `now()+5 phút`: hai lần dựng
     * URL cho cùng một tệp trong cùng cửa sổ ra ĐÚNG một chuỗi (URL ổn định để
     * so sánh/cache), tuổi thọ thực nằm trong khoảng 5–10 phút.
     */
    private static function downloadUrlExpiry(): int
    {
        $ttl = max(60, (int) config('yona.attachments.download_url_ttl', self::DOWNLOAD_URL_TTL_SECONDS));

        return (intdiv(time(), $ttl) + 2) * $ttl;
    }

    /**
     * Chữ ký của một tệp đính kèm — tương đương `signed_id` mà ActiveStorage nhét
     * vào URL blob. Đặt trong ĐƯỜNG DẪN chứ không phải query string để tên tệp
     * vẫn là đoạn cuối URL (giao diện đọc tên hiển thị từ đó).
     *
     * @param  int|null  $expiresAt  null = không hết hạn (URL hiển thị trong app,
     *                               giống blobs/redirect của gốc)
     * @param  string|null  $fileVersion  đổi khi tệp trên đĩa đổi (tải lại, khôi phục):
     *                                    URL đổi theo, nên trình duyệt không dùng lại
     *                                    chuyển hướng 301 đã lưu tới tệp cũ
     */
    public static function fileToken(int $attachmentId, ?int $expiresAt, ?string $fileVersion = null): string
    {
        $claims = ['id' => $attachmentId, 'exp' => $expiresAt];
        if ($fileVersion !== null) {
            $claims['v'] = $fileVersion;
        }
        $payload = self::base64UrlEncode((string) json_encode($claims));

        return $payload.'.'.self::base64UrlEncode(hash_hmac('sha256', $payload, self::fileTokenKey(), true));
    }

    public static function fileTokenIsValid(string $token, int $attachmentId): bool
    {
        [$payload, $signature] = array_pad(explode('.', $token, 2), 2, '');

        if ($payload === '' || $signature === '') {
            return false;
        }

        $expected = self::base64UrlEncode(hash_hmac('sha256', $payload, self::fileTokenKey(), true));

        if (! hash_equals($expected, $signature)) {
            return false;
        }

        $claims = json_decode((string) self::base64UrlDecode($payload), true);

        if (! is_array($claims) || ($claims['id'] ?? null) !== $attachmentId) {
            return false;
        }

        $expiresAt = $claims['exp'] ?? null;

        return $expiresAt === null || (is_int($expiresAt) && $expiresAt > time());
    }

    private function storedFileVersion(): string
    {
        return substr(hash('sha256', (string) $this->path), 0, 12);
    }

    private static function fileTokenKey(): string
    {
        return (string) config('app.key');
    }

    private static function base64UrlEncode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $value): string
    {
        return (string) base64_decode(strtr($value, '-_', '+/'), true);
    }

    // Ảnh chưa có ảnh thu nhỏ (đang dựng, đã nhỏ sẵn, GIF động) dùng chính ảnh gốc.
    public function thumbUrl(): string
    {
        if (! $this->hasFile() || ! $this->isImage()) {
            return '';
        }

        return $this->hasThumbnail() ? Storage::disk($this->disk)->url($this->thumbnailPath()) : $this->fileUrl();
    }

    public function needsThumbnail(): bool
    {
        return $this->isImage()
            && $this->attachable_type === (new Message)->getMorphClass()
            && $this->hasFile()
            && $this->ownsStoredFile()
            && ! array_key_exists(self::META_THUMBNAIL, $this->meta ?? []);
    }

    public function hasThumbnail(): bool
    {
        return $this->hasFile() && ($this->meta[self::META_THUMBNAIL] ?? false) === true;
    }

    // Tên ảnh thu nhỏ suy từ đường dẫn tệp gốc: tệp gốc đổi thì URL ảnh thu nhỏ đổi theo.
    public function thumbnailPath(): string
    {
        return self::thumbnailPathFor((string) $this->path);
    }

    public static function thumbnailPathFor(string $path): string
    {
        return dirname($path).'/thumbs/'.pathinfo($path, PATHINFO_FILENAME).'.webp';
    }

    // Attachment#url — dùng chung cho avatar (A4) lẫn attachment tin nhắn.
    public function url(): ?string
    {
        if ($this->external_url) {
            return $this->external_url;
        }

        return $this->path ? Storage::disk($this->disk)->url($this->path) : null;
    }

    // Tương đương belongs_to :message — attachable morph về Message.
    public function messageId(): ?int
    {
        return $this->attachable_type === 'Message' ? $this->attachable_id : null;
    }

    // Tên tệp người dùng thấy: tên gốc, hoặc tên kênh báo về khi chưa tải được tệp.
    // Cùng luật với DISPLAY_NAME_SQL.
    public function displayName(): ?string
    {
        return ($this->filename ?? '') !== '' ? $this->filename : $this->fallback_title;
    }

    // _attachment.json.jbuilder = push_event_data + created_at của message
    // (sender chỉ dùng ở kênh khác, FE chia sẻ tệp không đọc tới).
    public function apiData(): array
    {
        $message = $this->attachable instanceof Message ? $this->attachable : null;

        return [
            ...$this->pushEventData(),
            'created_at' => $message?->created_at?->timestamp,
        ];
    }

    public function pushEventData(): array
    {
        return [...$this->baseData(), ...$this->metadataForFileType()];
    }

    private function baseData(): array
    {
        return [
            'id' => $this->id,
            'message_id' => $this->messageId(),
            'file_type' => $this->fileTypeName(),
            'account_id' => $this->account_id,
        ];
    }

    private function metadataForFileType(): array
    {
        return match ($this->file_type) {
            self::FILE_TYPE_LOCATION => $this->locationMetadata(),
            self::FILE_TYPE_FALLBACK => $this->fallbackData(),
            self::FILE_TYPE_CONTACT => $this->contactMetadata(),
            self::FILE_TYPE_AUDIO => $this->audioMetadata(),
            self::FILE_TYPE_EMBED => ['data_url' => $this->external_url],
            default => $this->hasFile()
                ? $this->fileMetadata()
                : ['data_url' => $this->external_url, 'thumb_url' => ''],
        };
    }

    private function fileMetadata(): array
    {
        return [
            'extension' => $this->extension,
            'content_type' => $this->content_type,
            'data_url' => $this->fileUrl(),
            'thumb_url' => $this->thumbUrl(),
            'file_size' => $this->byte_size,
            'width' => $this->meta['width'] ?? null,
            'height' => $this->meta['height'] ?? null,
        ];
    }

    private function audioMetadata(): array
    {
        return [
            ...$this->baseData(),
            ...$this->fileMetadata(),
            'data_url' => $this->fileUrl(),
            'transcribed_text' => $this->meta['transcribed_text'] ?? '',
        ];
    }

    private function locationMetadata(): array
    {
        return [
            'coordinates_lat' => $this->coordinates_lat,
            'coordinates_long' => $this->coordinates_long,
            'fallback_title' => $this->fallback_title,
            'data_url' => $this->external_url,
        ];
    }

    private function fallbackData(): array
    {
        return [
            'fallback_title' => $this->fallback_title,
            'data_url' => $this->external_url,
        ];
    }

    private function contactMetadata(): array
    {
        return [
            'fallback_title' => $this->fallback_title,
            'meta' => $this->meta ?? [],
        ];
    }

    private function setExtension(): void
    {
        if (! $this->hasFile() || filled($this->extension)) {
            return;
        }

        $this->extension = pathinfo((string) $this->filename, PATHINFO_EXTENSION) ?: null;
    }

    private function validateExternalUrlLength(): void
    {
        $limit = (int) config('limits.url_length');

        if ($this->external_url !== null && mb_strlen($this->external_url) > $limit) {
            throw new MessageValidationException("External url is too long (maximum is {$limit} characters)");
        }
    }

    // acceptable_file — gốc chỉ chặn loại/kích thước tệp với inbox website widget.
    // Public để MessageBuilder kiểm TRƯỚC khi lưu tin (Rails validate rồi mới save!).
    public function validateFile(): void
    {
        if (! $this->shouldValidateFile()) {
            return;
        }

        $this->validateFileSize((int) $this->byte_size);
        $this->validateFileContentType($this->content_type);
    }

    private function shouldValidateFile(): bool
    {
        if (! $this->hasFile()) {
            return false;
        }

        $attachable = $this->attachable;

        return $attachable instanceof Message && $attachable->inbox?->channel_type === 'Channel::WebWidget';
    }

    private function validateFileContentType(?string $contentType): void
    {
        if ($this->isMediaFile($contentType) || in_array($contentType, self::ACCEPTABLE_FILE_TYPES, true)) {
            return;
        }

        $isGeneric = blank($contentType) || in_array($contentType, self::GENERIC_FILE_CONTENT_TYPES, true);

        if ($isGeneric && in_array($this->fileExtension(), self::ACCEPTABLE_FILE_EXTENSIONS, true)) {
            return;
        }

        throw new MessageValidationException('File type not supported');
    }

    private function validateFileSize(int $byteSize): void
    {
        if ($byteSize > FileUploadLimit::maxBytes()) {
            throw new MessageValidationException('File size is too big');
        }
    }

    private function isMediaFile(?string $contentType): bool
    {
        return $contentType !== null && (
            str_starts_with($contentType, 'image/')
            || str_starts_with($contentType, 'video/')
            || str_starts_with($contentType, 'audio/')
        );
    }

    private function fileExtension(): string
    {
        return mb_strtolower(pathinfo((string) $this->filename, PATHINFO_EXTENSION));
    }
}
