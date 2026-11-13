<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tài khoản lịch bên ngoài (Google...) một người đã nối vào hộp thư của mình.
 * `credentials` là dữ liệu riêng của driver, lõi chỉ lưu giùm.
 */
class CalendarAccount extends Model
{
    public const STATUS_ACTIVE = 'active';

    public const STATUS_NEEDS_REAUTH = 'needs_reauth';

    protected $fillable = [
        'account_id', 'user_id', 'provider', 'external_id', 'email', 'display_name',
        'credentials', 'status', 'last_error',
    ];

    protected $hidden = ['credentials'];

    protected function casts(): array
    {
        return [
            'credentials' => 'encrypted:array',
        ];
    }

    public function account(): BelongsTo
    {
        return $this->belongsTo(Account::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return HasMany<Calendar, $this> */
    public function calendars(): HasMany
    {
        return $this->hasMany(Calendar::class);
    }

    public function needsReauthorization(): bool
    {
        return $this->status === self::STATUS_NEEDS_REAUTH;
    }
}
