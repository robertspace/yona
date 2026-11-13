<?php

namespace App\Support\Database;

/** Mẫu LIKE/ILIKE an toàn cho chữ người dùng gõ: %, _ và \ được hiểu đúng là ký tự thường. */
final class LikePattern
{
    public static function escape(string $value): string
    {
        return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
    }

    public static function contains(string $value): string
    {
        return '%'.self::escape($value).'%';
    }
}
