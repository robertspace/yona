<?php

namespace App\Services\Integrations\YonaAgent;

use App\Models\Message;
use App\Support\FileUploadLimit;
use Closure;
use finfo;
use Illuminate\Http\UploadedFile;
use RuntimeException;

final class ReplyAttachments
{
    public function __construct(private readonly YonaAgentClient $client) {}

    /** @param list<array<string, mixed>> $files */
    public function withUploads(array $files, Closure $publish): mixed
    {
        $handles = [];
        $uploads = [];

        try {
            foreach ($files as $file) {
                Message::guardAttachmentsLimit(count($uploads));
                $download = $this->client->call('files.get', ['fileId' => (string) ($file['fileId'] ?? '')]);
                $encoded = (string) ($download['contentBase64'] ?? '');

                if (strlen($encoded) > 4 * (int) ceil(FileUploadLimit::maxBytes() / 3)) {
                    throw new RuntimeException('Tệp từ Yona Agent vượt hạn mức tải lên.');
                }

                $bytes = base64_decode($encoded, true);

                if ($bytes === false || $bytes === '' || strlen($bytes) > FileUploadLimit::maxBytes()) {
                    throw new RuntimeException('Tệp từ Yona Agent không hợp lệ hoặc vượt hạn mức tải lên.');
                }

                $handle = tmpfile();

                if ($handle === false) {
                    throw new RuntimeException('Không tạo được tệp tạm cho đính kèm Yona Agent.');
                }

                $handles[] = $handle;

                if (fwrite($handle, $bytes) !== strlen($bytes)) {
                    throw new RuntimeException('Không ghi được tệp đính kèm Yona Agent.');
                }

                $mimeType = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes) ?: 'application/octet-stream';
                $uploads[] = new UploadedFile(
                    stream_get_meta_data($handle)['uri'],
                    basename((string) ($download['name'] ?? $file['name'] ?? 'attachment')),
                    $mimeType,
                    test: true,
                );
            }

            return $publish($uploads);
        } finally {
            foreach ($handles as $handle) {
                fclose($handle);
            }
        }
    }
}
