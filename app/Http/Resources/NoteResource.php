<?php

namespace App\Http\Resources;

use App\Models\Attachment;
use App\Models\Note;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

// Port từ api/v1/models/_note.json.jbuilder, thêm phần sổ tay: hẹn, xong, ghim và nguồn
// (hội thoại, kênh, người, giờ của tin gốc) để bấm về được đúng tin.
/** @mixin Note */
class NoteResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $payload = [
            'id' => $this->id,
            'content' => $this->content,
            'account_id' => $this->account_id,
            'contact_id' => $this->contact_id,
            'starts_at' => $this->starts_at?->toIso8601String(),
            'due_at' => $this->due_at?->toIso8601String(),
            'all_day' => $this->all_day,
            'completed_at' => $this->completed_at?->toIso8601String(),
            'pinned_at' => $this->pinned_at?->toIso8601String(),
            'color' => $this->color,
            'attachments' => $this->relationLoaded('attachments') ? $this->attachments->map(fn (Attachment $file) => [
                'id' => $file->id,
                'filename' => (string) $file->filename,
                'content_type' => $file->content_type,
                'file_type' => $file->fileTypeName(),
                'file_size' => $file->byte_size,
                'file_url' => $file->fileUrl(),
                'thumb_url' => $file->thumbUrl(),
            ])->values()->all() : [],
            'source' => $this->source(),
            'created_at' => $this->created_at?->timestamp,
            'updated_at' => $this->updated_at?->timestamp,
        ];

        if ($this->user !== null) {
            $payload['user'] = AgentResource::forAccount([$this->user], $this->account)[0];
        }

        return $payload;
    }

    /** @return array<string, mixed>|null */
    private function source(): ?array
    {
        $conversation = $this->relationLoaded('conversation') ? $this->conversation : null;

        if ($conversation === null) {
            return null;
        }

        $message = $this->relationLoaded('message') ? $this->message : null;

        return [
            'conversation_id' => $conversation->display_id,
            'message_id' => $this->message_id,
            'message_at' => $message?->created_at?->toIso8601String(),
            'name' => $conversation->contact?->name,
            'inbox' => $conversation->inbox === null ? null : [
                'id' => $conversation->inbox->id,
                'name' => $conversation->inbox->name,
                'channel_type' => $conversation->inbox->channel_type,
                // Logo và tên nền tảng do kênh tự khai, để lịch vẽ đúng logo (Zalo, Gmail…).
                'platform' => $conversation->inbox->platform()->toArray(),
            ],
        ];
    }
}
