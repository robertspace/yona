<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Một lịch trong tài khoản lịch đã nối. */
class Calendar extends Model
{
    public const ROLE_OWNER = 'owner';

    public const ROLE_WRITER = 'writer';

    public const ROLE_READER = 'reader';

    public const ROLE_FREE_BUSY = 'free_busy';

    protected $fillable = [
        'calendar_account_id', 'external_id', 'name', 'timezone', 'color', 'access_role',
        'is_primary', 'is_visible', 'sync_token', 'watch_channel_id', 'watch_resource_id',
        'watch_expires_at', 'synced_at',
    ];

    protected $hidden = ['sync_token', 'watch_channel_id', 'watch_resource_id'];

    protected function casts(): array
    {
        return [
            'is_primary' => 'boolean',
            'is_visible' => 'boolean',
            'watch_expires_at' => 'datetime',
            'synced_at' => 'datetime',
        ];
    }

    public function calendarAccount(): BelongsTo
    {
        return $this->belongsTo(CalendarAccount::class);
    }

    /** @return HasMany<CalendarEvent, $this> */
    public function events(): HasMany
    {
        return $this->hasMany(CalendarEvent::class);
    }

    public function writable(): bool
    {
        return in_array($this->access_role, [self::ROLE_OWNER, self::ROLE_WRITER], true);
    }
}
