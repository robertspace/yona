<?php

namespace App\Models\Concerns;

use App\Models\Attachment;
use App\Support\AvatarContentType;
use Illuminate\Database\Eloquent\Relations\MorphOne;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

// Tương đương concern Avatarable: mọi model có avatar
// (User, Inbox…) dùng chung một chỗ gắn/thay/đọc URL.
trait Avatarable
{
    public const ALLOWED_AVATAR_CONTENT_TYPES = AvatarContentType::ALLOWED;

    // Model event riêng: nơi khác nghe "eloquent.avatarChanged: <lớp>" thay vì đoán từ updated_at.
    public const AVATAR_CHANGED_EVENT = 'avatarChanged';

    public function avatar(): MorphOne
    {
        return $this->morphOne(Attachment::class, 'attachable');
    }

    public function avatarUrl(): string
    {
        return $this->avatar?->url() ?? '';
    }

    public function removeAvatar(): void
    {
        if ($this->avatar === null) {
            return;
        }

        $this->avatar->delete();
        $this->saveOwnerAfterAvatarChange();
    }

    public function replaceAvatar(UploadedFile $file): void
    {
        $this->storeAvatarAttachment(
            path: $file->store($this->avatarDirectory(), Attachment::storageDisk()),
            extension: $file->extension(),
            filename: $file->getClientOriginalName(),
            contentType: (string) $file->getMimeType(),
            byteSize: (int) $file->getSize(),
        );
    }

    // Cho avatar tải về từ URL (AvatarFromUrlJob) — không có UploadedFile.
    public function replaceAvatarFromContents(string $contents, string $filename, string $contentType): void
    {
        $extension = pathinfo($filename, PATHINFO_EXTENSION);
        $storedName = Str::random(40).($extension !== '' ? ".{$extension}" : '');
        $path = $this->avatarDirectory().'/'.$storedName;

        Storage::disk(Attachment::storageDisk())->put($path, $contents);

        $this->storeAvatarAttachment(
            path: $path,
            extension: $extension,
            filename: $filename,
            contentType: $contentType,
            byteSize: strlen($contents),
        );
    }

    // Ảnh của chủ khác (vd. liên hệ trỏ tới ảnh hồ sơ người dùng): chỉ giữ URL, không sao chép tệp.
    public function linkAvatar(string $url): void
    {
        $this->avatar?->delete();

        $this->avatar()->create([
            'account_id' => $this->account_id ?? null,
            'file_type' => Attachment::FILE_TYPE_IMAGE,
            'external_url' => $url,
        ]);

        $this->saveOwnerAfterAvatarChange();
    }

    private function avatarDirectory(): string
    {
        return sprintf('avatars/%s/%d', Str::snake(class_basename($this)), $this->id);
    }

    private function storeAvatarAttachment(
        string $path,
        string $extension,
        string $filename,
        string $contentType,
        int $byteSize,
    ): void {
        $this->avatar?->delete();

        $this->avatar()->create([
            'account_id' => $this->account_id ?? null,
            'file_type' => Attachment::FILE_TYPE_IMAGE,
            'extension' => $extension,
            'filename' => $filename,
            'content_type' => $contentType,
            'byte_size' => $byteSize,
            'path' => $path,
            'disk' => Attachment::storageDisk(),
        ]);

        $this->saveOwnerAfterAvatarChange();
    }

    // Gắn và xoá ảnh cùng lưu lại record chủ để hook cập nhật chạy và người
    // đang xem nhận ảnh mới hoặc ảnh rỗng (Contact phát contact.updated).
    // Eloquent bỏ qua hook khi không cột nào đổi nên phải chạm updated_at; còn
    // thay đổi chờ ghi thì lần save của nơi gọi sẽ chạy hook.
    private function saveOwnerAfterAvatarChange(): void
    {
        $this->unsetRelation('avatar');

        if (! $this->isDirty()) {
            $this->touch();
        }

        $this->announceAvatarChanged();
    }

    // Ảnh đổi chỗ hoặc đổi nội dung: nơi khác đang giữ link tới ảnh này (liên hệ ở hộp thư người khác) cập nhật theo.
    public function announceAvatarChanged(): void
    {
        $this->fireModelEvent(self::AVATAR_CHANGED_EVENT, false);
    }
}
