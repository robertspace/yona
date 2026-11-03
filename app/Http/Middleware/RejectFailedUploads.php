<?php

namespace App\Http\Middleware;

use App\Support\FileUploadLimit;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * Tệp PHP đã bỏ trước khi tới ứng dụng (vượt upload_max_filesize, tải dở…) không có
 * nội dung: trả lỗi nói rõ lý do ngay, trước bước kiểm chữ ký hay controller nào đọc tệp.
 * JSON mang `error` như lỗi gửi tin, trang thường nhận lỗi validate theo tên trường.
 */
class RejectFailedUploads
{
    private const TOO_LARGE_ERRORS = [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE];

    public function handle(Request $request, Closure $next): Response
    {
        [$field, $file] = $this->firstFailedUpload($request->allFiles()) ?? [null, null];

        if ($file === null) {
            return $next($request);
        }

        $message = in_array($file->getError(), self::TOO_LARGE_ERRORS, true)
            ? __('errors.uploads.too_large', ['name' => $file->getClientOriginalName(), 'max_mb' => $this->acceptedMegabytes()])
            : __('errors.uploads.failed', ['name' => $file->getClientOriginalName()]);

        if ($request->expectsJson() || $request->is('api/*', 'public/api/*')) {
            return response()->json(['error' => $message], 422);
        }

        throw ValidationException::withMessages([$field => $message]);
    }

    /**
     * @param  array<string, mixed>  $files
     * @return array{0: string, 1: UploadedFile}|null
     */
    private function firstFailedUpload(array $files, string $prefix = ''): ?array
    {
        foreach ($files as $key => $value) {
            $field = $prefix === '' ? (string) $key : "{$prefix}.{$key}";

            if ($value instanceof UploadedFile && ! $value->isValid()) {
                return [$field, $value];
            }

            if (is_array($value) && ($failed = $this->firstFailedUpload($value, $field)) !== null) {
                return $failed;
            }
        }

        return null;
    }

    // Giới hạn thật là mức nhỏ hơn giữa PHP và sản phẩm.
    private function acceptedMegabytes(): int
    {
        return (int) floor(min(UploadedFile::getMaxFilesize(), FileUploadLimit::maxBytes()) / 1048576);
    }
}
