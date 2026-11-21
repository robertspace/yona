<?php

namespace App\Messaging\Inbound\Events;

/** Chủ hộp thư đã đọc các tin này ở ứng dụng của nền tảng (không phải ở Yona). */
final class OwnerReadEvent implements InboundEvent
{
    /** @param list<string> $sourceIds */
    public function __construct(public readonly array $sourceIds) {}
}
