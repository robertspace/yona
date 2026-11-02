<?php

namespace App\Services\Zalo;

/**
 * Ảnh Zalo trên CDN `*.zdn.vn` có hai bản: `/jpg/…/<id>.jpg` và bản gốc JPEG XL
 * `/jxl/…/<id>.jxl`. Từ 28/10/2026 bản jpg của ảnh gửi từ điện thoại trả 500 trong
 * khi bản jxl vẫn tải được, nên bản jxl là URL thay thế khi tải ảnh.
 *
 * Host có tiền tố `b-` (vd. `b-f11-zpc.zdn.vn`, Zalo điền vào `hd` và sticker tự tạo) không
 * tải được từ máy chủ, còn host cùng tên bỏ tiền tố thì được: đó cũng là URL thay thế.
 */
final class ZaloPhotoUrl
{
    private const JPEG_XL_URL_PATTERN = '~^(https://[a-z0-9.-]+\.zdn\.vn/(?:[a-z]+/)?)jpg(/.+)\.jpg$~i';

    private const PREFIXED_HOST_PATTERN = '~^https://b-([a-z0-9.-]+\.zdn\.vn/.+)$~i';

    /** @return list<string> */
    public static function alternativesFor(string $url): array
    {
        $alternatives = [];

        if (preg_match(self::PREFIXED_HOST_PATTERN, $url, $parts) === 1) {
            $alternatives[] = "https://{$parts[1]}";
        }

        if (preg_match(self::JPEG_XL_URL_PATTERN, $url, $parts) === 1) {
            $alternatives[] = "{$parts[1]}jxl{$parts[2]}.jxl";
        }

        return $alternatives;
    }
}
