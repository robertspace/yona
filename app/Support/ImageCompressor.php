<?php

namespace App\Support;

use Imagick;
use ImagickException;

/**
 * Thu nhỏ và nén ảnh tĩnh trước khi lưu. Nguồn duy nhất của luật nén: ảnh nào nén,
 * cạnh dài tối đa, chất lượng. Ra JPEG vì kênh nào cũng nhận (WhatsApp, Outlook không
 * nhận WebP); ảnh có vùng trong suốt giữ PNG. Bỏ EXIF sau khi xoay theo EXIF, nên vị
 * trí chụp không đi theo ảnh.
 */
class ImageCompressor
{
    private const COMPRESSIBLE_CONTENT_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/bmp', 'image/heic', 'image/heif'];

    // Ảnh nguồn lớn hơn thì không giải mã, tránh worker hết RAM (cùng trần với ảnh thu nhỏ).
    private const MAX_SOURCE_PIXELS = 40_000_000;

    public static function accepts(?string $contentType): bool
    {
        return in_array($contentType, self::COMPRESSIBLE_CONTENT_TYPES, true);
    }

    /**
     * Null khi giữ nguyên ảnh gốc: không phải ảnh tĩnh, đã đủ nhỏ, không đọc được,
     * hoặc bản nén không nhẹ hơn.
     *
     * @return array{contents: string, content_type: string, extension: string}|null
     */
    public function compress(string $imageBytes, ?string $contentType): ?array
    {
        if (! self::accepts($contentType)) {
            return null;
        }

        $maxLongEdge = (int) config('yona.attachments.image_max_long_edge');

        try {
            $probe = new Imagick;
            $probe->pingImageBlob($imageBytes);
            $width = $probe->getImageWidth();
            $height = $probe->getImageHeight();
            $isAnimated = $probe->getNumberImages() > 1;
            $probe->clear();

            $isSmallEnough = strlen($imageBytes) <= (int) config('yona.attachments.image_compress_min_bytes')
                && max($width, $height) <= $maxLongEdge;

            if ($isAnimated || $isSmallEnough || $width * $height > self::MAX_SOURCE_PIXELS) {
                return null;
            }

            $image = new Imagick;
            $image->readImageBlob($imageBytes);
            $image->autoOrient();

            if (max($image->getImageWidth(), $image->getImageHeight()) > $maxLongEdge) {
                $image->resizeImage($maxLongEdge, $maxLongEdge, Imagick::FILTER_LANCZOS, 1, true);
            }

            $keepsTransparency = $image->getImageAlphaChannel() && strcasecmp($image->identifyFormat('%[opaque]'), 'true') !== 0;
            $image->stripImage();

            if ($keepsTransparency) {
                $image->setImageFormat('png');
                $image->setOption('png:compression-level', '9');
                $compressed = ['content_type' => 'image/png', 'extension' => 'png'];
            } else {
                $image->setImageBackgroundColor('white');
                $image = $image->mergeImageLayers(Imagick::LAYERMETHOD_FLATTEN);
                $image->setImageFormat('jpeg');
                $image->setImageCompressionQuality((int) config('yona.attachments.image_quality'));
                $image->setInterlaceScheme(Imagick::INTERLACE_PLANE);
                $compressed = ['content_type' => 'image/jpeg', 'extension' => 'jpg'];
            }

            $contents = $image->getImageBlob();
            $image->clear();

            return strlen($contents) < strlen($imageBytes) ? ['contents' => $contents, ...$compressed] : null;
        } catch (ImagickException) {
            return null;
        }
    }
}
