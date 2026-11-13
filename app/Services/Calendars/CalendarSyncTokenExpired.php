<?php

namespace App\Services\Calendars;

/** Mốc đồng bộ tăng dần không còn dùng được: phải đọc lại toàn bộ lịch. */
final class CalendarSyncTokenExpired extends CalendarProviderException {}
