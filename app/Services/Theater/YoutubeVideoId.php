<?php

namespace App\Services\Theater;

// Rút mã video YouTube từ mọi dạng link người dùng hay dán (watch, youtu.be, shorts, live, embed)
// hoặc từ chính mã 11 ký tự.
final class YoutubeVideoId
{
    private const VIDEO_ID = '[A-Za-z0-9_-]{11}';

    private const URL_PATTERNS = [
        '~youtu\.be/('.self::VIDEO_ID.')~',
        '~youtube\.com/(?:shorts|live|embed)/('.self::VIDEO_ID.')~',
        '~youtube\.com/.*[?&]v=('.self::VIDEO_ID.')~',
    ];

    public static function from(string $input): ?string
    {
        $input = trim($input);
        if (preg_match('~^'.self::VIDEO_ID.'$~', $input) === 1) {
            return $input;
        }

        foreach (self::URL_PATTERNS as $pattern) {
            if (preg_match($pattern, $input, $matches) === 1) {
                return $matches[1];
            }
        }

        return null;
    }
}
