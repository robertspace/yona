<?php

namespace App\Services\Email;

/**
 * Thư do máy gửi (bản tin, thông báo, trả lời tự động, địa chỉ noreply): không ai
 * ngồi đợi mình trả lời thư này.
 */
class AutomatedMail
{
    private const AUTOMATED_ADDRESS_PATTERN = '/no[-_.]?reply|do[-_.]?not[-_.]?reply|mailer[-_.]?daemon|postmaster|bounces?|notifications?|notify|alerts?|newsletters?|digest|marketing|news@/';

    /** @param  array<string, mixed>  $serializedMail  bản MailPresenter::serializedData() lưu ở tin */
    public static function in(array $serializedMail): bool
    {
        if (($serializedMail['auto_reply'] ?? false) === true || ($serializedMail['bulk'] ?? false) === true) {
            return true;
        }

        foreach ((array) ($serializedMail['from'] ?? []) as $address) {
            if (self::isAutomatedAddress((string) $address)) {
                return true;
            }
        }

        return false;
    }

    // Phần sau dấu chấm cuối là đuôi miền, không mang nghĩa người hay máy.
    private static function isAutomatedAddress(string $address): bool
    {
        $address = mb_strtolower(trim($address));
        $withoutTopLevelDomain = preg_replace('/\.[^.@]+$/', '', $address) ?? $address;

        return preg_match(self::AUTOMATED_ADDRESS_PATTERN, $withoutTopLevelDomain) === 1;
    }
}
