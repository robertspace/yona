<?php

namespace App\Services\Calendars;

/** Sự kiện đã đổi ở nhà cung cấp sau lần Yona đọc gần nhất: không ghi đè, phải đọc lại. */
final class CalendarEventConflict extends CalendarProviderException {}
