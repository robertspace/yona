<?php

namespace App\Support\Messages;

/**
 * Tin chỉ để ghi nhận ("ok bạn", "dạ anh", "cảm ơn em nhé", "để e coi", một biểu tượng cảm xúc):
 * người gửi không đợi mình đáp thêm. Tin có hỏi, có nhờ, hay có nội dung khác thì không.
 */
class OnlyAcknowledges
{
    private const MAX_WORDS = 8;

    private const ACKNOWLEDGING_WORDS = [
        'ok', 'oke', 'okie', 'oki', 'okay', 'okela', 'okla', 'uk', 'uh', 'ừ', 'ừm', 'ừa', 'um', 'ờ', 'dạ', 'da', 'vâng', 'vang', 'yes',
        'được', 'dc', 'đc', 'rồi', 'roi', 'r', 'nhé', 'nhe', 'nha', 'nhá', 'ạ', 'luôn', 'cảm', 'cám', 'ơn', 'thanks', 'thank', 'tks', 'thx',
        'nhiều', 'lắm', 'để', 'coi', 'xem', 'check', 'đã', 'nhận', 'biết', 'hiểu', 'rõ',
    ];

    private const ADDRESSING_WORDS = [
        'mình', 'em', 'e', 'anh', 'a', 'chị', 'c', 'tôi', 'tớ', 'bạn', 'ban', 'b', 'cô', 'chú', 'bác', 'shop', 'ad', 'you', 'u',
    ];

    public static function in(?string $text): bool
    {
        $text = mb_strtolower(trim((string) $text));
        if ($text === '' || AsksForReply::in($text)) {
            return false;
        }

        $words = preg_split('/[^\p{L}\p{N}]+/u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if ($words === []) {
            return true;
        }

        return count($words) <= self::MAX_WORDS
            && array_intersect($words, self::ACKNOWLEDGING_WORDS) !== []
            && array_diff($words, self::ACKNOWLEDGING_WORDS, self::ADDRESSING_WORDS) === [];
    }
}
