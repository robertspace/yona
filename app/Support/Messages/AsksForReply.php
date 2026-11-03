<?php

namespace App\Support\Messages;

/**
 * Tin mình gửi có đang đợi người kia đáp không: có dấu hỏi, kết bằng tiểu từ hỏi
 * ("không", "chưa", "nhỉ"…) hoặc là lời nhờ ("giúp mình", "cho em biết"…). Tin cảm ơn,
 * chào, báo xong việc thì không, nên những cuộc đã khép tự nhiên không bị coi là đang đợi.
 */
class AsksForReply
{
    private const QUESTION_ENDINGS = [
        'không', 'hông', 'ko', 'k', 'hok', 'khong', 'chưa', 'chua', 'nhỉ', 'hả', 'hở', 'à', 'chứ', 'sao', 'chăng', 'đâu', 'gì', 'nào',
    ];

    private const PERSONS = 'mình|em|anh|chị|tôi|tớ|bạn|cô|chú|bác|shop';

    public static function in(?string $text): bool
    {
        $text = mb_strtolower(trim((string) $text));
        if ($text === '') {
            return false;
        }

        if (str_contains($text, '?')) {
            return true;
        }

        return in_array(self::lastWord($text), self::QUESTION_ENDINGS, true)
            || preg_match('/(?:giúp|giùm|hộ)\s+(?:'.self::PERSONS.'|với)|nhờ\s+(?:'.self::PERSONS.')|cho\s+(?:'.self::PERSONS.')\s+(?:biết|hỏi|xin)|báo\s+lại|phản\s+hồi\s+(?:giúp|giùm|lại)/u', $text) === 1;
    }

    private static function lastWord(string $text): string
    {
        $withoutTrailingSymbols = preg_replace('/[^\p{L}\p{N}]+$/u', '', $text) ?? '';
        $words = preg_split('/[^\p{L}\p{N}]+/u', $withoutTrailingSymbols, -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return (string) end($words);
    }
}
